# strengthOS

strengthOS is a dark, mobile-first workout tracker. Supabase PostgreSQL is the only database and source of truth for Auth, app data, generated APIs, and Row Level Security.

## Architecture

- Frontend: React, TypeScript, Tailwind CSS, Vite, and Vercel.
- Backend: FastAPI and FastMCP on a Render web service.
- Database/Auth: Supabase PostgreSQL and Supabase Auth.
- Exercise data: ExerciseDB synchronization directly into Supabase.

The frontend talks to Supabase for the existing workout app experience. The backend exposes `/health`, admin ExerciseDB sync endpoints, and `/mcp` tools. MCP tools validate a Supabase bearer token, derive the authenticated user id, and call shared backend services. Analytics tools read user-scoped data. The separately authorized import tool can add completed workouts without updating or deleting history. No secondary synchronization database is required.

## Environment

Frontend `.env`:

```text
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_API_URL=http://localhost:8000
```

Backend `.env`:

```text
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
FRONTEND_URL=http://localhost:5173
FRONTEND_ORIGIN=
BACKEND_PUBLIC_URL=http://localhost:8000
EXERCISE_API_PROVIDER=seed
EXERCISE_API_KEY=
EXERCISE_API_HOST=exercisedb.p.rapidapi.com
EXERCISE_API_BASE_URL=https://exercisedb.p.rapidapi.com
EXERCISE_SYNC_PAGE_SIZE=100
ADMIN_API_KEY=
EXERCISE_API_MAX_RETRIES=3
EXERCISE_API_MAX_RETRY_DELAY_SECONDS=30
```

Never put the Supabase service-role key or ExerciseDB credentials in frontend code.

For production deployment, see `DEPLOYMENT.md`.

For Google sign-in, email confirmation, password recovery, and exact redirect allowlist setup, see [`docs/auth-setup.md`](docs/auth-setup.md).

## Setup

Apply the [Supabase migrations](supabase/migrations) in filename order before deploying the frontend. The [routine save migration](supabase/migrations/20261224235857_save_routines_atomically.sql) provides the `save_routine` RPC used to create, edit and duplicate a routine with all its exercises in one transaction.

Install backend dependencies:

```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -e ".[dev]"
```

Install frontend dependencies:

```bash
cd frontend
npm install
```

Run the backend:

```bash
cd backend
uvicorn app.main:app --reload #or 
py -m uvicorn app.main:app --reload 

```

Run the frontend:

```bash
cd frontend
npm run dev
```

## Workout quests

The [avatar and points](supabase/migrations/20261224204252_workout_quests_and_wardrobe.sql), [quest rotation](supabase/migrations/20261224224645_rotate_workout_quests.sql) and [quest eligibility](supabase/migrations/20261224235859_freeze_quest_periods.sql) migrations require no new environment variables or scheduled jobs.

Home shows a rotatable avatar, the two items currently worn and the next quest. The Quests button opens the full list. Existing balances and outfits carry over. There is no store or spending API.

- Each Sunday starts a new set of three quests. Finish a workout for 20 points, then earn 10 each for a training goal and a logging or review goal.
- Each calendar month offers five larger quests. Train on three days or in two different weeks for 50 points. Four 30-point goals cover time, repeated practice, training and keeping a log.
- Each account gets a stable random draw for each period. A week that crosses a month boundary excludes metrics from both months. Workouts can advance multiple distinct goals. Only checked sets in completed workouts contribute to reps, sets and exercises.
- To review a workout, open it in Recent Workouts. A review can count on a rest day. The server records a completed workout at most once per active review quest and only when that quest is open.

The first device sets the account’s quest time zone. The authenticated `sync_workout_quests` RPC reconciles credits from the rollout week and month onward, including missed periods. The only inputs are the device time zone and an optional reviewed workout ID. No daily streak is required.

When expanding the quest pool, insert new metrics and let Postgres set `published_at`. Use `available_from` to schedule a later release. A weekly draw includes only goals published and available by local Sunday midnight. A monthly draw uses the Sunday on or before the first day of the month so a week spanning two months keeps its original exclusions. Keep existing goal rows intact because late imports use them to reconstruct past draws.

## Exercise Catalog Sync

Import the configured exercise provider into Supabase:

```bash
cd backend
python -m app.scripts.sync_exercises
```

Use `EXERCISE_API_PROVIDER=seed` for the bundled local catalog. Use `EXERCISE_API_PROVIDER=exercisedb` only when `EXERCISE_API_KEY` and `EXERCISE_API_HOST` are configured. The sync upserts by `(source, external_id)`, records sync runs, logs failed records, and preserves existing workout relationships.

### Exercise instructions and demonstrations

The app reads instructions from the signed-in user's visible Supabase catalog. A missing GIF does not prevent steps from appearing. The built-in seed catalog can run offline from ExerciseDB and contains no GIFs of its own.

Deploy the frontend before enabling the authenticated image route on the backend. Set `VITE_API_URL` to the HTTPS origin of your own backend, and set `FRONTEND_URL` on the backend to the exact frontend origin for CORS. Local Vite can proxy `/api` when `VITE_API_URL` is unset. The backend verifies the app session with `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Only the backend sends the RapidAPI key to ExerciseDB.

For a catalog synced before support for the singular `target`, `equipment` and `bodyPart` fields, run the sync command above from the configured backend once. It writes shared exercise and alias rows. Missing provider fields leave existing instructions and labels intact. Check the sync counters and inspect a known exercise such as `0047` before scheduling another run.

To verify images, open a workout while signed in and select an exercise. Inspect the status and content type of the `/exercise-images/{id}` response. A 401 indicates a missing or expired app session. A 429 can come from the daily cache-miss limit or ExerciseDB. A 502 indicates a failed or invalid provider response. A 503 indicates unavailable configuration or quota storage. Avoid copying authorization headers into reports.

## MCP

strengthOS exposes a remote MCP server for workout analytics and idempotent workout imports.

Production MCP endpoint:

```text
https://strengthos.onrender.com/mcp
```

Local development MCP endpoint:

```text
http://localhost:8000/mcp
```

The MCP server uses the remote HTTP transport provided by FastMCP. Every tool call must be authenticated as a strengthOS user:

```text
Authorization: Bearer <supabase_access_token>
```

The backend validates that token with Supabase Auth, derives the authenticated user and OAuth client identities, and never accepts a client-provided `user_id`. Analytics tools are read-only. `import_workouts` accepts up to 10 completed generic or native Hevy workouts, then atomically skips provider IDs, matching sessions, and overlaps that could double-count training. Enable imports for each trusted client under Profile > Connected AI apps. Imports are disabled by default.

### Connect ChatGPT

In ChatGPT, open:

```text
Settings > Apps > Create app
```

Create a custom app/connector with:

```text
Name: strengthOS
MCP server URL: https://strengthos.onrender.com/mcp
```

Do not paste bearer tokens into ChatGPT for normal use. Unauthenticated requests to `/mcp` return a `401` bearer challenge with this protected-resource metadata URL:

```text
https://strengthos.onrender.com/.well-known/oauth-protected-resource
```

That metadata tells the client that the MCP resource is `https://strengthos.onrender.com/mcp`, the authorization server is Supabase Auth, and supported scopes are `openid`, `email`, and `profile`. The OAuth flow redirects through the frontend consent page:

```text
https://strength-os-nu.vercel.app/oauth/consent
```

### Connect Codex

Add strengthOS to Codex as a hosted MCP server:

```bash
codex mcp add strengthos --url https://strengthos.onrender.com/mcp
codex mcp login strengthos --scopes openid,email,profile
```

If OAuth login is not available in your Codex environment, configure a bearer token from an environment variable:

```bash
export STRENGTHOS_SUPABASE_ACCESS_TOKEN=<supabase_access_token>
codex mcp add strengthos --url https://strengthos.onrender.com/mcp \
  --bearer-token-env-var STRENGTHOS_SUPABASE_ACCESS_TOKEN
```

### Connect With OpenAI Responses

For direct API usage through OpenAI Responses, configure the MCP tool with the hosted server URL:

```python
tools=[{
    "type": "mcp",
    "server_label": "strengthos",
    "server_url": "https://strengthos.onrender.com/mcp",
    "headers": {"Authorization": f"Bearer {access_token}"},
}]
```

### Connect Claude

In Claude's custom connectors UI, add a custom web connector with:

```text
Name: strengthOS
Remote MCP server URL: https://strengthos.onrender.com/mcp
```

Then connect/authenticate the connector when Claude prompts. Team and Enterprise workspaces may require an owner to add the connector before members can connect it.

For Claude Code, add the hosted HTTP MCP server:

```bash
claude mcp add --transport http strengthos https://strengthos.onrender.com/mcp
```

If your Claude client does not complete OAuth discovery, provide a current Supabase access token explicitly:

```bash
claude mcp add --transport http strengthos https://strengthos.onrender.com/mcp \
  --header "Authorization: Bearer <supabase_access_token>"
```

### Available Tools/endpoints

- `get_recent_workouts`
- `get_workout`
- `get_exercise_history`
- `get_strength_progress`
- `get_weekly_training_summary`
- `get_volume_by_muscle_group`
- `get_personal_records`
- `find_stagnating_exercises`
- `find_undertrained_muscle_groups`
- `get_current_routines`
- `get_user_profile`
- `get_user_training_context`

## Testing

```bash
cd frontend
npm run build
```

```bash
cd backend
pytest
```

Check liveness:

```bash
curl http://localhost:8000/health
```

## Docker And Render

Build the backend image:

```bash
cd backend
docker build -t strengthos-backend .
```

Run locally:

```bash
docker run --env-file .env -p 8000:8000 strengthos-backend
```

Deploy the backend to Render as a Web Service. Either:

- Leave the root directory at the repo root and use the root `Dockerfile`, or
- Set the root directory to `backend` and use `backend/Dockerfile`.

The container starts with:

```bash
uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
```

Render should expose `/health` and `/mcp` from the same backend process.
