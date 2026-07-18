# Market Eye — Setup & Running Instructions

## Prerequisites

- Python 3.11+
- Node.js 18+
- npm
- An [Anthropic API key](https://console.anthropic.com/)

## Backend (FastAPI)

```bash
cd backend

# Create and activate a virtual environment
python -m venv venv
source venv/bin/activate    # macOS/Linux
# venv\Scripts\activate     # Windows

# Install dependencies
pip install -r requirements.txt

# Set your Anthropic API key
export ANTHROPIC_API_KEY=sk-ant-...

# Start the server (port 8000)
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`. Interactive docs at `http://localhost:8000/docs`.

The SQLite database is created automatically at `backend/data/market_eye.db` on first startup.

To create the database without starting the server:

```bash
cd backend
source venv/bin/activate
python -c "import asyncio; from app.database import init_db; asyncio.run(init_db())"
```

This runs the same `init_db()` function that the FastAPI lifespan calls, creating all 5 tables (`businesses`, `competitors`, `signals`, `competitor_sources`, `monitoring_config`).

## Frontend (Next.js)

```bash
cd frontend

# Install dependencies
npm install

# Start the dev server (port 3000)
npm run dev
```

Open `http://localhost:3000` in your browser.

## Environment Variables

### Backend

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key for competitor proposal generation |

### Frontend

| Variable | Default | Description |
|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Backend API base URL |

The frontend `.env.local` is pre-configured for local development.

## Running Both Together

Open two terminal windows:

```bash
# Terminal 1 — Backend
cd backend
source venv/bin/activate
export ANTHROPIC_API_KEY=sk-ant-...
uvicorn app.main:app --reload

# Terminal 2 — Frontend
cd frontend
npm run dev
```

Then visit `http://localhost:3000` and click **Get Started** to begin onboarding.

## Resetting Data

To start fresh, delete the SQLite database:

```bash
rm backend/data/market_eye.db
```

It will be recreated on the next backend startup.

## Project Structure

```
market-eye/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, lifespan
│   │   ├── database.py          # SQLite schema + connection
│   │   ├── models.py            # Pydantic request/response models
│   │   ├── routers/
│   │   │   └── onboarding.py    # Onboarding API endpoints
│   │   └── services/
│   │       └── proposal.py      # LLM-based competitor proposal
│   ├── data/                    # SQLite DB (auto-created)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx             # Landing page
│   │   │   ├── onboarding/page.tsx  # Onboarding flow
│   │   │   └── dashboard/page.tsx   # Dashboard (placeholder)
│   │   ├── components/
│   │   │   └── onboarding/
│   │   │       ├── BusinessInfoForm.tsx
│   │   │       ├── ProposalReview.tsx
│   │   │       └── SetupComplete.tsx
│   │   └── lib/
│   │       └── api.ts           # Typed API client
│   └── .env.local
└── docs/
    ├── setup.md                 # ← You are here
    ├── plans/                   # Feature plans
    └── test_data/               # Test fixtures
```
