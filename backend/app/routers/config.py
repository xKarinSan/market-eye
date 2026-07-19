import json
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from app.database import get_db
from app.models import (
    BusinessCreate,
    BusinessUpdateRequest,
    CompetitorCreateRequest,
    CompetitorCreateResponse,
    CompetitorOut,
    CompetitorUpdateRequest,
    DigestPrefsResponse,
    DigestPrefsUpdateRequest,
    SignalOut,
    SignalUpdateRequest,
    SourceCreateRequest,
    SourceCreateResponse,
    SourceOut,
    SourceUpdateRequest,
    ThresholdResponse,
    ThresholdUpdateRequest,
)
from app.services.scheduler import schedule_business

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/config", tags=["config"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _id() -> str:
    return uuid.uuid4().hex


# --- Business Identity ---

@router.get("/{business_id}/business")
async def get_business(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute("SELECT * FROM businesses WHERE id = ?", (business_id,))
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Business not found")
        return dict(row)
    finally:
        await db.close()


@router.put("/{business_id}/business")
async def update_business(business_id: str, req: BusinessUpdateRequest):
    db = await get_db()
    try:
        cursor = await db.execute("SELECT id FROM businesses WHERE id = ?", (business_id,))
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Business not found")

        updates = {}
        if req.company_name is not None:
            updates["company_name"] = req.company_name
        if req.domain is not None:
            updates["domain"] = req.domain
        if req.industry is not None:
            updates["industry"] = req.industry
        if req.product_service is not None:
            updates["product_service"] = req.product_service
        if req.ideal_customer is not None:
            updates["ideal_customer"] = req.ideal_customer
        if req.operating_geo is not None:
            updates["operating_geo"] = req.operating_geo

        if updates:
            updates["updated_at"] = _now()
            set_clause = ", ".join(f"{k} = ?" for k in updates)
            values = list(updates.values()) + [business_id]
            await db.execute(
                f"UPDATE businesses SET {set_clause} WHERE id = ?", values
            )
            await db.commit()

        cursor = await db.execute("SELECT * FROM businesses WHERE id = ?", (business_id,))
        return dict(await cursor.fetchone())
    finally:
        await db.close()


# --- Competitors ---

@router.get("/{business_id}/competitors", response_model=list[CompetitorOut])
async def list_competitors(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            """SELECT c.*,
                      (SELECT COUNT(*) FROM competitor_sources cs WHERE cs.competitor_id = c.id) as source_count
               FROM competitors c
               WHERE c.business_id = ? AND (c.archived = FALSE OR c.archived IS NULL)
               ORDER BY c.confirmed DESC, c.name""",
            (business_id,),
        )
        rows = await cursor.fetchall()
        return [
            CompetitorOut(
                id=row["id"],
                name=row["name"],
                website=row["website"],
                confirmed=bool(row["confirmed"]),
                archived=bool(row["archived"]) if row["archived"] is not None else False,
                source_count=row["source_count"],
                created_at=row["created_at"],
            )
            for row in rows
        ]
    finally:
        await db.close()


@router.post("/{business_id}/competitors", response_model=CompetitorCreateResponse)
async def create_competitor(business_id: str, req: CompetitorCreateRequest):
    db = await get_db()
    try:
        cursor = await db.execute("SELECT id FROM businesses WHERE id = ?", (business_id,))
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Business not found")

        comp_id = _id()
        await db.execute(
            """INSERT INTO competitors (id, business_id, name, website, confirmed, archived, created_at)
               VALUES (?, ?, ?, ?, FALSE, FALSE, ?)""",
            (comp_id, business_id, req.name, req.domain, _now()),
        )
        await db.commit()
        return CompetitorCreateResponse(competitor_id=comp_id)
    finally:
        await db.close()


@router.put("/{business_id}/competitors/{competitor_id}")
async def update_competitor(business_id: str, competitor_id: str, req: CompetitorUpdateRequest):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT id FROM competitors WHERE id = ? AND business_id = ?",
            (competitor_id, business_id),
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Competitor not found")

        updates = {}
        if req.name is not None:
            updates["name"] = req.name
        if req.domain is not None:
            updates["website"] = req.domain
        if req.confirmed is not None:
            updates["confirmed"] = req.confirmed

        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates)
            values = list(updates.values()) + [competitor_id]
            await db.execute(f"UPDATE competitors SET {set_clause} WHERE id = ?", values)
            await db.commit()

        return {"status": "updated"}
    finally:
        await db.close()


@router.delete("/{business_id}/competitors/{competitor_id}")
async def archive_competitor(business_id: str, competitor_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT id FROM competitors WHERE id = ? AND business_id = ?",
            (competitor_id, business_id),
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Competitor not found")

        await db.execute(
            "UPDATE competitors SET archived = TRUE, confirmed = FALSE WHERE id = ?",
            (competitor_id,),
        )
        await db.commit()
        return {"status": "archived"}
    finally:
        await db.close()


# --- Sources ---

@router.get("/{business_id}/competitors/{competitor_id}/sources", response_model=list[SourceOut])
async def list_sources(business_id: str, competitor_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            """SELECT cs.* FROM competitor_sources cs
               JOIN competitors c ON cs.competitor_id = c.id
               WHERE c.id = ? AND c.business_id = ?""",
            (competitor_id, business_id),
        )
        rows = await cursor.fetchall()
        return [
            SourceOut(id=row["id"], signal_type=row["signal_type"], url=row["url"])
            for row in rows
        ]
    finally:
        await db.close()


@router.post("/{business_id}/competitors/{competitor_id}/sources", response_model=SourceCreateResponse)
async def create_source(business_id: str, competitor_id: str, req: SourceCreateRequest):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT id FROM competitors WHERE id = ? AND business_id = ?",
            (competitor_id, business_id),
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Competitor not found")

        src_id = _id()
        await db.execute(
            """INSERT INTO competitor_sources (id, competitor_id, signal_type, url, confirmed, created_at)
               VALUES (?, ?, ?, ?, FALSE, ?)""",
            (src_id, competitor_id, req.signal_type, req.url, _now()),
        )
        await db.commit()
        return SourceCreateResponse(source_id=src_id)
    finally:
        await db.close()


@router.put("/{business_id}/competitors/{competitor_id}/sources/{source_id}")
async def update_source(business_id: str, competitor_id: str, source_id: str, req: SourceUpdateRequest):
    db = await get_db()
    try:
        cursor = await db.execute(
            """SELECT cs.id FROM competitor_sources cs
               JOIN competitors c ON cs.competitor_id = c.id
               WHERE cs.id = ? AND c.id = ? AND c.business_id = ?""",
            (source_id, competitor_id, business_id),
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Source not found")

        if req.url is not None:
            await db.execute("UPDATE competitor_sources SET url = ? WHERE id = ?", (req.url, source_id))
        if req.confirmed is not None:
            await db.execute("UPDATE competitor_sources SET confirmed = ? WHERE id = ?", (req.confirmed, source_id))
        await db.commit()
        return {"status": "updated"}
    finally:
        await db.close()


@router.delete("/{business_id}/competitors/{competitor_id}/sources/{source_id}")
async def delete_source(business_id: str, competitor_id: str, source_id: str):
    db = await get_db()
    try:
        await db.execute("DELETE FROM competitor_sources WHERE id = ?", (source_id,))
        await db.commit()
        return {"status": "deleted"}
    finally:
        await db.close()


# --- Signals ---

@router.get("/{business_id}/signals", response_model=list[SignalOut])
async def list_signals(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT * FROM signals WHERE business_id = ? ORDER BY signal_type",
            (business_id,),
        )
        rows = await cursor.fetchall()
        return [
            SignalOut(id=row["id"], signal_type=row["signal_type"], enabled=bool(row["enabled"]))
            for row in rows
        ]
    finally:
        await db.close()


@router.put("/{business_id}/signals/{signal_id}")
async def update_signal(business_id: str, signal_id: str, req: SignalUpdateRequest):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT id FROM signals WHERE id = ? AND business_id = ?",
            (signal_id, business_id),
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Signal not found")

        await db.execute(
            "UPDATE signals SET enabled = ? WHERE id = ?",
            (req.enabled, signal_id),
        )
        await db.commit()
        return {"status": "updated"}
    finally:
        await db.close()


# --- Threshold ---

@router.get("/{business_id}/threshold", response_model=ThresholdResponse)
async def get_threshold(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT meaningful_threshold_json FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Config not found")

        threshold = {}
        if row["meaningful_threshold_json"]:
            threshold = json.loads(row["meaningful_threshold_json"])

        return ThresholdResponse(
            pricing_pct=threshold.get("pricing_pct"),
            materiality_level=threshold.get("materiality_level"),
        )
    finally:
        await db.close()


@router.put("/{business_id}/threshold", response_model=ThresholdResponse)
async def update_threshold(business_id: str, req: ThresholdUpdateRequest):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT meaningful_threshold_json FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Config not found")

        existing = {}
        if row["meaningful_threshold_json"]:
            existing = json.loads(row["meaningful_threshold_json"])

        if req.pricing_pct is not None:
            existing["pricing_pct"] = req.pricing_pct
        if req.materiality_level is not None:
            existing["materiality_level"] = req.materiality_level

        await db.execute(
            "UPDATE monitoring_config SET meaningful_threshold_json = ?, updated_at = ? WHERE business_id = ?",
            (json.dumps(existing), _now(), business_id),
        )
        await db.commit()

        return ThresholdResponse(
            pricing_pct=existing.get("pricing_pct"),
            materiality_level=existing.get("materiality_level"),
        )
    finally:
        await db.close()


# --- Digest Preferences ---

@router.get("/{business_id}/digest", response_model=DigestPrefsResponse)
async def get_digest_prefs(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT digest_cadence, digest_channel FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Config not found")

        return DigestPrefsResponse(cadence=row["digest_cadence"], channel=row["digest_channel"])
    finally:
        await db.close()


@router.put("/{business_id}/digest", response_model=DigestPrefsResponse)
async def update_digest_prefs(business_id: str, req: DigestPrefsUpdateRequest):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT digest_cadence, digest_channel FROM monitoring_config WHERE business_id = ?",
            (business_id,),
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Config not found")

        cadence = req.cadence if req.cadence else row["digest_cadence"]
        channel = req.channel if req.channel else row["digest_channel"]

        if req.cadence and req.cadence not in ("daily", "weekly", "biweekly"):
            raise HTTPException(status_code=400, detail="Invalid cadence")

        await db.execute(
            "UPDATE monitoring_config SET digest_cadence = ?, digest_channel = ?, updated_at = ? WHERE business_id = ?",
            (cadence, channel, _now(), business_id),
        )
        await db.commit()

        # Reschedule if cadence changed
        if req.cadence:
            await schedule_business(business_id, cadence)

        return DigestPrefsResponse(cadence=cadence, channel=channel)
    finally:
        await db.close()
