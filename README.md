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

Apply the Supabase migrations in `supabase/migrations`.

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

## Weekly and monthly quests

Apply the twelve migrations from `20261225050553` through `20261225055018` in order before releasing the frontend. Migration `20261225055002` activates the new catalog. The last four optimize progress checks and let a planned return visit count toward both periods. Previously displayed quests keep their original targets and progress until each period resets. Existing balances and outfits carry over.

- Weeks start on Sunday and months on the first, using the account’s saved time zone. The first sync saves the draw. Refreshing or switching devices keeps it in place.
- Each week has a quick goal and two goals that require returning on another day. The draw excludes the previous week and prefers goals absent for three weeks.
- Each month has four assigned goals and a choice of three for the fifth. Picking the fifth leaves the monthly swap available. Each period allows one free swap of an unfinished goal.
- The server checks for duplicate objectives within each period, including replacements. A workout or review can contribute to both periods.
- Completing the full set adds 15 weekly or 75 monthly points. The first personal best improvement pays 50. Returning after seven full days away pays 15 once per calendar month. Finishing 10, 25, 50, 100, 250 and 500 lifetime workouts pays 50, 100, 150, 250, 500 and 1,000 points respectively.
- A monthly personal record goal can also be completed with three checked sets on each of four days. That route earns the quest reward without counting as a record.

The frontend calls `sync_workout_quests` for progress and reviews and `change_workout_quest` for choices, swaps, targets, plans and comparisons. Both use the signed-in account. Only the database calculates rewards and credits each ledger entry once.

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
