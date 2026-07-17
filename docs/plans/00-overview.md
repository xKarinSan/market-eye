# Market Eye - Feature Plan Overview

Tech stack: **Python + FastAPI** (backend) | **Next.js** (frontend) | **SQLite** (long-term memory)

Source spec: [V1 Technical docs](https://app.notion.com/p/3a0ce5d62908806eb3d9fda91a960499)

## Feature Breakdown

Each feature is end-to-end (backend API + frontend UI + data layer) and can be built incrementally.

| # | Feature | Summary |
|---|---------|---------|
| 1 | [Onboarding Flow](./01-onboarding-flow.md) | Collect business identity, propose competitors/signals, user confirms, config stored |
| 2 | [Researcher Agent](./02-researcher-agent.md) | Web search + page capture, diff against last-known state, output candidate changes |
| 3 | [Advisor Agent & Digest](./03-advisor-agent-digest.md) | Judge significance of changes, generate dated scannable digest |
| 4 | [Monitoring Pipeline](./04-monitoring-pipeline.md) | Controller: scheduling, cold-start guard, retry logic, research->advise orchestration |
| 5 | [Feedback & Learning](./05-feedback-learning.md) | User flags/dismisses digest items, feedback shapes future precision |
| 6 | [Configuration Management](./06-configuration-management.md) | Post-onboarding CRUD for competitors, signals, threshold, cadence |

## Build Order

```
1. Onboarding Flow          (foundation: schema + config store + first user interaction)
   |
2. Researcher Agent         (core detection loop)
   |
3. Advisor Agent & Digest   (core judgment + output)
   |
4. Monitoring Pipeline      (ties 2+3 together with scheduling + guards)
   |
5. Feedback & Learning      (closes the loop)
   |
6. Configuration Management (edit what onboarding created)
```
