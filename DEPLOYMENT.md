# Deployment and operations

strengthOS has three release targets. Supabase hosts PostgreSQL and Auth, Render runs the API and MCP server, and Vercel serves the web app. A Git push can trigger the web builds. It does **not** apply SQL migrations.

For local installation, start with the [README](README.md#setup). Use separate development credentials and check the target project before running a migration or catalog sync.

## Database setup

The [migration directory](supabase/migrations/) is the ordered schema history. A new project needs the whole history, including earlier versions of functions that later migrations replace. An existing project needs only its pending migrations.

Run these commands from the repository root with Supabase CLI 3.8.0. If the CLI is missing, use `npx supabase@3.8.0` in place of `supabase`. Set `SUPABASE_PROJECT_REF` in your shell to the project's reference ID. It is the part before `.supabase.co` in the default project URL.

```bash
supabase login
supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase migration list --remote
supabase db push --remote --dry-run
```

Compare remote versions with the numeric prefixes in the directory. If a version is missing locally, or the dry run proposes replaying an already installed change, compare the SQL and migration history before continuing. An empty production plan is expected when the release contains no schema changes.

After reviewing the pending SQL and confirming the target, apply it and verify that the two columns match.

```bash
supabase db push --remote
supabase migration list --remote
```

Create new migrations with `supabase migration new <name>`. If another deployment tool assigns a version, match the committed filename to the recorded version for that same SQL. Keep previously applied migrations intact.

### Access controls

- Normal app operations use the signed-in user's Supabase session. Keep RLS enabled and scope both reads and writes to the owner. `save_routine` saves a routine and its exercise rows in a single transaction.
- [Quest functions](docs/quests.md#where-progress-lives) calculate awards in PostgreSQL. The browser has no direct access to the private quest tables.
- Delegated OAuth clients cannot use ordinary app access to manage their own import privileges. On `mcp_import_permissions`, the ownership policy checks `(select auth.uid()) = user_id`. A separate restrictive policy requires a first-party session. Keep [both checks](supabase/migrations/20261225083113_optimize_mcp_import_permissions_rls.sql) in place.
- The backend service role can bypass RLS. Backend requests must derive identity from a verified token and scope repository calls to that user. Keep all privileged keys out of browser builds, Git, and logs.

## Configuration

Use [frontend/.env.example](frontend/.env.example) and [backend/.env.example](backend/.env.example) for local defaults. Run Python commands from `backend/` so settings load the correct `.env`. In production set variables on the appropriate service.

### Vercel and Vite

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL, shared with the backend. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public client key for that project. |
| `VITE_API_URL` | Trusted backend origin. Use `https://strengthos.onrender.com` for the hosted API or `http://localhost:8000` locally. |

Vite embeds these values at build time. Rebuild after changing them. Exercise images and account deletion send a user's bearer token to the API, so verify the HTTPS origin before deploying. For local development, `VITE_API_URL=/api` also works. The [Vite proxy](frontend/vite.config.ts) strips `/api` before forwarding to port 8000. Vercel has no equivalent API proxy.

### Render and backend jobs

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Same project URL as the web app. |
| `SUPABASE_ANON_KEY` | API key for validating bearer tokens at `/auth/v1/user`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only access for repository operations, catalog sync, and account deletion. |
| `FRONTEND_URL` | Exact web origin for CORS and MCP resource documentation. Use `https://strength-os-nu.vercel.app` in production. |
| `FRONTEND_ORIGIN` | Optional legacy additional allowed origin. Localhost on port 5173 is also allowed. |
| `BACKEND_PUBLIC_URL` | Public API origin used in OAuth discovery. Set it explicitly behind a proxy. Without a value the server uses the incoming request URL. |
| `ADMIN_API_KEY` | Secret checked against `x-admin-key`. When unset the admin sync route rejects all requests. |
| `EXERCISE_API_PROVIDER` | `seed` for bundled data or `exercisedb` for RapidAPI. |
| `EXERCISE_API_KEY` | RapidAPI secret, required for ExerciseDB calls. |
| `EXERCISE_API_HOST` | RapidAPI host, default `exercisedb.p.rapidapi.com`. |
| `EXERCISE_API_BASE_URL` | ExerciseDB base URL, default `https://exercisedb.p.rapidapi.com`. |
| `EXERCISE_SYNC_PAGE_SIZE` | Records per page, 1–500, default 100. |
| `EXERCISE_API_MAX_RETRIES` | Retry limit, 0–10, default 3. |
| `EXERCISE_API_MAX_RETRY_DELAY_SECONDS` | Delay cap, 1–300 seconds, default 30. |

## Release order

1. Run the [tests and frontend build](README.md#testing). Review the target project's migration history and apply compatible pending changes before releasing clients that depend on them. Check [Auth and redirect settings](docs/auth-setup.md).
2. Deploy the backend as a Render **Web Service**. Use the repository root with the [root Dockerfile](Dockerfile), or `backend/` with the [backend Dockerfile](backend/Dockerfile). The container runs Uvicorn on `0.0.0.0` using `PORT`, defaulting to 8000. Set the health check path to `/health`.
3. Set the Vercel root directory to `frontend/`. [vercel.json](frontend/vercel.json) runs `npm ci` and `npm run build`, serves `dist/`, and rewrites app routes to `index.html`. Preserve the no-store and no-referrer headers for `/login` and `/auth/reset`.
4. For a new project, populate the catalog. Run the checks below using an account intended for testing.

To run the same container locally from the repository root, choose the build command that matches your build context.

```bash
docker build -t strengthos-backend .
# For the backend-only build context, use this instead
# docker build -t strengthos-backend backend

docker run --env-file backend/.env -p 8000:8000 strengthos-backend
```

## HTTP routes

| Request | Access and behavior |
| --- | --- |
| `GET /health` | Public process liveness check. |
| `GET /.well-known/oauth-protected-resource` | Public MCP resource, Supabase authorization server, and scopes. |
| `/mcp` | FastMCP over HTTP with a verified bearer token. [Imports](docs/mcp.md#preview-a-workout-import) require a separate client grant. |
| `GET /exercise-images/{external_id}` | First-party app session. Optional `resolution` accepts 180 (default), 360, 720, or 1080. |
| `POST /admin/sync-exercises` | Admin key required. Writes to the configured Supabase catalog. |
| `DELETE /account` | First-party app session. Permanently deletes the signed-in account and cascades to owned data. |

## Catalog and images

Run [the sync command](README.md#exercise-catalog-sync) with the desired provider. It upserts on `(source, external_id)`, preserves workout relationships, records sync runs, and logs failed records. Inspect the returned counters before repeating a run. For an older ExerciseDB catalog missing singular `target`, `equipment`, or `bodyPart` fields, resync once and inspect a known exercise such as `0047`.

Instructions come from the visible Supabase catalog and remain usable if a demonstration is missing. The seed requires no RapidAPI access and ships without GIFs. For ExerciseDB, only the backend contacts the provider with the secret key.

The image proxy returns private responses cacheable for seven days. It stores validated images and the UTC daily request counter in `.cache/exercise-images/` under the server working directory. The limit of 500 provider misses per day is local to that storage. Separate instances or a reset filesystem do not share the counter.

If an image fails, inspect the response status without copying authorization headers. A `401` means the session failed validation, `403` requires an app session, `404` means the image is missing, `429` signals a local or upstream limit, `502` indicates a provider error or invalid image, and `503` indicates unavailable configuration or budget storage.

## Release checks

```bash
API=https://strengthos.onrender.com
curl -fsS "$API/health"
curl -fsS "$API/.well-known/oauth-protected-resource"
curl -i "$API/mcp"
```

Expect `{"status":"ok"}`, metadata naming the intended API and Supabase project, and an unauthenticated `401` with a `WWW-Authenticate` bearer challenge, respectively. Use `API=http://localhost:8000` for local checks.

Sign in and check the avatar, both quest periods, recent workouts, and a known exercise. Reload to confirm the same quests and balance. Check [MCP](docs/mcp.md) with a read-only tool. Use a development account for a workout round trip and an import preview. Keep account deletion and admin sync out of routine health checks.
