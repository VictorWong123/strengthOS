-- Keep delegated OAuth access behind the MCP backend instead of the Data API.
-- First-party email and social sessions do not carry a top-level client_id.

revoke truncate, references, trigger on table
  public.profiles,
  public.exercises,
  public.exercise_aliases,
  public.exercise_sync_runs,
  public.exercise_sync_failures,
  public.workouts,
  public.workout_exercises,
  public.workout_sets,
  public.routines,
  public.routine_exercises,
  public.exercise_cues,
  public.body_measurements,
  public.progress_photos,
  public.workout_operations,
  public.exercise_image_cache,
  public.provider_daily_usage,
  public.workout_import_identities,
  public.exercise_import_identities,
  public.workout_import_metadata,
  public.mcp_import_permissions
from anon, authenticated;

create policy "First-party sessions access profiles"
  on public.profiles as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access exercises"
  on public.exercises as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access exercise aliases"
  on public.exercise_aliases as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access workouts"
  on public.workouts as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access workout exercises"
  on public.workout_exercises as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access workout sets"
  on public.workout_sets as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access routines"
  on public.routines as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access routine exercises"
  on public.routine_exercises as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access exercise cues"
  on public.exercise_cues as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access body measurements"
  on public.body_measurements as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access progress photos"
  on public.progress_photos as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access workout operations"
  on public.workout_operations as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access workout import identities"
  on public.workout_import_identities as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access exercise import identities"
  on public.exercise_import_identities as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access workout import metadata"
  on public.workout_import_metadata as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access MCP import permissions"
  on public.mcp_import_permissions as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ? 'client_id', true) = false)
  with check (coalesce((select auth.jwt()) ? 'client_id', true) = false);

create policy "First-party sessions access progress photo objects"
  on storage.objects as restrictive for all to authenticated
  using (
    bucket_id <> 'progress-photos'
    or coalesce((select auth.jwt()) ? 'client_id', true) = false
  )
  with check (
    bucket_id <> 'progress-photos'
    or coalesce((select auth.jwt()) ? 'client_id', true) = false
  );
