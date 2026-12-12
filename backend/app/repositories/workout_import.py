"""Database access for authenticated, atomic workout imports."""

from typing import Any

from app.config import Settings
from app.imports.constants import DUPLICATE_TIME_TOLERANCE_SECONDS, MAX_IMPORT_REQUEST_BYTES
from app.imports.schemas import NormalizedWorkout
from app.services.supabase import SupabaseService


class WorkoutImportRepository:
    """Use backend-only Supabase credentials for import permission and RPC calls."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def __aenter__(self) -> "WorkoutImportRepository":
        self._supabase = SupabaseService(self._settings)
        await self._supabase.__aenter__()
        return self

    async def __aexit__(self, *_exc_info: object) -> None:
        await self._supabase.__aexit__(*_exc_info)

    async def can_client_import(self, user_id: str, client_id: str) -> bool:
        """Return whether the authenticated OAuth client has an active import grant."""

        rows = await self._supabase.select(
            "mcp_import_permissions",
            select="client_id",
            user_id=f"eq.{user_id}",
            client_id=f"eq.{client_id}",
            can_import="eq.true",
            limit=1,
        )
        return bool(rows)

    async def import_workout(
        self,
        user_id: str,
        workout: NormalizedWorkout,
        *,
        dry_run: bool,
    ) -> dict[str, Any]:
        """Run duplicate detection and optional insertion in one database transaction."""

        result = await self._supabase.rpc(
            "import_workout",
            {
                "p_user_id": user_id,
                "p_source": workout.source,
                "p_external_id": workout.external_id,
                "p_fingerprint": workout.fingerprint,
                "p_workout": workout.model_dump(mode="json"),
                "p_time_tolerance_seconds": DUPLICATE_TIME_TOLERANCE_SECONDS,
                "p_dry_run": dry_run,
                "p_max_payload_bytes": MAX_IMPORT_REQUEST_BYTES,
            },
        )
        if not isinstance(result, dict):
            raise ValueError("Workout import function returned an invalid result.")
        return result
