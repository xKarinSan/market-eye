# Feature 2: Researcher Agent

## Goal
Given confirmed monitoring config, the researcher agent performs web searches, captures competitor pages, and diffs them against last-known state to produce raw candidate changes. Optimised for **recall** (find changes, don't miss any). Purely mechanical detection — no judgment of significance.

## Key Constraint
The **load-bearing write**: after each run, this run's captures MUST be promoted to long-term memory as next run's last-known state. If this fails, change detection dies (every run reports everything as new).

---

## Backend (FastAPI + Python)

### Data Layer (SQLite)

**Tables:**

```
competitor_snapshots
  id              TEXT PRIMARY KEY
  competitor_id   TEXT FK -> competitors.id
  source_id       TEXT FK -> competitor_sources.id
  signal_type     TEXT NOT NULL
  content_hash    TEXT NOT NULL              -- quick change detection
  content_text    TEXT NOT NULL              -- full captured content for diff
  captured_at     TIMESTAMP NOT NULL
  is_current      BOOLEAN DEFAULT TRUE       -- latest = last-known state

run_log
  id              TEXT PRIMARY KEY
  business_id     TEXT FK -> businesses.id
  started_at      TIMESTAMP
  finished_at     TIMESTAMP
  status          TEXT   -- 'running' | 'completed' | 'failed'
  sources_ok      INTEGER
  sources_failed  INTEGER
  error_detail    TEXT

candidate_changes
  id              TEXT PRIMARY KEY
  run_id          TEXT FK -> run_log.id
  competitor_id   TEXT FK -> competitors.id
  source_id       TEXT FK -> competitor_sources.id
  signal_type     TEXT NOT NULL
  change_type     TEXT NOT NULL              -- 'pricing' | 'product_launch' | 'messaging'
  previous_text   TEXT
  current_text    TEXT
  diff_summary    TEXT                       -- LLM-generated natural language diff
  detected_at     TIMESTAMP
```

### Agent Implementation

```python
# researcher.py — the agent, NOT the controller

class ResearcherAgent:
    """
    Reads from long-term memory:
      - competitor list + sources (config)
      - last-known snapshots (to diff against)

    Outputs to short-term (run) memory:
      - candidate_changes records

    Writes to long-term memory:
      - new snapshots (the load-bearing write)
    """

    async def run(self, business_id: str, run_id: str) -> list[CandidateChange]:
        # 1. Load config: competitors + their sources
        # 2. For each competitor+source:
        #    a. Fetch current page content (web search tool / direct fetch)
        #    b. Load last-known snapshot from SQLite
        #    c. Compare content_hash — if unchanged, skip
        #    d. If changed: generate diff_summary via LLM, create CandidateChange
        #    e. Write new snapshot to SQLite (is_current=True, previous set to False)
        # 3. Handle source-down failures: log, don't crash the run
        # 4. Return all candidate changes
```

### API Endpoints

```
POST   /api/researcher/run
  Body: { business_id }
  Triggers a researcher run. Returns { run_id }.
  Runs async — the controller calls this.

GET    /api/researcher/runs/{run_id}
  Returns run status + candidate changes found.

GET    /api/researcher/snapshots/{competitor_id}
  Returns current snapshot + history for a competitor.
```

### Tools Available to Researcher
- **Web search** — discover/fetch competitor pages
- **Page fetch** — capture page content (pricing page, changelog, homepage)
- **Diff** — compare current capture vs last-known snapshot

### Source-Down Handling
- If a source URL is unreachable: log failure in run_log, continue with other sources
- Don't mark the source as "changed" — missing != different
- After N consecutive failures on a source, flag it for user attention

---

## Frontend (Next.js)

### Pages / Components

```
/dashboard/runs
  RunHistory
    - List of past runs with status, timestamp, changes found count
    - Click into a run to see candidate changes

/dashboard/runs/{run_id}
  RunDetail
    - Run metadata (started, finished, sources ok/failed)
    - List of candidate changes with:
      - Competitor name
      - Signal type badge (pricing / product / messaging)
      - Diff summary (natural language)
      - Expandable: previous vs current text
```

### UX Notes
- Run detail is a diagnostic/transparency view — the user's primary view is the digest (Feature 3)
- Show source failures prominently so the user can fix broken URLs

---

## Acceptance Criteria
- [ ] Researcher fetches all confirmed competitor sources
- [ ] Content is compared against last-known snapshot via hash + diff
- [ ] Candidate changes are generated with natural language diff summaries
- [ ] New snapshots are written back as current state (the load-bearing write)
- [ ] Previous snapshots are preserved (is_current=False) for history
- [ ] Source-down failures are logged without crashing the run
- [ ] Run status is queryable via API
