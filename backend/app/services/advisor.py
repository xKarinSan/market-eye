import json
import logging
import uuid
from datetime import datetime, timezone

import anthropic
import aiosqlite

from app.database import get_db

logger = logging.getLogger(__name__)

ADVISOR_SYSTEM_PROMPT = """\
You are a competitive intelligence advisor. You judge whether detected competitor \
changes are meaningful to a specific business. "Meaningful" has two dimensions:

1. **Relevance**: Does the change touch what the user sells or who they sell to?
2. **Materiality**: Is the change big enough to matter?

You are optimised for PRECISION — a time-poor buyer forgives a missed minor change \
faster than a noisy digest they stop opening.

You will be given:
- The business context (what they sell, who they sell to)
- The threshold config (e.g. pricing alert at X%)
- Feedback patterns (what the user has previously dismissed or flagged)
- A list of candidate changes detected by the researcher

For each change, score relevance (0-1) and materiality (0-1), assign a significance \
level (high/medium/low), and write a concise headline + detail.

Filter out changes that are below threshold. Include all others."""

SCORE_TOOL = {
    "name": "score_changes",
    "description": "Score and describe each candidate change for the digest",
    "input_schema": {
        "type": "object",
        "properties": {
            "scored_changes": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "candidate_change_id": {
                            "type": "string",
                            "description": "The ID of the candidate change",
                        },
                        "relevance_score": {
                            "type": "number",
                            "description": "0-1 relevance score",
                        },
                        "materiality_score": {
                            "type": "number",
                            "description": "0-1 materiality score",
                        },
                        "significance": {
                            "type": "string",
                            "enum": ["high", "medium", "low"],
                        },
                        "headline": {
                            "type": "string",
                            "description": "Concise one-liner for the digest",
                        },
                        "detail": {
                            "type": "string",
                            "description": "Expanded explanation (2-3 sentences)",
                        },
                        "included": {
                            "type": "boolean",
                            "description": "Whether to include in digest (false = below threshold)",
                        },
                    },
                    "required": [
                        "candidate_change_id",
                        "relevance_score",
                        "materiality_score",
                        "significance",
                        "headline",
                        "detail",
                        "included",
                    ],
                },
            }
        },
        "required": ["scored_changes"],
    },
}


class AdvisorAgent:
    def __init__(self):
        self.client = anthropic.Anthropic()

    async def run(
        self,
        business_id: str,
        run_id: str,
        candidate_changes: list[dict],
    ) -> dict:
        logger.info(
            "Advisor run for business %s, run %s, %d candidates",
            business_id, run_id, len(candidate_changes),
        )
        db = await get_db()
        try:
            return await self._execute(db, business_id, run_id, candidate_changes)
        finally:
            await db.close()

    async def _execute(
        self,
        db: aiosqlite.Connection,
        business_id: str,
        run_id: str,
        candidate_changes: list[dict],
    ) -> dict:
        now = datetime.now(timezone.utc).isoformat()
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

        # Handle empty changes
        if not candidate_changes:
            digest_id = uuid.uuid4().hex
            content_md = f"# Competitor Digest — {today}\n\nNo meaningful changes detected this period."
            await db.execute(
                """INSERT INTO digests (id, business_id, run_id, content_md, created_at, delivered)
                   VALUES (?, ?, ?, ?, ?, TRUE)""",
                (digest_id, business_id, run_id, content_md, now),
            )
            await db.commit()
            return {"digest_id": digest_id, "content_md": content_md, "items": []}

        # 1. Load business context
        cursor = await db.execute(
            "SELECT * FROM businesses WHERE id = ?", (business_id,)
        )
        business = dict(await cursor.fetchone())

        # 2. Load threshold config
        cursor = await db.execute(
            "SELECT meaningful_threshold_json FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        config_row = await cursor.fetchone()
        threshold = {}
        if config_row and config_row["meaningful_threshold_json"]:
            threshold = json.loads(config_row["meaningful_threshold_json"])

        # 3. Load feedback patterns
        cursor = await db.execute(
            "SELECT * FROM feedback_patterns WHERE business_id = ?",
            (business_id,),
        )
        patterns = [dict(row) for row in await cursor.fetchall()]

        # 4. Score changes via LLM
        scored = await self._score_changes(
            business, threshold, patterns, candidate_changes
        )

        # 5. Build digest
        digest_id = uuid.uuid4().hex
        items = []
        included_items = []

        for sc in scored:
            item_id = uuid.uuid4().hex
            item = {
                "id": item_id,
                "candidate_change_id": sc["candidate_change_id"],
                "competitor_name": self._find_competitor_name(
                    sc["candidate_change_id"], candidate_changes
                ),
                "signal_type": self._find_signal_type(
                    sc["candidate_change_id"], candidate_changes
                ),
                "headline": sc["headline"],
                "detail": sc["detail"],
                "significance": sc["significance"],
                "relevance_score": sc["relevance_score"],
                "materiality_score": sc["materiality_score"],
                "included": sc["included"],
            }
            items.append(item)
            if sc["included"]:
                included_items.append(item)

            await db.execute(
                """INSERT INTO digest_items
                   (id, digest_id, candidate_change_id, competitor_name, signal_type,
                    headline, detail, significance, relevance_score, materiality_score, included)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    item_id, digest_id, sc["candidate_change_id"],
                    item["competitor_name"], item["signal_type"],
                    sc["headline"], sc["detail"], sc["significance"],
                    sc["relevance_score"], sc["materiality_score"],
                    sc["included"],
                ),
            )

        # 6. Compose markdown digest
        content_md = self._compose_digest_md(today, included_items, len(scored), len(included_items))

        await db.execute(
            """INSERT INTO digests (id, business_id, run_id, content_md, created_at, delivered)
               VALUES (?, ?, ?, ?, ?, TRUE)""",
            (digest_id, business_id, run_id, content_md, now),
        )

        # 7. Write change_history
        for item in included_items:
            change = self._find_change(item["candidate_change_id"], candidate_changes)
            await db.execute(
                """INSERT INTO change_history
                   (id, business_id, competitor_id, signal_type, change_summary,
                    significance, detected_at, digest_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    uuid.uuid4().hex, business_id,
                    change["competitor_id"] if change else "",
                    item["signal_type"], item["headline"],
                    item["significance"], now, digest_id,
                ),
            )

        await db.commit()

        return {"digest_id": digest_id, "content_md": content_md, "items": items}

    async def _score_changes(
        self,
        business: dict,
        threshold: dict,
        patterns: list[dict],
        candidate_changes: list[dict],
    ) -> list[dict]:
        # Build context for LLM
        biz_context = (
            f"Company: {business['company_name']}\n"
            f"Product/Service: {business['product_service']}\n"
            f"Ideal Customer: {business.get('ideal_customer', 'Not specified')}\n"
            f"Industry: {business.get('industry', 'Not specified')}\n"
            f"Geography: {business.get('operating_geo', 'Not specified')}"
        )

        threshold_context = f"Pricing alert threshold: {threshold.get('pricing_pct', 5)}%"
        if threshold.get("materiality_level"):
            threshold_context += f"\nMateriality level: {threshold['materiality_level']}"

        pattern_context = "No feedback patterns yet."
        if patterns:
            lines = []
            for p in patterns:
                lines.append(
                    f"- {p['pattern_type']}={p['pattern_value']}: "
                    f"dismissed {p['dismiss_count']}x, flagged {p['flag_count']}x"
                )
            pattern_context = "User feedback patterns:\n" + "\n".join(lines)

        changes_text = ""
        for i, ch in enumerate(candidate_changes, 1):
            changes_text += (
                f"\n--- Change {i} ---\n"
                f"ID: {ch['id']}\n"
                f"Competitor: {ch.get('competitor_name', 'Unknown')}\n"
                f"Signal Type: {ch['signal_type']}\n"
                f"Change Type: {ch['change_type']}\n"
                f"Diff Summary: {ch.get('diff_summary', 'N/A')}\n"
            )

        user_msg = (
            f"Business context:\n{biz_context}\n\n"
            f"Threshold config:\n{threshold_context}\n\n"
            f"{pattern_context}\n\n"
            f"Candidate changes to score:\n{changes_text}"
        )

        response = self.client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=4096,
            system=ADVISOR_SYSTEM_PROMPT,
            tools=[SCORE_TOOL],
            tool_choice={"type": "tool", "name": "score_changes"},
            messages=[{"role": "user", "content": user_msg}],
        )

        for block in response.content:
            if block.type == "tool_use" and block.name == "score_changes":
                return block.input.get("scored_changes", [])

        # Fallback: include all with medium significance
        return [
            {
                "candidate_change_id": ch["id"],
                "relevance_score": 0.5,
                "materiality_score": 0.5,
                "significance": "medium",
                "headline": ch.get("diff_summary", "Change detected")[:100],
                "detail": ch.get("diff_summary", ""),
                "included": True,
            }
            for ch in candidate_changes
        ]

    def _find_competitor_name(self, change_id: str, changes: list[dict]) -> str:
        for ch in changes:
            if ch["id"] == change_id:
                return ch.get("competitor_name", "Unknown")
        return "Unknown"

    def _find_signal_type(self, change_id: str, changes: list[dict]) -> str:
        for ch in changes:
            if ch["id"] == change_id:
                return ch.get("signal_type", "unknown")
        return "unknown"

    def _find_change(self, change_id: str, changes: list[dict]) -> dict | None:
        for ch in changes:
            if ch["id"] == change_id:
                return ch
        return None

    def _compose_digest_md(
        self, date: str, items: list[dict], total: int, included: int
    ) -> str:
        if not items:
            return (
                f"# Competitor Digest — {date}\n\n"
                "No meaningful changes detected this period."
            )

        # Group by competitor
        by_competitor: dict[str, list[dict]] = {}
        for item in items:
            name = item["competitor_name"]
            by_competitor.setdefault(name, []).append(item)

        # Sort each group: high > medium > low
        sig_order = {"high": 0, "medium": 1, "low": 2}
        for items_list in by_competitor.values():
            items_list.sort(key=lambda x: sig_order.get(x["significance"], 3))

        lines = [f"# Competitor Digest — {date}\n"]

        for competitor, comp_items in by_competitor.items():
            lines.append(f"## {competitor}\n")
            for item in comp_items:
                sig_label = item["significance"].upper()
                lines.append(f"### [{sig_label}] {item['signal_type'].replace('_', ' ').title()}: {item['headline']}")
                if item.get("detail"):
                    lines.append(f"{item['detail']}\n")

        filtered = total - included
        lines.append("---")
        lines.append(f"*{included} changes included, {filtered} filtered as below threshold*")

        return "\n".join(lines)
