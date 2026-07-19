import logging
import uuid
from datetime import datetime, timezone

from app.database import get_db
from app.services.researcher import ResearcherAgent
from app.services.advisor import AdvisorAgent

logger = logging.getLogger(__name__)


class PipelineController:
    """
    Fixed pipeline: cold-start guard -> research() -> advise() -> deliver()
    Plain code, not an agent.
    """

    def __init__(self):
        self.researcher = ResearcherAgent()
        self.advisor = AdvisorAgent()

    async def run(self, business_id: str) -> dict:
        # 1. Cold-start guard
        status = await self.check_context_completeness(business_id)

        if status == "empty":
            return {"action": "onboard", "missing": "all"}

        if status == "incomplete":
            missing = await self.get_missing_fields(business_id)
            return {"action": "complete_setup", "missing": missing}

        # 2. Complete -> run pipeline
        run_id = await self._create_run(business_id)

        try:
            # 3. Research phase
            candidate_changes = await self.researcher.run(business_id, run_id)

            # 4. If researcher returned changes from DB (it writes them directly),
            #    reload from DB to get the full set
            if not candidate_changes:
                candidate_changes = await self._load_candidate_changes(run_id)

            # 5. Advise phase
            result = await self.advisor.run(business_id, run_id, candidate_changes)

            return {
                "action": "completed",
                "run_id": run_id,
                "digest_id": result.get("digest_id"),
                "changes_found": len(candidate_changes),
            }
        except Exception as e:
            logger.error("Pipeline run %s failed: %s", run_id, e, exc_info=True)
            now = datetime.now(timezone.utc).isoformat()
            db = await get_db()
            try:
                await db.execute(
                    "UPDATE run_log SET status = ?, finished_at = ?, error_detail = ? WHERE id = ?",
                    ("failed", now, str(e), run_id),
                )
                await db.commit()
            finally:
                await db.close()
            raise

    async def check_context_completeness(self, business_id: str) -> str:
        db = await get_db()
        try:
            cursor = await db.execute(
                "SELECT id FROM businesses WHERE id = ?", (business_id,)
            )
            if not await cursor.fetchone():
                return "empty"

            missing = await self._check_missing(db, business_id)
            return "incomplete" if missing else "complete"
        finally:
            await db.close()

    async def get_missing_fields(self, business_id: str) -> list[str]:
        db = await get_db()
        try:
            return await self._check_missing(db, business_id)
        finally:
            await db.close()

    async def _check_missing(self, db, business_id: str) -> list[str]:
        missing: list[str] = []

        cursor = await db.execute(
            "SELECT COUNT(*) as cnt FROM competitors WHERE business_id = ? AND confirmed = TRUE",
            (business_id,),
        )
        row = await cursor.fetchone()
        if row["cnt"] == 0:
            missing.append("confirmed_competitors")

        cursor = await db.execute(
            "SELECT COUNT(*) as cnt FROM signals WHERE business_id = ?",
            (business_id,),
        )
        row = await cursor.fetchone()
        if row["cnt"] == 0:
            missing.append("signals")

        cursor = await db.execute(
            """SELECT COUNT(*) as cnt FROM competitor_sources cs
               JOIN competitors c ON cs.competitor_id = c.id
               WHERE c.business_id = ? AND c.confirmed = TRUE AND cs.confirmed = TRUE""",
            (business_id,),
        )
        row = await cursor.fetchone()
        if row["cnt"] == 0:
            missing.append("confirmed_sources")

        cursor = await db.execute(
            "SELECT meaningful_threshold_json FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        row = await cursor.fetchone()
        if not row or not row["meaningful_threshold_json"]:
            missing.append("meaningful_threshold")

        return missing

    async def _create_run(self, business_id: str) -> str:
        run_id = uuid.uuid4().hex
        now = datetime.now(timezone.utc).isoformat()
        db = await get_db()
        try:
            await db.execute(
                "INSERT INTO run_log (id, business_id, started_at, status) VALUES (?, ?, ?, ?)",
                (run_id, business_id, now, "running"),
            )
            await db.commit()
        finally:
            await db.close()
        return run_id

    async def _load_candidate_changes(self, run_id: str) -> list[dict]:
        db = await get_db()
        try:
            cursor = await db.execute(
                """SELECT cc.*, c.name as competitor_name
                   FROM candidate_changes cc
                   JOIN competitors c ON cc.competitor_id = c.id
                   WHERE cc.run_id = ?""",
                (run_id,),
            )
            return [dict(row) for row in await cursor.fetchall()]
        finally:
            await db.close()
