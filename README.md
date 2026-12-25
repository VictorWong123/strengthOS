# strengthOS

strengthOS is a mobile-first workout tracker. Log a session, reuse a routine, and see how your training changes over time.

[Open strengthOS](https://strength-os-nu.vercel.app) · [Log your first workout](docs/training.md) · [Run locally](#setup) · [Deploy](DEPLOYMENT.md)

| Tab | What you can do |
| --- | --- |
| Home | Rotate your 3D avatar, see its current outfit and points, open quests, and review your week and five most recent workouts. |
| Workout | Start an empty session or use a routine, browse exercises, log sets, and use rest timers. |
| Analytics | View training days, filter records and muscle group volume by period, and track exercise progress. |
| Profile | Edit training details and avatar gender, manage import access for connected AI apps, or delete your account. |

## Weekly and monthly quests

Each week has three quests. Each month has four assigned quests and one you choose. You can swap one unfinished quest per period. A workout can count toward both periods, with no daily quota. Completing quests, finishing a full set, and reaching milestones earn points. Home shows your balance and current outfit.

See [Quests and avatar](docs/quests.md) for the full catalog, points, rotation, and how progress is counted.

## Architecture

- [Frontend](frontend/) uses React 19, TypeScript, Vite, Tailwind CSS, and Three.js. The signed-in app reads and writes training data through Supabase under row level security (RLS).
- [Supabase](supabase/migrations/) provides Auth and PostgreSQL. The database owns workout history, routines, the exercise catalog, quest progress, points, and outfits. Database functions handle multi-step operations such as saving routines and awarding points.
- [Backend](backend/app/) runs FastAPI and FastMCP. It syncs exercises, serves protected exercise images, handles account deletion, and provides authenticated analytics and workout imports to MCP clients.

## Setup

Use Node.js `^20.19.0 || >=22.12.0`, npm, Python 3.11+, and a separate Supabase development project. Start both terminals at the repository root. The commands below use a POSIX shell.

### 1. Configure the development project

Follow [Database setup](DEPLOYMENT.md#database-setup) to apply the migrations and [Web authentication](docs/auth-setup.md) to configure the local sign-in and recovery URLs. Copy the templates once for a fresh checkout.

```bash
cp frontend/.env.example frontend/.env
cp backend/.env.example backend/.env
```

In `frontend/.env`, fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. In `backend/.env`, set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` for the same project. Leave `EXERCISE_API_PROVIDER=seed` to use the bundled exercises. The service-role key belongs on the server only. See the [configuration reference](DEPLOYMENT.md#configuration) for optional settings.

### 2. Start the backend

```bash
cd backend
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[dev]'
python -m uvicorn app.main:app --reload
```

On Windows PowerShell, use `py -m venv .venv` and `.\.venv\Scripts\Activate.ps1` for the environment steps. A request to [localhost:8000/health](http://localhost:8000/health) should return `{"status":"ok"}`. This checks that FastAPI is running. It does not check database connectivity.

### 3. Start the frontend

```bash
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). If the catalog is empty, [sync the exercises](#exercise-catalog-sync) first. Use a development account to try **Workout → Start empty workout**. Add an exercise, check off a set, and finish. Confirm the workout appears on **Home** after a reload.

## Exercise catalog sync

For a new development database, run the following once from the repository root with the backend virtual environment active. Even the bundled seed writes to the configured Supabase project.

```bash
cd backend
python -m app.scripts.sync_exercises
```

See [Catalog and images](DEPLOYMENT.md#catalog-and-images) for ExerciseDB credentials, sync behavior, and troubleshooting.

## MCP

Connect a client to `https://strengthos.onrender.com/mcp` to query your training history. Imports require a separate grant for that client under **Profile → Connected AI apps**. See the [MCP guide](docs/mcp.md) for connection instructions, the tool list, and a dry-run import.

## Testing

Run these commands from the repository root after installation, with the backend virtual environment active.

```bash
(cd frontend && node --test tests/*.test.mjs && npm run build)
(cd backend && python -m pytest -q)
```

The frontend command runs every utility test, then TypeScript and the Vite production build. For focused checks, run `npm run test:auth-flow`, `npm run test:return-to`, `npm run test:exercises`, or `npm run test:quests` inside `frontend/`.

## Deployment

[Deployment and operations](DEPLOYMENT.md) covers Supabase migration history, Vercel, Render, Docker, the HTTP routes, and release checks. [Repository guidelines](AGENTS.md) describe code organization and contributor conventions.
