"""ExerciseDB provider backed by RapidAPI."""

from typing import Any
from urllib.parse import quote

import httpx

from app.config import Settings
from app.providers.base import ExerciseProvider, ProviderExercise
from app.providers.exercisedb_client import EXERCISEDB_ID_PATTERN, ExerciseDBClient
from app.providers.normalization import titleish


def _text_list(value: object) -> list[str]:
    """Accept a single step or a list without splitting a string into characters."""

    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        return []
    return [s.strip() for s in value if isinstance(s, str) and s.strip()]


def _label(item: dict[str, Any], *keys: str) -> str | None:
    """Read the first nonempty label from the current or legacy field names."""

    for key in keys:
        values = _text_list(item.get(key))
        if values:
            return titleish(values[0])
    return None


class ExerciseDBProvider(ExerciseProvider):
    """Fetch and normalize exercises from ExerciseDB through RapidAPI."""

    source = "exercisedb"

    def __init__(self, settings: Settings) -> None:
        """Create a provider using backend-only RapidAPI credentials."""

        self.settings = settings
        self.failures: list[dict[str, Any]] = []
        self.client = ExerciseDBClient(settings)

    async def list_exercises(self) -> list[ProviderExercise]:
        """Fetch the paginated ExerciseDB catalog."""

        self.failures = []
        async with httpx.AsyncClient(timeout=30) as client:
            response = await self.client.get(
                client,
                "/exercises",
                params={"limit": self.settings.exercise_sync_page_size, "offset": 0},
            )
            if response.status_code == 403:
                return await self._list_exercises_by_body_part(client)

            response.raise_for_status()
            return await self._list_paginated_exercises(
                client, "/exercises", first_response=response
            )

    async def _list_exercises_by_body_part(
        self, client: httpx.AsyncClient
    ) -> list[ProviderExercise]:
        """Fetch the catalog through body-part endpoints when the all-exercises endpoint is unavailable."""

        response = await self.client.get(client, "/exercises/bodyPartList")
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, list):
            raise TypeError("ExerciseDB bodyPartList response must be a list.")

        exercises_by_external_id: dict[str, ProviderExercise] = {}
        for body_part in payload:
            if not isinstance(body_part, str) or not body_part:
                continue
            page_exercises = await self._list_paginated_exercises(
                client,
                f"/exercises/bodyPart/{quote(body_part, safe='')}",
            )
            for exercise in page_exercises:
                exercises_by_external_id[exercise.external_id] = exercise

        return list(exercises_by_external_id.values())

    async def _list_paginated_exercises(
        self,
        client: httpx.AsyncClient,
        path: str,
        *,
        first_response: httpx.Response | None = None,
    ) -> list[ProviderExercise]:
        """Fetch and normalize one paginated ExerciseDB list endpoint."""

        exercises: list[ProviderExercise] = []
        seen_external_ids: set[str] = set()
        offset = 0
        limit = self.settings.exercise_sync_page_size

        while True:
            if first_response is not None and offset == 0:
                response = first_response
            else:
                response = await self.client.get(
                    client,
                    path,
                    params={"limit": limit, "offset": offset},
                )

            response.raise_for_status()
            page = response.json()
            if not isinstance(page, list):
                raise TypeError("ExerciseDB exercise list response must be a list.")
            if not page:
                break
            new_count = 0
            for item in page:
                try:
                    exercise = self._normalize(item)
                    if exercise.external_id in seen_external_ids:
                        continue
                    seen_external_ids.add(exercise.external_id)
                    exercises.append(exercise)
                    new_count += 1
                except (ValueError, TypeError):
                    raw = item if isinstance(item, dict) else {}
                    identifier = str(raw.get("exerciseId") or raw.get("id") or "")
                    valid_id = identifier if EXERCISEDB_ID_PATTERN.fullmatch(identifier) else None
                    self.failures.append({"external_id": valid_id})
            if new_count == 0:
                break
            offset += len(page)

        return exercises

    async def get_exercise(self, external_id: str) -> ProviderExercise | None:
        """Fetch a single ExerciseDB exercise by external ID."""

        if not EXERCISEDB_ID_PATTERN.fullmatch(external_id):
            raise ValueError("Invalid exercise id.")
        async with httpx.AsyncClient(timeout=30) as client:
            response = await self.client.get(client, f"/exercises/exercise/{external_id}")
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return self._normalize(response.json())

    async def search_exercises(self, query: str) -> list[ProviderExercise]:
        """Search by fetching the catalog and filtering normalized names."""

        normalized_query = query.lower()
        return [
            exercise
            for exercise in await self.list_exercises()
            if normalized_query in exercise.name.lower()
        ]

    async def list_equipment(self) -> list[str]:
        """Return equipment labels observed in the provider catalog."""

        return sorted(
            {exercise.equipment for exercise in await self.list_exercises() if exercise.equipment}
        )

    async def list_body_parts(self) -> list[str]:
        """Return body part labels observed in the provider catalog."""

        return sorted(
            {exercise.body_part for exercise in await self.list_exercises() if exercise.body_part}
        )

    async def list_target_muscles(self) -> list[str]:
        """Return target muscle labels observed in the provider catalog."""

        return sorted(
            {
                exercise.primary_muscle
                for exercise in await self.list_exercises()
                if exercise.primary_muscle
            }
        )

    def _normalize(self, item: dict[str, Any]) -> ProviderExercise:
        """Map ExerciseDB V2 fields into the provider-neutral model."""

        if not isinstance(item, dict):
            raise TypeError("Invalid ExerciseDB record.")
        external_id = str(item.get("exerciseId") or item.get("id") or "")
        name = item.get("name")
        if (
            not EXERCISEDB_ID_PATTERN.fullmatch(external_id)
            or not isinstance(name, str)
            or not name.strip()
        ):
            raise ValueError("Invalid ExerciseDB id or name.")
        secondary_muscles = _text_list(item.get("secondaryMuscles"))
        # Never publish third-party URLs or signed query parameters in the shared catalog.
        image_url = f"/api/exercise-images/{external_id}?resolution=180"
        return ProviderExercise(
            external_id=external_id,
            name=name.strip(),
            primary_muscle=_label(item, "targetMuscles", "target", "targetMuscle"),
            secondary_muscles=[titleish(muscle) or muscle for muscle in secondary_muscles],
            body_part=_label(item, "bodyParts", "bodyPart"),
            equipment=_label(item, "equipments", "equipment"),
            movement_category=_label(item, "exerciseType"),
            instructions=_text_list(item.get("instructions")),
            image_url=image_url,
            thumbnail_url=image_url,
        )
