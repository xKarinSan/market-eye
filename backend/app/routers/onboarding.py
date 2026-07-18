import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from app.database import get_db
from app.models import (
    BusinessCreate,
    BusinessCreateResponse,
    ConfirmRequest,
    ConfirmResponse,
    ProposedCompetitor,
    ProposeRequest,
    ProposeResponse,
    SignalOut,
    SourceOut,
    StatusResponse,
)
from app.services.proposal import propose_competitors

router = APIRouter(prefix="/api/onboarding", tags=["onboarding"])

DEFAULT_SIGNAL_TYPES = ["pricing", "product_launch", "messaging"]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _id() -> str:
    return uuid.uuid4().hex


@router.post("/business", response_model=BusinessCreateResponse)
async def create_business(body: BusinessCreate):
    business_id = _id()
    config_id = _id()
    now = _now()

    db = await get_db()
    try:
        await db.execute(
            """INSERT INTO businesses
               (id, company_name, domain, industry, product_service,
                ideal_customer, operating_geo, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                business_id,
                body.company_name,
                body.domain,
                body.industry,
                body.product_service,
                body.ideal_customer,
                body.operating_geo,
                now,
                now,
            ),
        )
        await db.execute(
            """INSERT INTO monitoring_config
               (id, business_id, digest_cadence, digest_channel, created_at, updated_at)
               VALUES (?, ?, 'weekly', 'in_app', ?, ?)""",
            (config_id, business_id, now, now),
        )
        await db.commit()
    finally:
        await db.close()

    return BusinessCreateResponse(business_id=business_id)


@router.post("/propose", response_model=ProposeResponse)
async def propose(body: ProposeRequest):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT * FROM businesses WHERE id = ?", (body.business_id,)
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Business not found")

        business = dict(row)

        # Call LLM to propose competitors
        proposals = await propose_competitors(business)

        now = _now()
        proposed_competitors: list[ProposedCompetitor] = []

        for comp in proposals:
            comp_id = _id()
            await db.execute(
                """INSERT INTO competitors
                   (id, business_id, name, website, confirmed, created_at)
                   VALUES (?, ?, ?, ?, FALSE, ?)""",
                (comp_id, body.business_id, comp["name"], comp.get("website"), now),
            )

            sources_out: list[SourceOut] = []
            for src in comp.get("sources", []):
                src_id = _id()
                await db.execute(
                    """INSERT INTO competitor_sources
                       (id, competitor_id, signal_type, url, confirmed, created_at)
                       VALUES (?, ?, ?, ?, FALSE, ?)""",
                    (src_id, comp_id, src["signal_type"], src["url"], now),
                )
                sources_out.append(
                    SourceOut(id=src_id, signal_type=src["signal_type"], url=src["url"])
                )

            proposed_competitors.append(
                ProposedCompetitor(
                    id=comp_id,
                    name=comp["name"],
                    website=comp.get("website"),
                    reasoning=comp.get("reasoning", ""),
                    sources=sources_out,
                )
            )

        # Create default signal types
        proposed_signals: list[SignalOut] = []
        for signal_type in DEFAULT_SIGNAL_TYPES:
            sig_id = _id()
            await db.execute(
                """INSERT INTO signals
                   (id, business_id, signal_type, enabled, created_at)
                   VALUES (?, ?, ?, TRUE, ?)""",
                (sig_id, body.business_id, signal_type, now),
            )
            proposed_signals.append(
                SignalOut(id=sig_id, signal_type=signal_type, enabled=True)
            )

        await db.commit()
    finally:
        await db.close()

    return ProposeResponse(
        proposed_competitors=proposed_competitors,
        proposed_signals=proposed_signals,
    )


@router.post("/confirm", response_model=ConfirmResponse)
async def confirm(body: ConfirmRequest):
    db = await get_db()
    try:
        # Verify business exists
        cursor = await db.execute(
            "SELECT id FROM businesses WHERE id = ?", (body.business_id,)
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Business not found")

        # Confirm listed competitors and their sources
        for comp_id in body.competitor_ids:
            await db.execute(
                "UPDATE competitors SET confirmed = TRUE WHERE id = ? AND business_id = ?",
                (comp_id, body.business_id),
            )
            await db.execute(
                "UPDATE competitor_sources SET confirmed = TRUE WHERE competitor_id = ?",
                (comp_id,),
            )

        # Delete competitors NOT in the confirmed list
        cursor = await db.execute(
            "SELECT id FROM competitors WHERE business_id = ?", (body.business_id,)
        )
        all_comps = await cursor.fetchall()
        for row in all_comps:
            if row["id"] not in body.competitor_ids:
                await db.execute(
                    "DELETE FROM competitor_sources WHERE competitor_id = ?",
                    (row["id"],),
                )
                await db.execute(
                    "DELETE FROM competitors WHERE id = ?", (row["id"],)
                )

        # Update source URLs if provided
        if body.sources:
            for src in body.sources:
                await db.execute(
                    "UPDATE competitor_sources SET url = ? WHERE id = ?",
                    (src.url, src.id),
                )

        # Write threshold to monitoring_config
        if body.threshold:
            now = _now()
            threshold_json = json.dumps({"pricing_pct": body.threshold.pricing_pct})
            await db.execute(
                """UPDATE monitoring_config
                   SET meaningful_threshold_json = ?, updated_at = ?
                   WHERE business_id = ?""",
                (threshold_json, now, body.business_id),
            )

        await db.commit()

        # Check completeness
        missing = await _check_missing(db, body.business_id)
    finally:
        await db.close()

    if missing:
        return ConfirmResponse(status="incomplete", missing_fields=missing)
    return ConfirmResponse(status="complete")


@router.get("/status/{business_id}", response_model=StatusResponse)
async def status(business_id: str):
    db = await get_db()
    try:
        cursor = await db.execute(
            "SELECT id FROM businesses WHERE id = ?", (business_id,)
        )
        if not await cursor.fetchone():
            return StatusResponse(state="empty")

        missing = await _check_missing(db, business_id)
    finally:
        await db.close()

    if missing:
        return StatusResponse(state="incomplete", missing_fields=missing)
    return StatusResponse(state="complete")


async def _check_missing(db, business_id: str) -> list[str]:
    missing: list[str] = []

    # Check confirmed competitors
    cursor = await db.execute(
        "SELECT COUNT(*) as cnt FROM competitors WHERE business_id = ? AND confirmed = TRUE",
        (business_id,),
    )
    row = await cursor.fetchone()
    if row["cnt"] == 0:
        missing.append("confirmed_competitors")

    # Check signals
    cursor = await db.execute(
        "SELECT COUNT(*) as cnt FROM signals WHERE business_id = ?", (business_id,)
    )
    row = await cursor.fetchone()
    if row["cnt"] == 0:
        missing.append("signals")

    # Check sources for confirmed competitors
    cursor = await db.execute(
        """SELECT COUNT(*) as cnt FROM competitor_sources cs
           JOIN competitors c ON cs.competitor_id = c.id
           WHERE c.business_id = ? AND c.confirmed = TRUE AND cs.confirmed = TRUE""",
        (business_id,),
    )
    row = await cursor.fetchone()
    if row["cnt"] == 0:
        missing.append("confirmed_sources")

    # Check threshold
    cursor = await db.execute(
        "SELECT meaningful_threshold_json FROM monitoring_config WHERE business_id = ?",
        (business_id,),
    )
    row = await cursor.fetchone()
    if not row or not row["meaningful_threshold_json"]:
        missing.append("meaningful_threshold")

    return missing
