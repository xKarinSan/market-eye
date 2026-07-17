# Feature 3: Advisor Agent & Digest Generation

## Goal
Read candidate changes from the researcher + business context from memory. Judge which changes are **meaningful** (relevant AND material). Produce a dated, scannable digest. Optimised for **precision** — don't cry wolf. A time-poor buyer forgives a missed minor change faster than a noisy digest they stop opening.

## Key Concept: "Meaningful" Is Two-Dimensional
- **Relevance**: touches what the user sells or who they sell to
- **Materiality**: change is big enough to matter (a $1 tweak on a shared product = relevant but not material; a new product line = material even if adjacent)

Not a single similarity score. The threshold config stores both dimensions.

---

## Backend (FastAPI + Python)

### Data Layer (SQLite)

**Tables:**

```
digests
  id              TEXT PRIMARY KEY
  business_id     TEXT FK -> businesses.id
  run_id          TEXT FK -> run_log.id
  content_md      TEXT NOT NULL              -- markdown digest
  created_at      TIMESTAMP
  delivered       BOOLEAN DEFAULT FALSE
  delivered_at    TIMESTAMP

digest_items
  id              TEXT PRIMARY KEY
  digest_id       TEXT FK -> digests.id
  candidate_change_id TEXT FK -> candidate_changes.id
  competitor_name TEXT NOT NULL
  signal_type     TEXT NOT NULL
  headline        TEXT NOT NULL              -- concise one-liner
  detail          TEXT                       -- expanded explanation
  significance    TEXT NOT NULL              -- 'high' | 'medium' | 'low'
  relevance_score REAL                       -- 0-1
  materiality_score REAL                     -- 0-1
  included        BOOLEAN DEFAULT TRUE       -- advisor may filter out low-significance

change_history
  id              TEXT PRIMARY KEY
  business_id     TEXT FK -> businesses.id
  competitor_id   TEXT FK -> competitors.id
  signal_type     TEXT NOT NULL
  change_summary  TEXT NOT NULL
  significance    TEXT
  detected_at     TIMESTAMP
  digest_id       TEXT FK -> digests.id
```

### Agent Implementation

```python
# advisor.py

class AdvisorAgent:
    """
    Reads from long-term memory:
      - business identity (product/service, ICP — what "relevant" means)
      - meaningful threshold config
      - change history (what was flagged before, patterns)
      - user feedback (what was dismissed — feeds precision)

    Reads from short-term (run) memory:
      - candidate_changes from researcher

    Outputs:
      - digest (markdown, dated, scannable)

    Writes to long-term memory:
      - change_history records (what was flagged this run)
    """

    async def run(self, business_id: str, run_id: str,
                  candidate_changes: list[CandidateChange]) -> Digest:
        # 1. Load business context (product_service, ideal_customer)
        # 2. Load threshold config (pricing_pct, etc.)
        # 3. Load past change history + user feedback
        # 4. For each candidate change:
        #    a. Score relevance (does it touch what user sells / who they sell to?)
        #    b. Score materiality (is the change big enough to matter?)
        #    c. Apply threshold: include or filter
        #    d. If included: generate headline + detail
        # 5. Compose digest:
        #    - Date header
        #    - Grouped by competitor or by signal type (configurable)
        #    - High significance items first
        #    - Concise, scannable, buyer-appropriate
        # 6. Write change_history to long-term memory
        # 7. Return digest
```

### API Endpoints

```
GET    /api/digests/{business_id}
  Query: ?limit=10&offset=0
  Returns list of past digests (paginated).

GET    /api/digests/{business_id}/{digest_id}
  Returns full digest content + items with significance scores.

GET    /api/digests/{business_id}/latest
  Returns the most recent digest.
```

### Digest Format (Markdown)
```markdown
# Competitor Digest — 2026-07-18

## Acme Corp
### [HIGH] Pricing: Enterprise tier increased 15%
Enterprise plan moved from $99/mo to $114/mo. This is above your 5% threshold
and directly competes with your mid-market offering.

### [MEDIUM] Product: New API integration announced
Launched Salesforce integration on their changelog. Relevant to your ICP
but doesn't overlap with your current feature set.

## Beta Inc
### [HIGH] Messaging: Repositioned as "AI-first"
Homepage hero copy changed from "Simple analytics" to "AI-powered insights".
Core positioning shift in your space.

---
*3 changes detected, 1 filtered as below threshold*
```

---

## Frontend (Next.js)

### Pages / Components

```
/dashboard
  LatestDigest
    - Shows most recent digest in rendered markdown
    - Each item has significance badge (HIGH/MEDIUM/LOW)
    - Each item has action buttons (see Feature 5: Feedback)

/dashboard/digests
  DigestHistory
    - List of past digests with date, change count, competitor names
    - Click to view full digest

/dashboard/digests/{digest_id}
  DigestDetail
    - Full rendered digest
    - Items grouped by competitor
    - Expandable detail for each item
    - Significance scores shown on hover/expand
```

### UX Notes
- The digest is THE primary user-facing output — it should be polished
- Scannable = user can get the gist in 10 seconds, drill into detail where needed
- Significance badges give instant triage: HIGH items are the ones to act on

---

## Acceptance Criteria
- [ ] Advisor receives candidate changes and scores each on relevance + materiality
- [ ] Threshold config is applied — items below threshold are filtered (not shown, but logged)
- [ ] Digest is generated in dated, scannable markdown format
- [ ] Items are grouped by competitor, ordered by significance
- [ ] Change history is written to long-term memory after each run
- [ ] Digest is retrievable via API (latest, by ID, paginated list)
- [ ] Frontend renders digest with significance badges and expandable detail
- [ ] Empty digest case handled: "No meaningful changes detected this period"
