"""Calculate training metrics from joined rows without performing repository reads."""

from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from typing import Any

from app.services.training_rows import Row, TrainingRow, exercise_summary

Number = float | int

MAX_ONE_REP_MAX_REPS = 15
MIN_STAGNATION_EXPOSURES = 3
DEFAULT_UNDERTRAINED_SET_THRESHOLD = 4


def estimated_one_rep_max(weight: Number | None, reps: int | None) -> float | None:
    """Return an Epley estimate for sets with a weight and 1 to 15 reps."""

    if weight is None or reps is None or reps <= 0 or reps > MAX_ONE_REP_MAX_REPS:
        return None
    return round(float(weight) * (1 + reps / 30), 2)


def is_working_set(set_row: dict[str, Any]) -> bool:
    """Exclude unfinished sets and those marked as warmups in notes."""

    if not set_row.get("is_completed"):
        return False
    notes = str(set_row.get("notes") or "").casefold()
    return "warm" not in notes


def working_volume(set_row: dict[str, Any]) -> float:
    """Return weight times reps for completed working sets."""

    if not is_working_set(set_row):
        return 0.0
    return float(set_row.get("weight") or 0) * int(set_row.get("reps") or 0)


def _best_set(sets: list[Row]) -> Row | None:
    best = None
    for set_row in sets:
        if not is_working_set(set_row):
            continue
        estimate = estimated_one_rep_max(set_row.get("weight"), set_row.get("reps"))
        if estimate is not None and (best is None or estimate > best["estimated_1rm"]):
            best = {
                "weight": set_row.get("weight"),
                "reps": set_row.get("reps"),
                "rpe": None,
                "estimated_1rm": estimate,
            }
    return best


def daily_performances(by_date: dict[str, list[Row]]) -> list[Row]:
    """Return each date's best working set and total volume, oldest first."""

    return [
        {
            "date": day,
            "best_set": _best_set(sets),
            "working_volume": round(sum(working_volume(item) for item in sets), 2),
        }
        for day, sets in sorted(by_date.items())
    ]


def _percent_change(start: Number | None, end: Number | None) -> float | None:
    if start in (None, 0) or end is None:
        return None
    return round(((float(end) - float(start)) / float(start)) * 100, 2)


def strength_summary(performances: list[Row]) -> Row:
    """Compare the first and last available estimates and daily volumes independently."""

    estimates = [p["best_set"]["estimated_1rm"] for p in performances if p["best_set"]]
    volumes = [p["working_volume"] for p in performances]
    max_change = _percent_change(estimates[0], estimates[-1]) if len(estimates) > 1 else None
    volume_change = _percent_change(volumes[0], volumes[-1]) if len(volumes) > 1 else None
    if max_change is None:
        classification = "insufficient_data"
    elif max_change > 2:
        classification = "progressing"
    elif max_change < -2:
        classification = "regressing"
    else:
        classification = "stable"
    return {
        "estimated_1rm_change_percent": max_change,
        "volume_change_percent": volume_change,
        "classification": classification,
    }


def weekly_summary(rows: list[TrainingRow]) -> list[Row]:
    """Count distinct workouts and working sets in each Monday-starting week."""

    weeks: dict[str, Row] = {}
    for row in rows:
        day = row["started_at"].date()
        start = (day - timedelta(days=day.weekday())).isoformat()
        week = weeks.setdefault(start, {"workout_ids": set(), "working_sets": 0, "volume": 0.0})
        week["workout_ids"].add(row["workout_id"])
        if is_working_set(row["set"]):
            week["working_sets"] += 1
            week["volume"] += working_volume(row["set"])
    return [
        {
            "week_start": start,
            "workouts": len(week["workout_ids"]),
            "working_sets": week["working_sets"],
            "volume": round(week["volume"], 2),
        }
        for start, week in sorted(weeks.items())
    ]


def muscle_volumes(rows: list[TrainingRow]) -> list[Row]:
    """Sum volume in first-seen muscle order, including groups with zero volume."""

    volume: Counter[str] = Counter()
    for row in rows:
        muscle = row["exercise"].get("primary_muscle") or "unknown"
        volume[muscle] += working_volume(row["set"])
    return [{"muscle_group": key, "volume": round(value, 2)} for key, value in volume.items()]


def personal_records(rows: list[TrainingRow]) -> list[Row]:
    """Keep the first occurrence of each exercise's highest estimated one-rep max."""

    records: dict[str, Row] = {}
    for row in rows:
        set_row = row["set"]
        if not is_working_set(set_row):
            continue
        estimate = estimated_one_rep_max(set_row.get("weight"), set_row.get("reps"))
        if estimate is None:
            continue
        exercise = row["exercise"]
        current = records.get(exercise["id"])
        if current is None or estimate > current["estimated_1rm"]:
            records[exercise["id"]] = {
                "exercise": exercise_summary(exercise),
                "date": row["started_at"].date().isoformat(),
                "weight": set_row.get("weight"),
                "reps": set_row.get("reps"),
                "estimated_1rm": estimate,
            }
    return list(records.values())


def stagnating_exercises(rows: list[TrainingRow]) -> list[Row]:
    """Find exercises gaining at most 2% across at least three distinct dates."""

    by_exercise: dict[str, list[Row]] = defaultdict(list)
    for row in rows:
        estimate = estimated_one_rep_max(row["set"].get("weight"), row["set"].get("reps"))
        if is_working_set(row["set"]) and estimate is not None:
            by_exercise[row["exercise"]["id"]].append({**row, "estimated_1rm": estimate})

    findings = []
    for sets in by_exercise.values():
        dates = {item["started_at"].date() for item in sets}
        if len(dates) < MIN_STAGNATION_EXPOSURES:
            continue
        # min/max both take the first matching set when several share a timestamp.
        first = min(sets, key=lambda item: item["started_at"])["estimated_1rm"]
        latest = max(sets, key=lambda item: item["started_at"])["estimated_1rm"]
        change = _percent_change(first, latest)
        if change is not None and change <= 2:
            findings.append(
                {
                    "exercise": exercise_summary(sets[0]["exercise"]),
                    "exposures": len(dates),
                    "estimated_1rm_change_percent": change,
                    "evidence": [
                        {
                            "date": item["started_at"].date().isoformat(),
                            "estimated_1rm": item["estimated_1rm"],
                        }
                        for item in sets[-MIN_STAGNATION_EXPOSURES:]
                    ],
                }
            )
    return findings


def undertrained_muscle_groups(rows: list[TrainingRow], today: date) -> list[Row]:
    """Report low working-set exposure and the age of the most recent session."""

    counts: Counter[str] = Counter()
    last_trained: dict[str, datetime] = {}
    for row in rows:
        if not is_working_set(row["set"]):
            continue
        muscle = row["exercise"].get("primary_muscle") or "unknown"
        counts[muscle] += 1
        last_trained[muscle] = max(last_trained.get(muscle, row["started_at"]), row["started_at"])
    return [
        {
            "muscle_group": muscle,
            "working_sets": count,
            "days_since_last_trained": (today - last_trained[muscle].date()).days,
        }
        for muscle, count in counts.items()
        if count < DEFAULT_UNDERTRAINED_SET_THRESHOLD
    ]
