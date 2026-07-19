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


# --- Feature 3: Advisor & Digest Models ---

class DigestItemOut(BaseModel):
    id: str
    candidate_change_id: str | None = None
    competitor_name: str
    signal_type: str
    headline: str
    detail: str | None = None
    significance: str  # 'high' | 'medium' | 'low'
    relevance_score: float | None = None
    materiality_score: float | None = None
    included: bool


class DigestOut(BaseModel):
    id: str
    business_id: str
    run_id: str
    content_md: str
    created_at: str | None = None
    delivered: bool
    delivered_at: str | None = None
    items: list[DigestItemOut]


class DigestSummary(BaseModel):
    id: str
    run_id: str
    created_at: str | None = None
    delivered: bool
    item_count: int
    high_count: int


class DigestListResponse(BaseModel):
    digests: list[DigestSummary]


# --- Feature 4: Pipeline Models ---

class PipelineRunRequest(BaseModel):
    business_id: str


class PipelineRunResponse(BaseModel):
    run_id: str
    status: str


class PipelineStatusResponse(BaseModel):
    state: str  # 'idle' | 'running'
    last_run_id: str | None = None
    last_run_at: str | None = None
    last_run_status: str | None = None
    digest_id: str | None = None
    next_run_at: str | None = None


class ScheduleResponse(BaseModel):
    cadence: str
    next_run_at: str | None = None


class ScheduleUpdateRequest(BaseModel):
    cadence: str  # 'daily' | 'weekly' | 'biweekly'


# --- Feature 5: Feedback Models ---

class FeedbackCreateRequest(BaseModel):
    digest_item_id: str
    action: str  # 'flagged' | 'dismissed' | 'useful' | 'not_relevant'
    reason: str | None = None


class FeedbackCreateResponse(BaseModel):
    id: str


class FeedbackPatternOut(BaseModel):
    id: str
    pattern_type: str
    pattern_value: str
    dismiss_count: int
    flag_count: int
    last_updated: str | None = None


class FeedbackPatternsResponse(BaseModel):
    patterns: list[FeedbackPatternOut]


class FeedbackHistoryItem(BaseModel):
    id: str
    digest_item_id: str
    action: str
    reason: str | None = None
    created_at: str | None = None
    competitor_name: str | None = None
    signal_type: str | None = None
    headline: str | None = None


class FeedbackHistoryResponse(BaseModel):
    feedback: list[FeedbackHistoryItem]


# --- Feature 6: Configuration Models ---

class CompetitorOut(BaseModel):
    id: str
    name: str
    website: str | None = None
    confirmed: bool
    archived: bool
    source_count: int
    created_at: str | None = None


class CompetitorCreateRequest(BaseModel):
    name: str
    domain: str | None = None


class CompetitorCreateResponse(BaseModel):
    competitor_id: str


class CompetitorUpdateRequest(BaseModel):
    name: str | None = None
    domain: str | None = None
    confirmed: bool | None = None


class SourceCreateRequest(BaseModel):
    signal_type: str
    url: str


class SourceCreateResponse(BaseModel):
    source_id: str


class SourceUpdateRequest(BaseModel):
    url: str | None = None
    confirmed: bool | None = None


class SignalUpdateRequest(BaseModel):
    enabled: bool


class ThresholdResponse(BaseModel):
    pricing_pct: int | None = None
    materiality_level: str | None = None


class ThresholdUpdateRequest(BaseModel):
    pricing_pct: int | None = None
    materiality_level: str | None = None


class BusinessUpdateRequest(BaseModel):
    company_name: str | None = None
    domain: str | None = None
    industry: str | None = None
    product_service: str | None = None
    ideal_customer: str | None = None
    operating_geo: str | None = None


class DigestPrefsResponse(BaseModel):
    cadence: str
    channel: str


class DigestPrefsUpdateRequest(BaseModel):
    cadence: str | None = None
    channel: str | None = None
