import logging

from fastapi import APIRouter, HTTPException, Query

from app.database import get_db
from app.models import (
    DigestItemOut,
    DigestListResponse,
    DigestOut,
    DigestSummary,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/digests", tags=["digests"])


@router.get("/{business_id}", response_model=DigestListResponse)
async def list_digests(
    business_id: str,
    limit: int = Query(default=10, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    db = await get_db()
    try:
        cursor = await db.execute(
            """SELECT d.id, d.run_id, d.created_at, d.delivered,
                      (SELECT COUNT(*) FROM digest_items di WHERE di.digest_id = d.id AND di.included = TRUE) as item_count,
                      (SELECT COUNT(*) FROM digest_items di WHERE di.digest_id = d.id AND di.included = TRUE AND di.significance = 'high') as high_count
               FROM digests d
               WHERE d.business_id = ?
               ORDER BY d.created_at DESC
               LIMIT ? OFFSET ?""",
            (business_id, limit, offset),
        )
        rows = await cursor.fetchall()

        return DigestListResponse(
            digests=[
                DigestSummary(
                    id=row["id"],
                    run_id=row["run_id"],
                    created_at=row["created_at"],
                    delivered=bool(row["delivered"]),
                    item_count=row["item_count"],
                    high_count=row["high_count"],
                )
                for row in rows
            ]
        )
    finally:
        await db.close()


@router.get("/{business_id}/latest", response_model=DigestOut)
async def get_latest_digest(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT * FROM digests WHERE business_id = ? ORDER BY created_at DESC LIMIT 1",
            (business_id,),
        )
        digest = await cursor.fetchone()
        if not digest:
            raise HTTPException(status_code=404, detail="No digests found")

        items = await _load_items(db, digest["id"])
        return _digest_response(digest, items)
    finally:
        await db.close()


@router.get("/{business_id}/{digest_id}", response_model=DigestOut)
async def get_digest(business_id: str, digest_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT * FROM digests WHERE id = ? AND business_id = ?",
            (digest_id, business_id),
        )
        digest = await cursor.fetchone()
        if not digest:
            raise HTTPException(status_code=404, detail="Digest not found")

        items = await _load_items(db, digest_id)
        return _digest_response(digest, items)
    finally:
        await db.close()


async def _load_items(db, digest_id: str) -> list[dict]:
    cursor = await db.execute(
        """SELECT * FROM digest_items WHERE digest_id = ?
           ORDER BY
             CASE significance WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
             competitor_name""",
        (digest_id,),
    )
    return [dict(row) for row in await cursor.fetchall()]


def _digest_response(digest, items: list[dict]) -> DigestOut:
    return DigestOut(
        id=digest["id"],
        business_id=digest["business_id"],
        run_id=digest["run_id"],
        content_md=digest["content_md"],
        created_at=digest["created_at"],
        delivered=bool(digest["delivered"]),
        delivered_at=digest["delivered_at"],
        items=[
            DigestItemOut(
                id=item["id"],
                candidate_change_id=item["candidate_change_id"],
                competitor_name=item["competitor_name"],
                signal_type=item["signal_type"],
                headline=item["headline"],
                detail=item["detail"],
                significance=item["significance"],
                relevance_score=item["relevance_score"],
                materiality_score=item["materiality_score"],
                included=bool(item["included"]),
            )
            for item in items
        ],
    )
