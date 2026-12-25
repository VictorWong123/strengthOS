# Repository Guidelines

## Project Shape

See the [README](README.md) for setup and the [deployment guide](DEPLOYMENT.md) for environment settings and releases.

- `frontend/` contains the mobile-first React 19 and TypeScript app with Vite, Tailwind CSS, Supabase, Lucide, Three.js, and Vercel config.
- `backend/` contains FastAPI routes for account deletion, ExerciseDB sync and images, OAuth discovery, and the FastMCP server.
- `supabase/migrations/` contains the PostgreSQL schema, constraints, indexes, RLS policies, and functions for routines, imports, quests, and rewards.

Frontend source lives in `frontend/src/`. Reusable UI components live in `frontend/src/components/`, shared helpers and app types in `frontend/src/lib/`, and frontend utility tests in `frontend/tests/`. The [quest components](frontend/src/components/quests/) own the Home avatar, quest sheet, and reward receipts.

Backend source lives in `backend/app/`. Tests live in `backend/tests/`. Keep provider logic in `backend/app/providers/`, shared analytics/business logic in `backend/app/services/`, database access in `backend/app/repositories/`, API routes in `backend/app/routers/`, import validation and normalization in `backend/app/imports/`, and MCP tool registration in `backend/app/mcp/`.

## Source Of Truth

Supabase PostgreSQL is the only database and source of truth for users, exercises, workouts, routines, sets, sync runs, profiles, import permissions, quest awards, and outfits.

Do not introduce a second application database, local persistence layer, or backend-side mirror of user workout state. The frontend should use Supabase client reads/writes protected by RLS for normal app data. Backend services should query Supabase through the established repository/service pattern.

MCP and backend user-scoped operations must derive the user from a validated Supabase bearer token. Never trust a client-provided `user_id` for user-scoped data access.

## Frontend Style

Use TypeScript, React function components, and hooks. Components use `PascalCase`. Hooks and helpers use `camelCase`.

Keep feature UI in focused components under `frontend/src/components/`. Put reusable logic in `frontend/src/lib/` when it is shared by multiple components or tests. Prefer existing primitives from `frontend/src/components/ui/` before adding new ad hoc button, card, sheet, header, or banner markup.

Keep UI components small and single-purpose. If a component file renders multiple unrelated controls, surfaces, layouts, or behaviors, split it into focused components named after the thing they own. For example, shared primitives should live under `frontend/src/components/ui/`, with one component per file and a short top comment explaining what that component is for. Use the `frontend/src/components/ui/index.ts` barrel for exports, but do not recreate a large catch-all `ui.tsx` file.

Keep screens dense, direct, and touch-friendly. Follow the existing light theme, Tailwind tokens, bottom navigation, shared `MobileHeader`, bottom sheets, dialogs, and banner patterns.

Use lucide icons for icon buttons when an icon exists. Keep labels and status text concise. Avoid adding explanatory in-app copy about how features work unless the current UI pattern already does it.

`frontend/src/App.tsx` handles authentication and mounts a new `SessionApp` per account. When reading or writing workout data, preserve the current client-side Supabase pattern in `frontend/src/components/session/` and `frontend/src/lib/trainingQueries.ts` unless the change intentionally moves behavior into a shared helper or backend service.

## Backend Style

Use Python 3.11+, FastAPI, Pydantic settings, async HTTP clients, and the existing service/repository/provider boundaries.

Backend public modules, services, providers, and scripts should include useful docstrings explaining purpose, side effects, and failure behavior. Keep route handlers thin. Put reusable behavior in services or repositories.

Provider code should normalize external ExerciseDB data before storage. Sync behavior should remain idempotent, upsert by `(source, external_id)`, preserve workout relationships, record sync runs, and log failed records.

Admin endpoints must require `x-admin-key`. Service-role Supabase operations belong on the backend only.

FastMCP tools must remain authenticated and user-scoped. Analytics tools are read-only. `import_workouts` is the only write tool and may insert completed workouts only for an explicitly authorized OAuth client. Add new MCP behavior through shared backend services where possible so REST, tests, and MCP do not duplicate logic.

## Runtime Surface

The [HTTP route reference](DEPLOYMENT.md#http-routes) documents access requirements for these endpoints.

- `GET /health`
- `POST /admin/sync-exercises`
- `DELETE /account`
- `GET /.well-known/oauth-protected-resource`
- `GET /exercise-images/{external_id}?resolution=180|360|720|1080`
- `/mcp`

The [MCP guide](docs/mcp.md) covers connection, permissions, and the following tools.

- `import_workouts`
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

## Environment And Secrets

Frontend configuration is limited to the following variables.

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_API_URL
```

The backend reads the following variables.

```text
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
FRONTEND_URL
FRONTEND_ORIGIN
BACKEND_PUBLIC_URL
EXERCISE_API_PROVIDER
EXERCISE_API_KEY
EXERCISE_API_HOST
EXERCISE_API_BASE_URL
EXERCISE_SYNC_PAGE_SIZE
ADMIN_API_KEY
EXERCISE_API_MAX_RETRIES
EXERCISE_API_MAX_RETRY_DELAY_SECONDS
```

Never expose `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_API_KEY`, or `EXERCISE_API_KEY` in frontend code. Keep ExerciseDB access backend-only. Use `EXERCISE_API_PROVIDER=seed` for local seeded data unless RapidAPI credentials are configured.

## Testing

Backend tests use `pytest`. Files should be named `test_*.py`. Add focused tests for providers, normalization, sync behavior, admin auth, Supabase repositories, authentication, user scoping, analytics, MCP tools, ExerciseDB sync, image proxy behavior, and migration SQL changes.

Run `node --test tests/*.test.mjs` from `frontend/` for all frontend utility tests. For frontend changes, `npm run build` is the required verification step. Run `npm run test:return-to` when changing auth redirect or return-to helpers. Focused scripts also cover `test:auth-flow`, `test:exercises`, and `test:quests`.

For SQL changes, update or add migration tests in `backend/tests/test_migration_sql.py` when constraints, policies, indexes, or table shapes change.

## Migrations

Add new Supabase schema changes as new files under `supabase/migrations/`. Do not edit old migrations unless the user explicitly asks and the database has not consumed them.

Compare migration versions with the linked Supabase project before a release. See [database setup](DEPLOYMENT.md#database-setup).

Keep RLS policies user-scoped. Workout, routine, set, profile, and user-owned exercise rows must not be readable or writable across users. [Quest awards](docs/quests.md#where-progress-lives) are calculated in PostgreSQL. App-only operations such as changing import permissions and claiming quest progress reject delegated OAuth sessions.

## Resource Hygiene

Close local servers, watchers, and test processes after verification. Remove temporary artifacts before finishing. Do not delete unrelated user files.

Exercise image cache files and the daily provider counter belong under `backend/.cache/exercise-images`. Pytest cache fixtures may create `backend/pytest-cache-files-*` folders and should clean them up.

## Commit And PR Notes

Use short imperative commit messages like these.

```text
Add routine reorder controls
Protect exercise image proxy
```

Pull requests should include a concise summary, verification commands run, screenshots for UI changes, and notes about migrations or environment variables.
