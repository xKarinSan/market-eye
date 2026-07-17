# Feature 4: Monitoring Pipeline (Controller)

## Goal
The controller is **plain code, NOT an agent**. It runs the schedule, calls researcher -> advisor, handles retries and source-down failures, and implements the cold-start guard. It's a fixed pipeline: `research() -> advise()`.

## Why Plain Code
The flow is a fixed two-step pipeline. An LLM orchestrator would just be a costly way of writing `research(); advise();`. Multi-agent orchestration buys coordination cost, latency, and more failure surface. Promote to a real orchestrator only when routing becomes genuinely dynamic (Phase 2 market-watch).

---

## Backend (FastAPI + Python)

### Controller Implementation

```python
# controller.py — plain code, not an agent

class PipelineController:
    """
    Fixed pipeline: cold-start guard -> research() -> advise() -> deliver()

    Three-way branch on context state:
      - Empty:      full onboarding (hand to advisor/intake)
      - Incomplete: targeted follow-up questions for missing pieces only
      - Complete:   run the monitoring pipeline
    """

    async def run(self, business_id: str):
        # 1. Cold-start guard
        status = await self.check_context_completeness(business_id)

        if status == "empty":
            # New user, no context at all
            # -> Signal frontend to start full onboarding
            return {"action": "onboard", "missing": "all"}

        if status == "incomplete":
            # Some context but required fields missing
            # -> Signal frontend with exactly which fields are missing
            # Do NOT re-ask everything
            missing = await self.get_missing_fields(business_id)
            return {"action": "complete_setup", "missing": missing}

        # 2. Complete -> run pipeline
        run_id = await self.create_run(business_id)

        try:
            # 3. Research phase
            candidate_changes = await self.researcher.run(business_id, run_id)

            # 4. Advise phase
            digest = await self.advisor.run(business_id, run_id, candidate_changes)

            # 5. Deliver
            await self.deliver_digest(business_id, digest)

            await self.complete_run(run_id, status="completed")
        except Exception as e:
            await self.complete_run(run_id, status="failed", error=str(e))
            raise

    def check_context_completeness(self, business_id: str) -> str:
        """
        Checks required-context schema:
        - Business identity: company_name, product_service (minimum)
        - Monitoring config: confirmed competitors, enabled signals,
          per-competitor sources, threshold
        - Digest cadence has a default so it's never "missing"

        Returns: "empty" | "incomplete" | "complete"
        """
        ...

    def get_missing_fields(self, business_id: str) -> list[str]:
        """
        Returns exactly which required fields are missing.
        Used for targeted follow-up — not full re-onboarding.
        """
        ...
```

### Scheduling

```python
# scheduler.py

class PipelineScheduler:
    """
    Reads digest_cadence from monitoring_config.
    Triggers controller.run() on schedule.

    v1: simple interval-based (daily/weekly).
    Uses APScheduler or similar.
    """

    async def start(self, business_id: str):
        config = await self.get_config(business_id)
        cadence = config.digest_cadence  # 'daily' | 'weekly' | 'biweekly'
        # Schedule controller.run(business_id) at cadence

    async def update_schedule(self, business_id: str, new_cadence: str):
        # Re-schedule with new cadence
        ...
```

### API Endpoints

```
POST   /api/pipeline/run
  Body: { business_id }
  Manually trigger a pipeline run (bypasses schedule).
  Returns: { run_id, status }

GET    /api/pipeline/status/{business_id}
  Returns: current pipeline state (idle/running/last_run details)

GET    /api/pipeline/schedule/{business_id}
  Returns: current schedule config + next run time

PUT    /api/pipeline/schedule/{business_id}
  Body: { cadence: "daily" | "weekly" | "biweekly" }
  Updates schedule.
```

### Retry & Failure Handling
- **Source-down**: researcher logs failure per source, continues with others. Controller doesn't retry individual sources within a run — next scheduled run will try again.
- **Agent failure**: if researcher or advisor throws, controller marks run as failed, logs error. Does NOT auto-retry immediately (avoid hammering). Next scheduled run is the retry.
- **Partial success**: if some sources succeed and some fail, the run still produces a digest from available data. Failed sources noted in the digest footer.

---

## Frontend (Next.js)

### Pages / Components

```
/dashboard
  PipelineStatus
    - Current state: idle / running / last run timestamp
    - "Run now" button -> POST /api/pipeline/run
    - Next scheduled run time

/dashboard/settings (partial — scheduling part)
  ScheduleConfig
    - Cadence selector (daily / weekly / biweekly)
    - Shows next run time after change
    - Save -> PUT /api/pipeline/schedule/{business_id}
```

### UX Notes
- "Run now" is important for first-time experience — user wants to see results immediately after onboarding
- Pipeline status should be visible on the main dashboard (not buried in settings)
- If cold-start guard returns "incomplete", redirect user to targeted setup flow (not full onboarding)

---

## Acceptance Criteria
- [ ] Controller runs research() -> advise() as a fixed pipeline
- [ ] Cold-start guard correctly detects empty / incomplete / complete states
- [ ] Incomplete state returns exactly which fields are missing (no full re-ask)
- [ ] Pipeline runs on configured schedule (daily/weekly/biweekly)
- [ ] Manual "Run now" trigger works via API
- [ ] Failed runs are logged with error detail, don't crash the scheduler
- [ ] Partial success (some sources down) still produces a digest
- [ ] Schedule can be updated without restarting the server
