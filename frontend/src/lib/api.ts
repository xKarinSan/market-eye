const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface BusinessInput {
  company_name: string;
  domain?: string;
  industry?: string;
  product_service: string;
  ideal_customer?: string;
  operating_geo?: string;
}

export interface BusinessResponse {
  business_id: string;
}

export interface Source {
  id: string;
  signal_type: string;
  url: string;
}

export interface ProposedCompetitor {
  id: string;
  name: string;
  website: string;
  reasoning: string;
  sources: Source[];
}

export interface ProposedSignal {
  id: string;
  signal_type: string;
  enabled: boolean;
}

export interface ProposalResponse {
  proposed_competitors: ProposedCompetitor[];
  proposed_signals: ProposedSignal[];
}

export interface ConfirmInput {
  business_id: string;
  competitor_ids: string[];
  sources?: { id: string; url: string }[];
  threshold?: { pricing_pct: number };
}

export interface ConfirmResponse {
  status: "complete" | "incomplete";
  missing_fields?: string[];
}

export interface StatusResponse {
  state: "empty" | "incomplete" | "complete";
  missing_fields?: string[];
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown error");
    throw new Error(`API error ${res.status}: ${text}`);
  }
  return res.json();
}

export function submitBusiness(data: BusinessInput): Promise<BusinessResponse> {
  return request("/api/onboarding/business", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getProposal(businessId: string): Promise<ProposalResponse> {
  return request("/api/onboarding/propose", {
    method: "POST",
    body: JSON.stringify({ business_id: businessId }),
  });
}

export function confirmOnboarding(data: ConfirmInput): Promise<ConfirmResponse> {
  return request("/api/onboarding/confirm", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getOnboardingStatus(businessId: string): Promise<StatusResponse> {
  return request(`/api/onboarding/status/${businessId}`);
}

// --- Researcher ---

export interface RunResponse {
  run_id: string;
}

export interface CandidateChange {
  id: string;
  competitor_id: string;
  competitor_name: string;
  source_id: string;
  signal_type: string;
  change_type: string;
  previous_text: string | null;
  current_text: string | null;
  diff_summary: string | null;
  detected_at: string;
}

export interface RunDetail {
  id: string;
  business_id: string;
  started_at: string | null;
  finished_at: string | null;
  status: string;
  sources_ok: number;
  sources_failed: number;
  error_detail: string | null;
  candidate_changes: CandidateChange[];
}

export interface RunSummary {
  id: string;
  started_at: string | null;
  finished_at: string | null;
  status: string;
  sources_ok: number;
  sources_failed: number;
  changes_found: number;
}

export interface RunListResponse {
  runs: RunSummary[];
}

export function triggerRun(businessId: string): Promise<RunResponse> {
  return request("/api/researcher/run", {
    method: "POST",
    body: JSON.stringify({ business_id: businessId }),
  });
}

export function listRuns(businessId: string): Promise<RunListResponse> {
  return request(`/api/researcher/runs/${businessId}`);
}

export function getRunDetail(runId: string): Promise<RunDetail> {
  return request(`/api/researcher/run/${runId}`);
}

// --- Digests (Feature 3) ---

export interface DigestItem {
  id: string;
  candidate_change_id: string | null;
  competitor_name: string;
  signal_type: string;
  headline: string;
  detail: string | null;
  significance: "high" | "medium" | "low";
  relevance_score: number | null;
  materiality_score: number | null;
  included: boolean;
}

export interface Digest {
  id: string;
  business_id: string;
  run_id: string;
  content_md: string;
  created_at: string | null;
  delivered: boolean;
  delivered_at: string | null;
  items: DigestItem[];
}

export interface DigestSummary {
  id: string;
  run_id: string;
  created_at: string | null;
  delivered: boolean;
  item_count: number;
  high_count: number;
}

export interface DigestListResponse {
  digests: DigestSummary[];
}

export function listDigests(businessId: string): Promise<DigestListResponse> {
  return request(`/api/digests/${businessId}`);
}

export function getLatestDigest(businessId: string): Promise<Digest> {
  return request(`/api/digests/${businessId}/latest`);
}

export function getDigest(businessId: string, digestId: string): Promise<Digest> {
  return request(`/api/digests/${businessId}/${digestId}`);
}

// --- Pipeline (Feature 4) ---

export interface PipelineStatus {
  state: "idle" | "running";
  last_run_id: string | null;
  last_run_at: string | null;
  last_run_status: string | null;
  digest_id: string | null;
  next_run_at: string | null;
}

export interface Schedule {
  cadence: string;
  next_run_at: string | null;
}

export function triggerPipeline(businessId: string): Promise<{ run_id: string; status: string }> {
  return request("/api/pipeline/run", {
    method: "POST",
    body: JSON.stringify({ business_id: businessId }),
  });
}

export function getPipelineStatus(businessId: string): Promise<PipelineStatus> {
  return request(`/api/pipeline/status/${businessId}`);
}

export function getSchedule(businessId: string): Promise<Schedule> {
  return request(`/api/pipeline/schedule/${businessId}`);
}

export function updateSchedule(businessId: string, cadence: string): Promise<Schedule> {
  return request(`/api/pipeline/schedule/${businessId}`, {
    method: "PUT",
    body: JSON.stringify({ cadence }),
  });
}

// --- Feedback (Feature 5) ---

export interface FeedbackPattern {
  id: string;
  pattern_type: string;
  pattern_value: string;
  dismiss_count: number;
  flag_count: number;
  last_updated: string | null;
}

export function submitFeedback(
  digestItemId: string,
  action: string,
  reason?: string
): Promise<{ id: string }> {
  return request("/api/feedback", {
    method: "POST",
    body: JSON.stringify({ digest_item_id: digestItemId, action, reason }),
  });
}

export function getFeedbackPatterns(businessId: string): Promise<{ patterns: FeedbackPattern[] }> {
  return request(`/api/feedback/${businessId}/patterns`);
}

export function deleteFeedbackPattern(businessId: string, patternId: string): Promise<void> {
  return request(`/api/feedback/${businessId}/patterns/${patternId}`, {
    method: "DELETE",
  });
}

// --- Config (Feature 6) ---

export interface CompetitorConfig {
  id: string;
  name: string;
  website: string | null;
  confirmed: boolean;
  archived: boolean;
  source_count: number;
  created_at: string | null;
}

export interface ThresholdConfig {
  pricing_pct: number | null;
  materiality_level: string | null;
}

export interface DigestPrefs {
  cadence: string;
  channel: string;
}

export function getBusinessConfig(businessId: string): Promise<Record<string, unknown>> {
  return request(`/api/config/${businessId}/business`);
}

export function updateBusinessConfig(businessId: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  return request(`/api/config/${businessId}/business`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function getCompetitors(businessId: string): Promise<CompetitorConfig[]> {
  return request(`/api/config/${businessId}/competitors`);
}

export function createCompetitor(businessId: string, name: string, domain?: string): Promise<{ competitor_id: string }> {
  return request(`/api/config/${businessId}/competitors`, {
    method: "POST",
    body: JSON.stringify({ name, domain }),
  });
}

export function updateCompetitor(businessId: string, competitorId: string, data: Record<string, unknown>): Promise<void> {
  return request(`/api/config/${businessId}/competitors/${competitorId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function archiveCompetitor(businessId: string, competitorId: string): Promise<void> {
  return request(`/api/config/${businessId}/competitors/${competitorId}`, {
    method: "DELETE",
  });
}

export function getCompetitorSources(businessId: string, competitorId: string): Promise<Source[]> {
  return request(`/api/config/${businessId}/competitors/${competitorId}/sources`);
}

export function createSource(businessId: string, competitorId: string, signalType: string, url: string): Promise<{ source_id: string }> {
  return request(`/api/config/${businessId}/competitors/${competitorId}/sources`, {
    method: "POST",
    body: JSON.stringify({ signal_type: signalType, url }),
  });
}

export function deleteSource(businessId: string, competitorId: string, sourceId: string): Promise<void> {
  return request(`/api/config/${businessId}/competitors/${competitorId}/sources/${sourceId}`, {
    method: "DELETE",
  });
}

export function getSignals(businessId: string): Promise<{ id: string; signal_type: string; enabled: boolean }[]> {
  return request(`/api/config/${businessId}/signals`);
}

export function updateSignal(businessId: string, signalId: string, enabled: boolean): Promise<void> {
  return request(`/api/config/${businessId}/signals/${signalId}`, {
    method: "PUT",
    body: JSON.stringify({ enabled }),
  });
}

export function getThreshold(businessId: string): Promise<ThresholdConfig> {
  return request(`/api/config/${businessId}/threshold`);
}

export function updateThreshold(businessId: string, data: Partial<ThresholdConfig>): Promise<ThresholdConfig> {
  return request(`/api/config/${businessId}/threshold`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function getDigestPrefs(businessId: string): Promise<DigestPrefs> {
  return request(`/api/config/${businessId}/digest`);
}

export function updateDigestPrefs(businessId: string, data: Partial<DigestPrefs>): Promise<DigestPrefs> {
  return request(`/api/config/${businessId}/digest`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}
