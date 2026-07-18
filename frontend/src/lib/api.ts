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
