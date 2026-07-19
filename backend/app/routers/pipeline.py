import logging

from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.database import get_db
from app.models import (
    PipelineRunRequest,
    PipelineRunResponse,
    PipelineStatusResponse,
    ScheduleResponse,
    ScheduleUpdateRequest,
)
from app.services.controller import PipelineController
from app.services.scheduler import get_next_run_time, schedule_business

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/pipeline", tags=["pipeline"])

_controller = PipelineController()


async def _run_pipeline_bg(business_id: str):
    try:
        result = await _controller.run(business_id)
        logger.info("Pipeline run completed: %s", result)
    except Exception as e:
        logger.error("Pipeline run failed: %s", e, exc_info=True)


@router.post("/run", response_model=PipelineRunResponse)
async def trigger_run(req: PipelineRunRequest, background_tasks: BackgroundTasks):
    # Quick cold-start check
    status = await _controller.check_context_completeness(req.business_id)
    if status == "empty":
        raise HTTPException(status_code=404, detail="Business not found")
    if status == "incomplete":
        missing = await _controller.get_missing_fields(req.business_id)
        raise HTTPException(
            status_code=400,
            detail=f"Setup incomplete. Missing: {', '.join(missing)}",
        )

    background_tasks.add_task(_run_pipeline_bg, req.business_id)
    return PipelineRunResponse(run_id="queued", status="running")


@router.get("/status/{business_id}", response_model=PipelineStatusResponse)
async def get_status(business_id: str):
    db = await get_db()
    try:
        # Check for running
        cursor = await db.execute(
            "SELECT id FROM run_log WHERE business_id = ? AND status = 'running' LIMIT 1",
            (business_id,),
        )
        running = await cursor.fetchone()

        # Get last completed/failed run
        cursor = await db.execute(
            """SELECT r.id, r.finished_at, r.status,
                      (SELECT d.id FROM digests d WHERE d.run_id = r.id LIMIT 1) as digest_id
               FROM run_log r
               WHERE r.business_id = ? AND r.status IN ('completed', 'failed')
               ORDER BY r.finished_at DESC LIMIT 1""",
            (business_id,),
        )
        last_run = await cursor.fetchone()

        next_run = get_next_run_time(business_id)

        return PipelineStatusResponse(
            state="running" if running else "idle",
            last_run_id=last_run["id"] if last_run else None,
            last_run_at=last_run["finished_at"] if last_run else None,
            last_run_status=last_run["status"] if last_run else None,
            digest_id=last_run["digest_id"] if last_run else None,
            next_run_at=next_run.isoformat() if next_run else None,
        )
    finally:
        await db.close()


@router.get("/schedule/{business_id}", response_model=ScheduleResponse)
async def get_schedule(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT digest_cadence FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Config not found")

        next_run = get_next_run_time(business_id)
        return ScheduleResponse(
            cadence=row["digest_cadence"],
            next_run_at=next_run.isoformat() if next_run else None,
        )
    finally:
        await db.close()


@router.put("/schedule/{business_id}", response_model=ScheduleResponse)
async def update_schedule(business_id: str, req: ScheduleUpdateRequest):
    if req.cadence not in ("daily", "weekly", "biweekly"):
        raise HTTPException(status_code=400, detail="Invalid cadence")

    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT id FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Config not found")

        from datetime import datetime, timezone
        now = datetime.now(timezone.utc).isoformat()
        await db.execute(
            "UPDATE monitoring_config SET digest_cadence = ?, updated_at = ? WHERE business_id = ?",
            (req.cadence, now, business_id),
        )
        await db.commit()
    finally:
        await db.close()

    await schedule_business(business_id, req.cadence)
    next_run = get_next_run_time(business_id)

    return ScheduleResponse(
        cadence=req.cadence,
        next_run_at=next_run.isoformat() if next_run else None,
    )
