from pydantic import BaseModel


# --- Request Models ---

class BusinessCreate(BaseModel):
    company_name: str
    domain: str | None = None
    industry: str | None = None
    product_service: str
    ideal_customer: str | None = None
    operating_geo: str | None = None


class ProposeRequest(BaseModel):
    business_id: str


class SourceUpdate(BaseModel):
    id: str
    url: str


class ThresholdConfig(BaseModel):
    pricing_pct: int


class ConfirmRequest(BaseModel):
    business_id: str
    competitor_ids: list[str]
    sources: list[SourceUpdate] | None = None
    threshold: ThresholdConfig | None = None


# --- Response Models ---

class BusinessCreateResponse(BaseModel):
    business_id: str


class SourceOut(BaseModel):
    id: str
    signal_type: str
    url: str


class ProposedCompetitor(BaseModel):
    id: str
    name: str
    website: str | None = None
    reasoning: str
    sources: list[SourceOut]


class SignalOut(BaseModel):
    id: str
    signal_type: str
    enabled: bool


class ProposeResponse(BaseModel):
    proposed_competitors: list[ProposedCompetitor]
    proposed_signals: list[SignalOut]


class ConfirmResponse(BaseModel):
    status: str  # "complete" | "incomplete"
    missing_fields: list[str] | None = None


class StatusResponse(BaseModel):
    state: str  # "empty" | "incomplete" | "complete"
    missing_fields: list[str] | None = None


# --- Researcher Models ---

class RunRequest(BaseModel):
    business_id: str


class RunResponse(BaseModel):
    run_id: str


class CandidateChangeOut(BaseModel):
    id: str
    competitor_id: str
    competitor_name: str
    source_id: str
    signal_type: str
    change_type: str
    previous_text: str | None = None
    current_text: str | None = None
    diff_summary: str | None = None
    detected_at: str


class RunDetailResponse(BaseModel):
    id: str
    business_id: str
    started_at: str | None = None
    finished_at: str | None = None
    status: str
    sources_ok: int
    sources_failed: int
    error_detail: str | None = None
    candidate_changes: list[CandidateChangeOut]


class RunSummary(BaseModel):
    id: str
    started_at: str | None = None
    finished_at: str | None = None
    status: str
    sources_ok: int
    sources_failed: int
    changes_found: int


class RunListResponse(BaseModel):
    runs: list[RunSummary]


class SnapshotOut(BaseModel):
    id: str
    source_id: str
    signal_type: str
    content_hash: str
    content_text: str
    captured_at: str
    is_current: bool


class SnapshotListResponse(BaseModel):
    competitor_id: str
    snapshots: list[SnapshotOut]
