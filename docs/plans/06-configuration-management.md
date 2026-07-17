# Feature 6: Configuration Management

## Goal
After initial onboarding, the user can update their monitoring config: add/remove competitors, toggle signals, adjust threshold, change sources, update digest cadence. This is the third memory write path (user -> config), separate from the run pipeline.

## Relationship to Onboarding
Onboarding (Feature 1) creates the initial config. This feature provides CRUD for updating it post-onboarding. Same data layer, different entry point. Also covers the cold-start guard's "incomplete" branch — when the controller detects missing config, it routes here for targeted follow-ups.

---

## Backend (FastAPI + Python)

### API Endpoints

**Competitors:**
```
GET    /api/config/{business_id}/competitors
  Returns all competitors (confirmed and unconfirmed).

POST   /api/config/{business_id}/competitors
  Body: { name, domain? }
  Adds a new competitor. confirmed=false until user explicitly confirms.
  Returns: { competitor_id }

PUT    /api/config/{business_id}/competitors/{competitor_id}
  Body: { name?, domain?, confirmed? }
  Update competitor details or confirm.

DELETE /api/config/{business_id}/competitors/{competitor_id}
  Removes competitor + its sources + snapshots.
  Soft delete (archived) — preserve history.
```

**Competitor Sources:**
```
GET    /api/config/{business_id}/competitors/{competitor_id}/sources
  Returns all sources for a competitor.

POST   /api/config/{business_id}/competitors/{competitor_id}/sources
  Body: { signal_type, url }
  Adds a source. confirmed=false initially.

PUT    /api/config/{business_id}/competitors/{competitor_id}/sources/{source_id}
  Body: { url?, confirmed? }
  Update source URL or confirm.

DELETE /api/config/{business_id}/competitors/{competitor_id}/sources/{source_id}
  Removes a source.
```

**Signals:**
```
GET    /api/config/{business_id}/signals
  Returns signal types and their enabled state.

PUT    /api/config/{business_id}/signals/{signal_id}
  Body: { enabled }
  Toggle a signal type on/off.
```

**Threshold:**
```
GET    /api/config/{business_id}/threshold
  Returns current meaningful threshold config.

PUT    /api/config/{business_id}/threshold
  Body: { pricing_pct?, materiality_level?, ... }
  Updates threshold. Takes effect on next run.
```

**Business Identity:**
```
GET    /api/config/{business_id}/business
  Returns business identity fields.

PUT    /api/config/{business_id}/business
  Body: { company_name?, domain?, industry?, product_service?, ... }
  Updates business identity. May trigger re-proposal of competitors/signals.
```

**Digest Preferences:**
```
GET    /api/config/{business_id}/digest
  Returns digest cadence + channel config.

PUT    /api/config/{business_id}/digest
  Body: { cadence?, channel? }
  Updates digest preferences. Reschedules pipeline if cadence changed.
```

### Config Change Side Effects
- **Competitor added**: next run includes this competitor. No snapshot yet = first run captures baseline (no diff, no changes reported for new competitor on first run).
- **Competitor removed (archived)**: excluded from future runs. History preserved.
- **Source URL changed**: next run treats it as a fresh source (no prior snapshot to diff against for that URL).
- **Signal toggled off**: researcher skips that signal type. Existing history preserved.
- **Threshold changed**: advisor applies new threshold on next run. No retroactive re-scoring.
- **Cadence changed**: scheduler updates immediately. Next run at new cadence.
- **Business identity changed**: may warrant re-proposing competitors. Surface a prompt: "Your business description changed — want us to suggest updated competitors?"

---

## Frontend (Next.js)

### Pages / Components

```
/dashboard/settings
  SettingsLayout (tabs or sections)
    - Business Profile
    - Competitors
    - Signals & Sources
    - Threshold
    - Digest Preferences

/dashboard/settings/business
  BusinessProfileForm
    - Edit business identity fields
    - Save triggers re-proposal prompt if product_service changed

/dashboard/settings/competitors
  CompetitorList
    - Table: name, domain, confirmed status, source count
    - Add competitor button -> inline form or modal
    - Edit/archive actions per row
    - Click competitor -> CompetitorDetail

/dashboard/settings/competitors/{id}
  CompetitorDetail
    - Edit competitor name/domain
    - Sources list: URL, signal type, confirmed status
    - Add/edit/remove sources
    - "Suggest sources" button -> LLM proposes URLs for this competitor

/dashboard/settings/signals
  SignalConfig
    - Toggle switches for each signal type (pricing, product, messaging)
    - Description of what each signal watches

/dashboard/settings/threshold
  ThresholdConfig
    - Pricing change %: slider or number input
    - Materiality level: low/medium/high selector
    - Explanation of what each setting means with examples

/dashboard/settings/digest
  DigestConfig
    - Cadence selector: daily / weekly / biweekly
    - Channel: in_app (v1 only)
    - Shows next scheduled run after change
```

### UX Notes
- Settings page should be discoverable but not in the way — gear icon in sidebar
- Each section saves independently (no giant "Save all" button)
- Changes take effect on next run — show this clearly ("Takes effect on next scheduled run")
- Competitor management is the most complex section — keep the list scannable

---

## Acceptance Criteria
- [ ] User can add, edit, and archive competitors
- [ ] User can add, edit, and remove competitor sources
- [ ] User can toggle signal types on/off
- [ ] User can adjust meaningful threshold (pricing %, materiality level)
- [ ] User can update business identity with optional re-proposal prompt
- [ ] User can change digest cadence (schedule updates immediately)
- [ ] Archived competitors are excluded from runs but history is preserved
- [ ] New competitors get baseline capture on first run (no spurious changes)
- [ ] Config changes are reflected in next pipeline run
