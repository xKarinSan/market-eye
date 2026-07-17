# Feature 5: Feedback & Learning Loop

## Goal
After receiving a digest, the user can flag or dismiss individual items. This feedback is written to long-term memory and used by the advisor in future runs to improve precision. This closes the loop: detection -> judgment -> delivery -> feedback -> better judgment.

## Why This Matters
For a time-poor buyer, **precision matters more than recall**. They forgive a missed minor change faster than a noisy digest they stop opening. Feedback is how the advisor learns what "noisy" means for this specific user.

---

## Backend (FastAPI + Python)

### Data Layer (SQLite)

**Tables:**

```
digest_feedback
  id                  TEXT PRIMARY KEY
  digest_item_id      TEXT FK -> digest_items.id
  business_id         TEXT FK -> businesses.id
  action              TEXT NOT NULL       -- 'flagged' | 'dismissed' | 'useful' | 'not_relevant'
  reason              TEXT                -- optional user comment
  created_at          TIMESTAMP

feedback_patterns
  id                  TEXT PRIMARY KEY
  business_id         TEXT FK -> businesses.id
  pattern_type        TEXT NOT NULL       -- 'signal_type' | 'competitor' | 'keyword'
  pattern_value       TEXT NOT NULL       -- e.g. 'messaging', 'Acme Corp', 'minor UI change'
  dismiss_count       INTEGER DEFAULT 0
  flag_count          INTEGER DEFAULT 0
  last_updated        TIMESTAMP
```

### How the Advisor Uses Feedback

```python
# In advisor.py, during significance judgment:

class AdvisorAgent:
    async def score_with_feedback(self, change, business_id):
        # 1. Load feedback_patterns for this business
        # 2. Check if this change matches any dismissed patterns:
        #    - Same signal_type frequently dismissed? Lower significance
        #    - Same competitor frequently dismissed? Lower significance
        #    - Similar content to previously dismissed items? Lower significance
        # 3. Check if this change matches flagged patterns:
        #    - Similar to previously flagged items? Boost significance
        # 4. Adjust relevance/materiality scores accordingly
        # 5. This is a soft adjustment, not a hard filter —
        #    a genuinely big change still gets through even if
        #    the signal type was previously dismissed
```

### API Endpoints

```
POST   /api/feedback
  Body: { digest_item_id, action, reason? }
  Records feedback. Updates feedback_patterns aggregates.
  Returns: { id }

GET    /api/feedback/{business_id}/patterns
  Returns aggregated feedback patterns for this business.
  Used by advisor during scoring, and by frontend for transparency.

GET    /api/feedback/{business_id}/history
  Query: ?limit=20&offset=0
  Returns recent feedback actions (paginated).
```

### Feedback Pattern Aggregation
When feedback is submitted:
1. Record the raw feedback in `digest_feedback`
2. Update `feedback_patterns` counters:
   - Increment dismiss_count or flag_count for matching signal_type
   - Increment dismiss_count or flag_count for matching competitor
3. Patterns are aggregated, not raw — the advisor checks patterns, not individual feedback records

---

## Frontend (Next.js)

### Pages / Components

```
/dashboard/digests/{digest_id}
  DigestItem (enhanced with feedback actions)
    - Each item gets action buttons:
      - "Useful" (thumbs up) — confirms this was worth showing
      - "Not relevant" (thumbs down) — this shouldn't have been included
      - "Flag" (bookmark) — mark for follow-up / action
      - "Dismiss" (x) — actively suppress this type in future
    - Optional: text input for reason ("why not relevant?")
    - Visual indicator of past feedback on similar items

/dashboard/settings/preferences
  FeedbackPatterns
    - Shows learned patterns: "You've dismissed 5 messaging changes from Acme Corp"
    - Toggle: user can reset/override a pattern
    - Transparency: user understands why certain items are/aren't shown
```

### UX Notes
- Feedback should be **one click** — don't make the user explain every dismissal
- Optional reason field appears after the action, not before
- Show the impact: "Based on your feedback, we've reduced messaging alerts for Acme Corp"
- Pattern transparency builds trust — the user should never wonder "why did it stop showing me X?"

---

## Acceptance Criteria
- [ ] User can flag, dismiss, mark useful, or mark not-relevant on each digest item
- [ ] Feedback is stored and aggregated into patterns
- [ ] Advisor reads feedback patterns during significance scoring
- [ ] Dismissed patterns lower significance scores (soft adjustment, not hard filter)
- [ ] Flagged patterns boost significance scores
- [ ] User can view and reset learned patterns
- [ ] Feedback is one-click with optional reason
