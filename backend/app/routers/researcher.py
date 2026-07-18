import asyncio
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.database import get_db

logger = logging.getLogger(__name__)
from app.models import (
    CandidateChangeOut,
    RunDetailResponse,
    RunListResponse,
    RunRequest,
    RunResponse,
    RunSummary,
    SnapshotListResponse,
    SnapshotOut,
)
from app.services.researcher import ResearcherAgent

router = APIRouter(prefix="/api/researcher", tags=["researcher"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def _run_researcher(business_id: str, run_id: str):
    """Background task that executes the researcher agent."""
    logger.info("Background researcher task starting: run=%s business=%s", run_id, business_id)
    agent = ResearcherAgent()
    try:
        await agent.run(business_id, run_id)
        logger.info("Background researcher task completed: run=%s", run_id)
    except Exception as e:
        logger.error("Background researcher task failed: run=%s — %s", run_id, e, exc_info=True)


@router.post("/run", response_model=RunResponse)
async def trigger_run(req: RunRequest, background_tasks: BackgroundTasks):
    """Trigger a researcher run. Returns run_id immediately, runs async."""
    logger.info("POST /researcher/run — business_id=%s", req.business_id)
    db = await get_db()
    try:
        # Verify business exists and onboarding is complete
        cursor = await db.execute(
            "SELECT id FROM businesses WHERE id = ?", (req.business_id,)
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Business not found")

        # Check for confirmed competitors
        cursor = await db.execute(
            "SELECT COUNT(*) as cnt FROM competitors WHERE business_id = ? AND confirmed = TRUE",
            (req.business_id,),
        )
        row = await cursor.fetchone()
        if row["cnt"] == 0:
            raise HTTPException(
                status_code=400,
                detail="No confirmed competitors. Complete onboarding first.",
            )

        # Create run log entry
        run_id = uuid.uuid4().hex
        now = _now()
        await db.execute(
            "INSERT INTO run_log (id, business_id, started_at, status) VALUES (?, ?, ?, ?)",
            (run_id, req.business_id, now, "running"),
        )
        await db.commit()

        # Run researcher in background
        background_tasks.add_task(_run_researcher, req.business_id, run_id)

        logger.info("Run %s created and queued", run_id)
        return RunResponse(run_id=run_id)
    finally:
        await db.close()


@router.get("/runs/{business_id}", response_model=RunListResponse)
async def list_runs(business_id: str):
    """List all runs for a business, most recent first."""
    logger.info("GET /researcher/runs/%s", business_id)
    db = await get_db()
    try:
        cursor = await db.execute(
            """SELECT r.id, r.started_at, r.finished_at, r.status,
                      r.sources_ok, r.sources_failed,
                      (SELECT COUNT(*) FROM candidate_changes cc WHERE cc.run_id = r.id) as changes_found
               FROM run_log r
               WHERE r.business_id = ?
               ORDER BY r.started_at DESC""",
            (business_id,),
        )
        rows = await cursor.fetchall()

        return RunListResponse(
            runs=[
                RunSummary(
                    id=row["id"],
                    started_at=row["started_at"],
                    finished_at=row["finished_at"],
                    status=row["status"],
                    sources_ok=row["sources_ok"],
                    sources_failed=row["sources_failed"],
                    changes_found=row["changes_found"],
                )
                for row in rows
            ]
        )
    finally:
        await db.close()


@router.get("/run/{run_id}", response_model=RunDetailResponse)
async def get_run(run_id: str):
    """Get run status + candidate changes found."""
    logger.info("GET /researcher/run/%s", run_id)
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT * FROM run_log WHERE id = ?", (run_id,)
        )
        run = await cursor.fetchone()
        if not run:
            raise HTTPException(status_code=404, detail="Run not found")

        # Load candidate changes with competitor names
        cursor = await db.execute(
            """SELECT cc.*, c.name as competitor_name
               FROM candidate_changes cc
               JOIN competitors c ON cc.competitor_id = c.id
               WHERE cc.run_id = ?
               ORDER BY cc.detected_at DESC""",
            (run_id,),
        )
        changes = await cursor.fetchall()

        return RunDetailResponse(
            id=run["id"],
            business_id=run["business_id"],
            started_at=run["started_at"],
            finished_at=run["finished_at"],
            status=run["status"],
            sources_ok=run["sources_ok"],
            sources_failed=run["sources_failed"],
            error_detail=run["error_detail"],
            candidate_changes=[
                CandidateChangeOut(
                    id=ch["id"],
                    competitor_id=ch["competitor_id"],
                    competitor_name=ch["competitor_name"],
                    source_id=ch["source_id"],
                    signal_type=ch["signal_type"],
                    change_type=ch["change_type"],
                    previous_text=ch["previous_text"],
                    current_text=ch["current_text"],
                    diff_summary=ch["diff_summary"],
                    detected_at=ch["detected_at"],
                )
                for ch in changes
            ],
        )
    finally:
        await db.close()


@router.get("/snapshots/{competitor_id}", response_model=SnapshotListResponse)
async def get_snapshots(competitor_id: str):
    """Get current snapshot + history for a competitor."""
    logger.info("GET /researcher/snapshots/%s", competitor_id)
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT id FROM competitors WHERE id = ?", (competitor_id,)
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Competitor not found")

        cursor = await db.execute(
            """SELECT * FROM competitor_snapshots
               WHERE competitor_id = ?
               ORDER BY is_current DESC, captured_at DESC""",
            (competitor_id,),
        )
        rows = await cursor.fetchall()

        return SnapshotListResponse(
            competitor_id=competitor_id,
            snapshots=[
                SnapshotOut(
                    id=row["id"],
                    source_id=row["source_id"],
                    signal_type=row["signal_type"],
                    content_hash=row["content_hash"],
                    content_text=row["content_text"],
                    captured_at=row["captured_at"],
                    is_current=bool(row["is_current"]),
                )
                for row in rows
            ],
        )
    finally:
        await db.close()
