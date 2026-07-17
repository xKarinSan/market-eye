# Feature 1: Onboarding Flow

## Goal
A new user provides their business context through a conversational chat interface. The system proposes competitors, signals, and sources. The user confirms. Config is stored in SQLite and marked as "complete" (confirmed, not merely present).

## Why This Is First
Everything downstream depends on config context existing. The researcher needs a competitor list + sources to watch. The advisor needs business identity + threshold to judge significance. The cold-start guard blocks pipeline runs until config is complete.

---

## Backend (FastAPI + Python)

### Data Layer (SQLite)

**Tables:**

```
businesses
  id              TEXT PRIMARY KEY
  company_name    TEXT NOT NULL
  domain          TEXT
  industry        TEXT
  product_service TEXT NOT NULL     -- load-bearing: "meaningful" judged relative to this
  ideal_customer  TEXT              -- mainly Phase 2, helps advisor in v1
  operating_geo   TEXT              -- mainly Phase 2, narrows competitors in v1
  created_at      TIMESTAMP
  updated_at      TIMESTAMP

competitors
  id              TEXT PRIMARY KEY
  business_id     TEXT FK -> businesses.id
  name            TEXT NOT NULL
  domain          TEXT
  confirmed       BOOLEAN DEFAULT FALSE   -- "complete" = confirmed
  created_at      TIMESTAMP

signals
  id              TEXT PRIMARY KEY
  business_id     TEXT FK -> businesses.id
  signal_type     TEXT NOT NULL            -- 'pricing' | 'product_launch' | 'messaging'
  enabled         BOOLEAN DEFAULT TRUE
  created_at      TIMESTAMP

competitor_sources
  id              TEXT PRIMARY KEY
  competitor_id   TEXT FK -> competitors.id
  signal_type     TEXT NOT NULL
  url             TEXT NOT NULL            -- pricing page, changelog, homepage etc.
  confirmed       BOOLEAN DEFAULT FALSE
  created_at      TIMESTAMP

monitoring_config
  id              TEXT PRIMARY KEY
  business_id     TEXT FK -> businesses.id
  meaningful_threshold_json TEXT           -- JSON: {pricing_pct: 5, ...}
  digest_cadence  TEXT DEFAULT 'weekly'    -- never "missing", has default
  digest_channel  TEXT DEFAULT 'in_app'
  created_at      TIMESTAMP
  updated_at      TIMESTAMP
```

### API Endpoints

```
POST   /api/onboarding/business
  Body: { company_name, domain, industry, product_service, ideal_customer?, operating_geo? }
  Returns: { business_id }
  Creates business record.

POST   /api/onboarding/propose
  Body: { business_id }
  Calls advisor/LLM to propose competitors + signals + sources from business identity.
  Returns: { proposed_competitors: [...], proposed_signals: [...], proposed_sources: [...] }

POST   /api/onboarding/confirm
  Body: { business_id, competitors: [...], signals: [...], sources: [...] }
  Writes confirmed config to SQLite. Sets confirmed=true.
  Returns: { status: "complete" }

GET    /api/onboarding/status/{business_id}
  Returns: { state: "empty" | "incomplete" | "complete", missing_fields?: [...] }
  The cold-start guard uses this.
```

### Onboarding Chat Logic
- The propose endpoint uses an LLM call (advisor role) to:
  1. Take business identity as input
  2. Web-search for likely competitors in that domain
  3. Suggest the 3 default signal types (pricing, product launches, messaging)
  4. For each competitor+signal, suggest source URLs
- This is the "propose-then-confirm" pattern from the spec

---

## Frontend (Next.js)

### Pages / Components

```
/onboarding
  Step 1: BusinessInfoForm
    - Fields: company_name, domain, industry, product_service
    - Optional: ideal_customer, operating_geo
    - Submit -> POST /api/onboarding/business

  Step 2: ProposalReview
    - Shows proposed competitors (checkboxes, editable names)
    - Shows proposed signals (toggles)
    - Shows proposed sources per competitor (editable URLs)
    - User can add/remove competitors
    - Confirm -> POST /api/onboarding/confirm

  Step 3: Confirmation
    - "You're all set" + summary of what will be monitored
    - CTA: "Run first scan" or "Wait for scheduled run"
```

### UX Notes
- Chat-like feel (spec says "like a chat app") — consider a conversational stepper rather than a rigid form
- The proposal step is the key UX moment: it should feel like the system already understands the user's business
- Loading state during proposal generation (LLM + web search takes time)

---

## Acceptance Criteria
- [ ] New user can provide business info and receive proposed competitors/signals
- [ ] User can confirm/edit/add/remove proposed items before confirming
- [ ] Config is stored in SQLite with confirmed=true on all competitors and sources
- [ ] `/api/onboarding/status` correctly returns "empty", "incomplete", or "complete"
- [ ] Default digest cadence ("weekly") is set automatically — never missing
- [ ] Re-visiting onboarding with partial config shows targeted follow-ups, not full re-ask
