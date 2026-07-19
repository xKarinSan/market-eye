import logging
from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.database import get_db
from app.services.controller import PipelineController

logger = logging.getLogger(__name__)

CADENCE_INTERVALS = {
    "daily": timedelta(days=1),
    "weekly": timedelta(weeks=1),
    "biweekly": timedelta(weeks=2),
}

# Module-level scheduler instance (shared across the app)
_scheduler: AsyncIOScheduler | None = None
_controller = PipelineController()


def get_scheduler() -> AsyncIOScheduler:
    global _scheduler
    if _scheduler is None:
        _scheduler = AsyncIOScheduler()
    return _scheduler


async def start_scheduler():
    scheduler = get_scheduler()
    if not scheduler.running:
        scheduler.start()
        logger.info("Scheduler started")

    # Load all businesses with complete config and schedule them
    db = await get_db()
    try:
        cursor = await db.execute(
            """SELECT b.id, mc.digest_cadence
               FROM businesses b
               JOIN monitoring_config mc ON mc.business_id = b.id"""
        )
        rows = await cursor.fetchall()
        for row in rows:
            await schedule_business(row["id"], row["digest_cadence"])
    finally:
        await db.close()


async def schedule_business(business_id: str, cadence: str):
    scheduler = get_scheduler()
    job_id = f"pipeline_{business_id}"

    # Remove existing job if any
    existing = scheduler.get_job(job_id)
    if existing:
        scheduler.remove_job(job_id)

    interval = CADENCE_INTERVALS.get(cadence, CADENCE_INTERVALS["weekly"])

    scheduler.add_job(
        _run_pipeline,
        IntervalTrigger(seconds=int(interval.total_seconds())),
        id=job_id,
        args=[business_id],
        replace_existing=True,
        next_run_time=datetime.now(timezone.utc) + interval,
    )
    logger.info("Scheduled pipeline for %s at cadence=%s", business_id, cadence)


def get_next_run_time(business_id: str) -> datetime | None:
    scheduler = get_scheduler()
    job = scheduler.get_job(f"pipeline_{business_id}")
    if job and job.next_run_time:
        return job.next_run_time
    return None


async def _run_pipeline(business_id: str):
    logger.info("Scheduled pipeline run triggered for %s", business_id)
    try:
        result = await _controller.run(business_id)
        logger.info("Scheduled pipeline result for %s: %s", business_id, result.get("action"))
    except Exception as e:
        logger.error("Scheduled pipeline failed for %s: %s", business_id, e, exc_info=True)
