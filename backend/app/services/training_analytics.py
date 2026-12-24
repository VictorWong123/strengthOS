"""Read user-scoped training data and assemble the views shared by REST and MCP."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

from app.config import Settings
from app.repositories.supabase_training import TrainingRepository
from app.services import training_metrics as metrics
from app.services import training_rows as projections
from app.services.training_rows import Row, TrainingRow

MIN_DAYS = 1
MAX_DAYS = 3650
MIN_WEEKS = 1
MAX_WEEKS = 104

# Keep the existing public helpers and limits available from this module.
MAX_ONE_REP_MAX_REPS = metrics.MAX_ONE_REP_MAX_REPS
MIN_STAGNATION_EXPOSURES = metrics.MIN_STAGNATION_EXPOSURES
DEFAULT_UNDERTRAINED_SET_THRESHOLD = metrics.DEFAULT_UNDERTRAINED_SET_THRESHOLD
estimated_one_rep_max = metrics.estimated_one_rep_max
working_volume = metrics.working_volume
is_working_set = metrics.is_working_set
parse_timestamp = projections.parse_timestamp


def validate_days(days: int) -> int:
    """Validate a day-range tool argument."""

    if days < MIN_DAYS or days > MAX_DAYS:
        raise ValueError(f"days must be between {MIN_DAYS} and {MAX_DAYS}.")
    return days


def validate_weeks(weeks: int) -> int:
    """Validate a week-range tool argument."""

    if weeks < MIN_WEEKS or weeks > MAX_WEEKS:
        raise ValueError(f"weeks must be between {MIN_WEEKS} and {MAX_WEEKS}.")
    return weeks


async def _visible_exercises(
    repository: TrainingRepository, user_id: str, blocks: list[Row]
) -> dict[str, Row]:
    exercise_ids = list({row["exercise_id"] for row in blocks})
    visible = await repository.get_visible_exercises(user_id, exercise_ids=exercise_ids)
    return {row["id"]: row for row in visible}


class TrainingAnalyticsService:
    """Compute read-only workout, routine, and progress views from Supabase."""

    def __init__(self, settings: Settings) -> None:
        """Create a service using repository-backed Supabase reads."""

        self._settings = settings

    async def get_recent_workouts(self, user_id: str, days: int = 30) -> dict[str, Any]:
        """Return recent user workouts with exercises and sets attached."""

        days = validate_days(days)
        async with TrainingRepository(self._settings) as repository:
            workouts = await repository.get_recent_workouts(user_id, days)
            await self._attach_workout_children(repository, user_id, workouts)
        return {"date_range": self._date_range(days), "workouts": workouts}

    async def get_workout(self, user_id: str, workout_id: str) -> dict[str, Any]:
        """Return one user-owned workout with exercises and sets."""

        async with TrainingRepository(self._settings) as repository:
            workout = await repository.get_workout(user_id, workout_id)
            if not workout:
                return {
                    "workout": None,
                    "warnings": ["Workout was not found for the authenticated user."],
                }
            await self._attach_workout_children(repository, user_id, [workout])
        return {"workout": workout, "warnings": []}

    async def get_exercise_history(
        self,
        user_id: str,
        exercise_name: str,
        days: int = 90,
    ) -> dict[str, Any]:
        """Return dated working-set history for a visible exercise."""

        exercise, performances, warnings = await self._exercise_performances(
            user_id, exercise_name, days
        )
        return {
            "exercise": exercise,
            "date_range": self._date_range(days),
            "performances": performances,
            "warnings": warnings,
        }

    async def get_strength_progress(
        self,
        user_id: str,
        exercise_name: str,
        days: int = 90,
    ) -> dict[str, Any]:
        """Return estimated strength and volume trend for one exercise."""

        exercise, performances, warnings = await self._exercise_performances(
            user_id, exercise_name, days
        )
        summary = metrics.strength_summary(performances)
        return {
            "exercise": exercise,
            "date_range": self._date_range(days),
            "performances": performances,
            "summary": summary,
            "evidence": performances[-MIN_STAGNATION_EXPOSURES:],
            "warnings": warnings,
        }

    async def get_weekly_training_summary(self, user_id: str, weeks: int = 4) -> dict[str, Any]:
        """Return workout frequency, set count, and volume grouped by week."""

        rows = await self._training_rows(user_id, validate_weeks(weeks) * 7)
        return {"weeks": metrics.weekly_summary(rows)}

    async def get_volume_by_muscle_group(self, user_id: str, days: int = 30) -> dict[str, Any]:
        """Return completed working volume grouped by primary muscle."""

        rows = await self._training_rows(user_id, validate_days(days))
        volumes = metrics.muscle_volumes(rows)
        return {"date_range": self._date_range(days), "muscle_groups": volumes}

    async def get_personal_records(self, user_id: str, days: int = 365) -> dict[str, Any]:
        """Return best estimated 1RM records by exercise."""

        rows = await self._training_rows(user_id, validate_days(days))
        records = metrics.personal_records(rows)
        return {"date_range": self._date_range(days), "records": records}

    async def find_stagnating_exercises(self, user_id: str, days: int = 90) -> dict[str, Any]:
        """Find exercises with enough exposures but no recent estimated 1RM gain."""

        rows = await self._training_rows(user_id, validate_days(days))
        findings = metrics.stagnating_exercises(rows)
        return {"date_range": self._date_range(days), "stagnating_exercises": findings}

    async def find_undertrained_muscle_groups(self, user_id: str, days: int = 30) -> dict[str, Any]:
        """Find muscle groups with low recent working-set exposure."""

        rows = await self._training_rows(user_id, validate_days(days))
        findings = metrics.undertrained_muscle_groups(rows, datetime.now(UTC).date())
        return {"date_range": self._date_range(days), "undertrained_muscle_groups": findings}

    async def get_current_routines(self, user_id: str) -> dict[str, Any]:
        """Return current routines with routine exercises attached."""

        async with TrainingRepository(self._settings) as repository:
            routines = await repository.get_current_routines(user_id)
            routine_ids = [row["id"] for row in routines]
            blocks = await repository.get_routine_exercises_by_routines(routine_ids)
            exercises = await _visible_exercises(repository, user_id, blocks)
        projections.attach_exercises(routines, blocks, exercises, parent_key="routine_id")
        return {"routines": routines}

    async def get_user_profile(self, user_id: str) -> dict[str, Any]:
        """Return optional profile details for personalized training recommendations."""

        async with TrainingRepository(self._settings) as repository:
            profile = await repository.get_profile(user_id)
        return {"profile": projections.profile_summary(profile)}

    async def get_user_training_context(self, user_id: str) -> dict[str, Any]:
        """Return a compact profile, recent summary, records, and routine context."""

        profile = await self.get_user_profile(user_id)
        recent = await self.get_weekly_training_summary(user_id, weeks=4)
        records = await self.get_personal_records(user_id, days=365)
        routines = await self.get_current_routines(user_id)
        return {
            "profile": profile["profile"],
            "weekly_summary": recent,
            "personal_records": records,
            "routines": routines,
        }

    async def _exercise_performances(
        self,
        user_id: str,
        exercise_name: str,
        days: int,
    ) -> tuple[Row | None, list[Row], list[str]]:
        days = validate_days(days)
        async with TrainingRepository(self._settings) as repository:
            exercise = await repository.find_exercise_by_name(user_id, exercise_name)
            if not exercise:
                return None, [], ["Exercise was not found for the authenticated user."]
            workouts = await repository.get_recent_workouts(user_id, days)
            workout_ids = [row["id"] for row in workouts]
            workout_by_id = {row["id"]: row for row in workouts}
            blocks = await repository.get_workout_exercises_by_workouts(workout_ids)
            matching = [row for row in blocks if row["exercise_id"] == exercise["id"]]
            sets = await repository.get_sets_by_workout_exercises([row["id"] for row in matching])

        by_date = projections.sets_by_date(workout_by_id, matching, sets)
        return projections.exercise_summary(exercise), metrics.daily_performances(by_date), []

    async def _training_rows(self, user_id: str, days: int) -> list[TrainingRow]:
        async with TrainingRepository(self._settings) as repository:
            workouts = await repository.get_recent_workouts(user_id, days)
            workout_by_id = {row["id"]: row for row in workouts}
            blocks = await repository.get_workout_exercises_by_workouts(list(workout_by_id))
            exercises = await _visible_exercises(repository, user_id, blocks)
            block_by_id = {row["id"]: row for row in blocks}
            sets = await repository.get_sets_by_workout_exercises(list(block_by_id))
        return projections.training_rows(workout_by_id, block_by_id, exercises, sets)

    async def _attach_workout_children(
        self,
        repository: TrainingRepository,
        user_id: str,
        workouts: list[Row],
    ) -> None:
        workout_ids = [row["id"] for row in workouts]
        blocks = await repository.get_workout_exercises_by_workouts(workout_ids)
        exercises = await _visible_exercises(repository, user_id, blocks)
        sets = await repository.get_sets_by_workout_exercises([row["id"] for row in blocks])
        projections.attach_exercises(
            workouts, blocks, exercises, parent_key="workout_id", sets=sets
        )

    @staticmethod
    def _date_range(days: int) -> dict[str, str]:
        end = date.today()
        start = end - timedelta(days=days)
        return {"start": start.isoformat(), "end": end.isoformat()}
