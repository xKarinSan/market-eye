# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Market Eye — a competitor monitoring agent that discovers competitors via AI and monitors their pricing, product launches, and messaging changes. Two-agent architecture (researcher + advisor) with a plain-code controller, backed by SQLite long-term memory.

## Commands

### Backend setup (one-time)
```bash
cd backend
python -m venv venv
source venv/bin/activate         # macOS/Linux (venv\Scripts\activate on Windows)
pip install -r requirements.txt
```

### Backend run (FastAPI, port 8000)
```bash
cd backend
source venv/bin/activate
export ANTHROPIC_API_KEY=sk-ant-...
uvicorn app.main:app --reload
```

The SQLite database is auto-created at `backend/data/market_eye.db` on first startup via the FastAPI lifespan in `app/main.py` → `database.init_db()`. To create it manually without starting the server:
```bash
cd backend
source venv/bin/activate
python -c "import asyncio; from app.database import init_db; asyncio.run(init_db())"
```

### Frontend (Next.js 16, port 3000)
```bash
cd frontend
npm install
npm run dev
npm run build          # production build
npm run lint           # eslint (flat config)
npx tsc --noEmit       # type check
```

### Reset database
```bash
rm backend/data/market_eye.db    # auto-recreated on next backend startup
```

## Architecture

**Monorepo with two independent apps** — no shared workspace tooling.

### Backend (`backend/`)
- **FastAPI** with async handlers, CORS configured for `localhost:3000`
- **SQLite via aiosqlite** — raw parameterized SQL, no ORM. Each request opens/closes its own connection via `get_db()`. DB auto-created at `backend/data/market_eye.db`
- **5 tables**: `businesses`, `competitors`, `signals`, `competitor_sources`, `monitoring_config`
- **Anthropic SDK** with tool-use pattern for structured LLM output (forces tool choice to get JSON). Model: `claude-sonnet-4-6`
- All IDs: `uuid.uuid4().hex`. All timestamps: `datetime.now(timezone.utc).isoformat()`
- Router pattern: `app/routers/<feature>.py` with prefix `/api/<feature>`
- Services: `app/services/<name>.py` for LLM/business logic

### Frontend (`frontend/`)
- **Next.js 16** App Router, **React 19**, **Tailwind CSS v4** (uses `@import "tailwindcss"` and `@theme inline` syntax)
- Path alias: `@/*` → `./src/*`
- API client at `src/lib/api.ts` — typed fetch wrappers, base URL from `NEXT_PUBLIC_API_URL` env var
- State via React `useState` + `localStorage` for cross-page persistence (e.g. `business_id`)
- Icons: `lucide-react`
- **Read `node_modules/next/dist/docs/`** before using Next.js APIs — this version has breaking changes from training data

### Data flow (onboarding, the only implemented feature so far)
1. Frontend collects business identity → `POST /api/onboarding/business`
2. Frontend requests proposals → `POST /api/onboarding/propose` → backend calls Claude with tool-use → returns proposed competitors/sources
3. User reviews/edits proposals → `POST /api/onboarding/confirm` → backend confirms selected competitors, deletes rejected ones, writes threshold
4. `GET /api/onboarding/status/{business_id}` — cold-start guard returns `empty`/`incomplete`/`complete`

### Planned features (not yet built)
See `docs/plans/00-overview.md` for the 6-feature roadmap. Test fixtures in `docs/test_data/`.

## Key Conventions
- Backend: Pydantic v2 models in `app/models.py` for all request/response schemas
- Frontend: `"use client"` on interactive components, server components by default
- Signal types: `pricing`, `product_launch`, `messaging` (the three v1 signals)
- "Complete" config means **confirmed** (user approved), not merely present
- Three memory write paths: researcher→state, advisor→history, user→config
