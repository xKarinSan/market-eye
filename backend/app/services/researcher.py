import hashlib
import logging
import uuid
from datetime import datetime, timezone

import anthropic
import aiosqlite

from app.database import get_db

logger = logging.getLogger(__name__)


DIFF_SYSTEM_PROMPT = """\
You are a competitive intelligence analyst. You are given the previous and current \
content of a competitor's web page. Produce a concise natural-language summary of \
what changed. Focus on business-relevant differences: pricing changes, new product \
announcements, messaging shifts. Ignore boilerplate, layout, or cosmetic changes.

Respond with ONLY the diff summary, no preamble."""

CLASSIFY_TOOL = {
    "name": "classify_change",
    "description": "Classify the type of change detected",
    "input_schema": {
        "type": "object",
        "properties": {
            "change_type": {
                "type": "string",
                "enum": ["pricing", "product_launch", "messaging"],
                "description": "The primary category of this change",
            },
            "diff_summary": {
                "type": "string",
                "description": "A concise natural-language summary of the change",
            },
        },
        "required": ["change_type", "diff_summary"],
    },
}


class ResearcherAgent:
    """
    Reads from long-term memory:
      - competitor list + sources (config)
      - last-known snapshots (to diff against)

    Outputs to short-term (run) memory:
      - candidate_changes records

    Writes to long-term memory:
      - new snapshots (the load-bearing write)
    """

    def __init__(self):
        self.client = anthropic.Anthropic()

    async def run(self, business_id: str, run_id: str) -> list[dict]:
        logger.info("Run %s started for business %s", run_id, business_id)
        db = await get_db()
        try:
            return await self._execute(db, business_id, run_id)
        except Exception as e:
            logger.error("Run %s failed: %s", run_id, e, exc_info=True)
            now = datetime.now(timezone.utc).isoformat()
            await db.execute(
                "UPDATE run_log SET status = ?, finished_at = ?, error_detail = ? WHERE id = ?",
                ("failed", now, str(e), run_id),
            )
            await db.commit()
            raise
        finally:
            await db.close()

    async def _execute(
        self, db: aiosqlite.Connection, business_id: str, run_id: str
    ) -> list[dict]:
        # 1. Load confirmed competitors + their confirmed sources
        cursor = await db.execute(
            """SELECT c.id as competitor_id, c.name as competitor_name,
                      cs.id as source_id, cs.signal_type, cs.url
               FROM competitors c
               JOIN competitor_sources cs ON cs.competitor_id = c.id
               WHERE c.business_id = ? AND c.confirmed = TRUE AND cs.confirmed = TRUE""",
            (business_id,),
        )
        sources = [dict(row) for row in await cursor.fetchall()]

        if not sources:
            logger.warning("Run %s: no confirmed sources found, nothing to do", run_id)
            now = datetime.now(timezone.utc).isoformat()
            await db.execute(
                "UPDATE run_log SET status = ?, finished_at = ?, sources_ok = 0, sources_failed = 0 WHERE id = ?",
                ("completed", now, run_id),
            )
            await db.commit()
            return []

        logger.info("Run %s: processing %d sources", run_id, len(sources))
        candidate_changes: list[dict] = []
        sources_ok = 0
        sources_failed = 0

        # 2. Process each source
        for source in sources:
            try:
                logger.info(
                    "Run %s: fetching source %s (%s) for %s",
                    run_id, source["signal_type"], source["url"], source["competitor_name"],
                )
                change = await self._process_source(db, run_id, source)
                sources_ok += 1
                if change:
                    logger.info(
                        "Run %s: change detected for %s [%s]: %s",
                        run_id, source["competitor_name"], source["signal_type"],
                        change.get("diff_summary", "")[:100],
                    )
                else:
                    logger.info(
                        "Run %s: no change for %s [%s]",
                        run_id, source["competitor_name"], source["signal_type"],
                    )
            except Exception as e:
                sources_failed += 1
                logger.error(
                    "Run %s: source FAILED %s (%s) for %s — %s",
                    run_id, source["signal_type"], source["url"],
                    source["competitor_name"], e,
                    exc_info=True,
                )

        # 3. Finalize run
        logger.info(
            "Run %s completed: %d ok, %d failed, %d changes",
            run_id, sources_ok, sources_failed, len(candidate_changes),
        )
        now = datetime.now(timezone.utc).isoformat()
        await db.execute(
            "UPDATE run_log SET status = ?, finished_at = ?, sources_ok = ?, sources_failed = ? WHERE id = ?",
            ("completed", now, sources_ok, sources_failed, run_id),
        )
        await db.commit()

        return candidate_changes

    async def _process_source(
        self, db: aiosqlite.Connection, run_id: str, source: dict
    ) -> dict | None:
        # Fetch current page content
        current_text = await self._fetch_page(source["url"])
        current_hash = hashlib.sha256(current_text.encode()).hexdigest()

        # Load last-known snapshot
        cursor = await db.execute(
            """SELECT id, content_hash, content_text FROM competitor_snapshots
               WHERE source_id = ? AND is_current = TRUE
               ORDER BY captured_at DESC LIMIT 1""",
            (source["source_id"],),
        )
        previous_snapshot = await cursor.fetchone()

        now = datetime.now(timezone.utc).isoformat()
        snapshot_id = uuid.uuid4().hex

        # The load-bearing write: save new snapshot as current state
        if previous_snapshot:
            # Demote previous snapshot
            await db.execute(
                "UPDATE competitor_snapshots SET is_current = FALSE WHERE id = ?",
                (previous_snapshot["id"],),
            )

        # Write new snapshot
        await db.execute(
            """INSERT INTO competitor_snapshots
               (id, competitor_id, source_id, signal_type, content_hash, content_text, captured_at, is_current)
               VALUES (?, ?, ?, ?, ?, ?, ?, TRUE)""",
            (
                snapshot_id,
                source["competitor_id"],
                source["source_id"],
                source["signal_type"],
                current_hash,
                current_text,
                now,
            ),
        )
        await db.commit()

        # Check if content changed
        if previous_snapshot and previous_snapshot["content_hash"] == current_hash:
            return None  # No change

        # First run (no previous snapshot) — record baseline, no change to report
        if not previous_snapshot:
            return None

        # Content changed — generate diff summary via LLM
        previous_text = previous_snapshot["content_text"]
        classification = await self._classify_change(
            source["signal_type"], previous_text, current_text
        )

        change_id = uuid.uuid4().hex
        await db.execute(
            """INSERT INTO candidate_changes
               (id, run_id, competitor_id, source_id, signal_type, change_type,
                previous_text, current_text, diff_summary, detected_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                change_id,
                run_id,
                source["competitor_id"],
                source["source_id"],
                source["signal_type"],
                classification["change_type"],
                previous_text,
                current_text,
                classification["diff_summary"],
                now,
            ),
        )
        await db.commit()

        return {
            "id": change_id,
            "competitor_id": source["competitor_id"],
            "competitor_name": source["competitor_name"],
            "source_id": source["source_id"],
            "signal_type": source["signal_type"],
            "change_type": classification["change_type"],
            "previous_text": previous_text,
            "current_text": current_text,
            "diff_summary": classification["diff_summary"],
            "detected_at": now,
        }

    async def _fetch_page(self, url: str) -> str:
        """Fetch page content via Claude's web search tool."""
        logger.info("Fetching page: %s", url)
        response = self.client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=4096,
            tools=[{"type": "web_search_20250305", "name": "web_search"}],
            messages=[
                {
                    "role": "user",
                    "content": (
                        f"Fetch the content of this page and return the full text: {url}\n\n"
                        "Return ONLY the page content — no commentary, no formatting. "
                        "Focus on capturing pricing details, product information, and key messaging."
                    ),
                }
            ],
        )

        # Extract text from response (after tool use)
        text_parts = []
        for block in response.content:
            if block.type == "text":
                text_parts.append(block.text)

        result = "\n".join(text_parts) if text_parts else ""
        logger.info("Fetched %d chars from %s", len(result), url)
        return result

    async def _classify_change(
        self, signal_type: str, previous_text: str, current_text: str
    ) -> dict:
        """Use LLM to classify and summarize the change."""
        # Truncate texts to avoid token limits
        max_chars = 8000
        prev_truncated = previous_text[:max_chars]
        curr_truncated = current_text[:max_chars]

        response = self.client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=1024,
            system=DIFF_SYSTEM_PROMPT,
            tools=[CLASSIFY_TOOL],
            tool_choice={"type": "tool", "name": "classify_change"},
            messages=[
                {
                    "role": "user",
                    "content": (
                        f"Signal type being monitored: {signal_type}\n\n"
                        f"--- PREVIOUS CONTENT ---\n{prev_truncated}\n\n"
                        f"--- CURRENT CONTENT ---\n{curr_truncated}\n\n"
                        "Classify this change and provide a diff summary."
                    ),
                }
            ],
        )

        for block in response.content:
            if block.type == "tool_use" and block.name == "classify_change":
                return block.input

        # Fallback if tool use extraction fails
        return {"change_type": signal_type, "diff_summary": "Content changed"}
