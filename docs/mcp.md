# Connect to the strengthOS MCP server

Use the HTTP endpoint `https://strengthos.onrender.com/mcp` for the hosted service or `http://localhost:8000/mcp` with a [local backend](../README.md#setup). After connecting, try asking for a summary of your last four weeks of training.

The server has 12 read-only tools and one optional import tool. Each request requires a Supabase bearer token. FastAPI validates it with Supabase Auth and derives the user and OAuth client from the verified identity. Never paste tokens into chat or include `user_id` in a tool call.

## Connect a client

### ChatGPT

In **Settings → Apps → Create app**, name the app `strengthOS`, use the hosted MCP URL, and select OAuth. Sign in to strengthOS and review the consent screen. Availability depends on the workspace's app settings.

### Codex

```bash
codex mcp add strengthos --url https://strengthos.onrender.com/mcp
codex mcp login strengthos --scopes openid,email,profile
```

If the client lacks OAuth login, an access token held in the `STRENGTHOS_SUPABASE_ACCESS_TOKEN` environment variable can be used for reads. Choose this registration in place of the OAuth setup above.

```bash
codex mcp add strengthos --url https://strengthos.onrender.com/mcp \
  --bearer-token-env-var STRENGTHOS_SUPABASE_ACCESS_TOKEN
```

### Claude

Add the hosted MCP URL as a custom connector and authenticate when prompted. A workspace owner may need to enable it first. For Claude Code, register the HTTP server and follow the login prompt in `/mcp`.

```bash
claude mcp add --transport http strengthos https://strengthos.onrender.com/mcp
```

### OpenAI Responses API

In a server-side application, pass the signed-in user's current access token as `access_token`. Include this tool definition in the request's `tools` array.

```python
tools = [{
    "type": "mcp",
    "server_label": "strengthos",
    "server_url": "https://strengthos.onrender.com/mcp",
    "authorization": access_token,
}]
```

## Read-only tools

| Call | Result |
| --- | --- |
| `get_recent_workouts(days=30)` | Recent workouts with exercises and sets |
| `get_workout(workout_id)` | One workout and its exercise details |
| `get_exercise_history(exercise_name, days=90)` | Set history for an exercise |
| `get_strength_progress(exercise_name, days=90)` | Strength and volume trends |
| `get_weekly_training_summary(weeks=4)` | Week-by-week training totals |
| `get_volume_by_muscle_group(days=30)` | Volume grouped by primary muscle |
| `get_personal_records(days=365)` | Best estimated one-rep maximum by exercise |
| `find_stagnating_exercises(days=90)` | Exercises with enough training history and little recent progress |
| `find_undertrained_muscle_groups(days=30)` | Muscle groups with few working sets |
| `get_current_routines()` | Saved routines |
| `get_user_profile()` | Optional training profile |
| `get_user_training_context()` | Profile, routines, records, and recent training context |

See the [tool definitions](../backend/app/mcp/server.py) and [analytics service](../backend/app/services/training_analytics.py) for the response logic.

## Preview a workout import

`import_workouts(source, workouts, dry_run=False)` can add completed workouts. It cannot update or delete existing history. Import access is disabled by default. Connect through OAuth, then select **Profile → Connected AI apps → Enable** for that client. This grant is required even for a preview. An ordinary app session cannot import via MCP.

**Set `dry_run` to `true` for a preview.** Omitting it requests a real import. Here are example arguments for one generic workout.

```json
{
  "source": "training_log",
  "dry_run": true,
  "workouts": [
    {
      "external_id": "session-42",
      "name": "Lunch break",
      "started_at": "2026-06-15T12:00:00-04:00",
      "completed_at": "2026-06-15T12:30:00-04:00",
      "exercises": [
        {
          "name": "Bench press",
          "sets": [{ "weight": 40, "weight_unit": "kg", "reps": 8 }]
        }
      ]
    }
  ]
}
```

- Supply a stable source name and, when available, the source's workout ID. With `source` set to `hevy`, the tool also accepts native Hevy MCP workouts.
- Use timestamps with a time zone and a positive duration. Send 1–10 workouts, up to 50 exercises per workout and 50 sets per exercise. The serialized `workouts` array is limited to 2 MiB.
- Generic sets accept reps, weight, or duration in seconds. Weight defaults to `lb` and `kg` is converted to pounds. Set types include `working`, `warmup`, `failure`, and `drop`. Optional `rpe` ranges from 1 to 10. See the [schemas](../backend/app/imports/schemas.py) and [limits](../backend/app/imports/constants.py).

Review each result separately. `would_import` indicates a preview candidate. Matching IDs, fingerprints, and session times can be `skipped`. Overlaps or ambiguous matches can produce a `conflict`. Invalid entries can be `failed` while other entries succeed.

To save the intended sessions, resend the reviewed data with `dry_run` set to `false` and check for `imported`. Duplicate checks run again at write time. To prevent further imports, choose **Disable** for that app in Profile. This leaves its read access in place.

## Hevy CSV utility

The separate [CSV script](../backend/app/scripts/import_hevy.py) validates a Hevy export locally. With the backend virtual environment active, set `USER_ID` to the intended account UUID and run from `backend/`.

```bash
python -m app.scripts.import_hevy /path/to/workouts.csv --user-id "$USER_ID"
```

The script interprets timestamps in `America/New_York`. It defaults to a dry run. The optional `--emit-sql <path>` writes a transaction for manual review. The script never connects to a database. Keep exports and generated SQL private and outside Git.

## Troubleshooting

An unauthenticated request to `/mcp` should return `401` with a bearer challenge pointing to [protected resource metadata](https://strengthos.onrender.com/.well-known/oauth-protected-resource). If login loops, check the [OAuth server and consent configuration](auth-setup.md#oauth-for-connected-apps). If reads work and imports fail, verify that you enabled imports for the same OAuth client and account.
