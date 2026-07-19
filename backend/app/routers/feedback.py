import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query

from app.database import get_db
from app.models import (
    FeedbackCreateRequest,
    FeedbackCreateResponse,
    FeedbackHistoryItem,
    FeedbackHistoryResponse,
    FeedbackPatternOut,
    FeedbackPatternsResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/feedback", tags=["feedback"])

VALID_ACTIONS = {"flagged", "dismissed", "useful", "not_relevant"}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.post("", response_model=FeedbackCreateResponse)
async def create_feedback(req: FeedbackCreateRequest):
    if req.action not in VALID_ACTIONS:
        raise HTTPException(status_code=400, detail=f"Invalid action. Must be one of: {', '.join(VALID_ACTIONS)}")

    db = await get_db()
    try:
        # Load the digest item to get context
        cursor = await db.execute(
            """SELECT di.*, d.business_id
               FROM digest_items di
               JOIN digests d ON di.digest_id = d.id
               WHERE di.id = ?""",
            (req.digest_item_id,),
        )
        item = await cursor.fetchone()
        if not item:
            raise HTTPException(status_code=404, detail="Digest item not found")

        business_id = item["business_id"]
        now = _now()
        feedback_id = uuid.uuid4().hex

        # 1. Record raw feedback
        await db.execute(
            """INSERT INTO digest_feedback (id, digest_item_id, business_id, action, reason, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (feedback_id, req.digest_item_id, business_id, req.action, req.reason, now),
        )

        # 2. Update feedback patterns
        # Update by signal_type
        await _update_pattern(db, business_id, "signal_type", item["signal_type"], req.action, now)
        # Update by competitor
        await _update_pattern(db, business_id, "competitor", item["competitor_name"], req.action, now)

        await db.commit()
        return FeedbackCreateResponse(id=feedback_id)
    finally:
        await db.close()


async def _update_pattern(
    db, business_id: str, pattern_type: str, pattern_value: str, action: str, now: str
):
    cursor = await db.execute(
        "SELECT id, dismiss_count, flag_count FROM feedback_patterns WHERE business_id = ? AND pattern_type = ? AND pattern_value = ?",
        (business_id, pattern_type, pattern_value),
    )
    existing = await cursor.fetchone()

    if existing:
        if action in ("dismissed", "not_relevant"):
            await db.execute(
                "UPDATE feedback_patterns SET dismiss_count = dismiss_count + 1, last_updated = ? WHERE id = ?",
                (now, existing["id"]),
            )
        elif action in ("flagged", "useful"):
            await db.execute(
                "UPDATE feedback_patterns SET flag_count = flag_count + 1, last_updated = ? WHERE id = ?",
                (now, existing["id"]),
            )
    else:
        dismiss = 1 if action in ("dismissed", "not_relevant") else 0
        flag = 1 if action in ("flagged", "useful") else 0
        await db.execute(
            """INSERT INTO feedback_patterns (id, business_id, pattern_type, pattern_value, dismiss_count, flag_count, last_updated)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (uuid.uuid4().hex, business_id, pattern_type, pattern_value, dismiss, flag, now),
        )


@router.get("/{business_id}/patterns", response_model=FeedbackPatternsResponse)
async def get_patterns(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT * FROM feedback_patterns WHERE business_id = ? ORDER BY last_updated DESC",
            (business_id,),
        )
        rows = await cursor.fetchall()
        return FeedbackPatternsResponse(
            patterns=[
                FeedbackPatternOut(
                    id=row["id"],
                    pattern_type=row["pattern_type"],
                    pattern_value=row["pattern_value"],
                    dismiss_count=row["dismiss_count"],
                    flag_count=row["flag_count"],
                    last_updated=row["last_updated"],
                )
                for row in rows
            ]
        )
    finally:
        await db.close()


@router.delete("/{business_id}/patterns/{pattern_id}")
async def reset_pattern(business_id: str, pattern_id: str):
    db = await get_db()
    try:
        await db.execute(
            "DELETE FROM feedback_patterns WHERE id = ? AND business_id = ?",
            (pattern_id, business_id),
        )
        await db.commit()
        return {"status": "deleted"}
    finally:
        await db.close()


@router.get("/{business_id}/history", response_model=FeedbackHistoryResponse)
async def get_history(
    business_id: str,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    db = await get_db()
    try:
        cursor = await db.execute(
            """SELECT df.*, di.competitor_name, di.signal_type, di.headline
               FROM digest_feedback df
               JOIN digest_items di ON df.digest_item_id = di.id
               WHERE df.business_id = ?
               ORDER BY df.created_at DESC
               LIMIT ? OFFSET ?""",
            (business_id, limit, offset),
        )
        rows = await cursor.fetchall()
        return FeedbackHistoryResponse(
            feedback=[
                FeedbackHistoryItem(
                    id=row["id"],
                    digest_item_id=row["digest_item_id"],
                    action=row["action"],
                    reason=row["reason"],
                    created_at=row["created_at"],
                    competitor_name=row["competitor_name"],
                    signal_type=row["signal_type"],
                    headline=row["headline"],
                )
                for row in rows
            ]
        )
    finally:
        await db.close()
