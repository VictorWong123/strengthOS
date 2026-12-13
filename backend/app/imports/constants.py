"""Named limits and canonical values for workout imports."""

from decimal import Decimal
from enum import StrEnum

MAX_IMPORT_BATCH_SIZE = 10
MAX_EXERCISES_PER_WORKOUT = 50
MAX_SETS_PER_EXERCISE = 50
MAX_IMPORT_REQUEST_BYTES = 2 * 1024 * 1024
MAX_METADATA_BYTES = 8 * 1024
MAX_EXTERNAL_ID_LENGTH = 500
MAX_NOTES_LENGTH = 10_000
DUPLICATE_TIME_TOLERANCE_SECONDS = 60
POUNDS_PER_KILOGRAM = Decimal("2.2046226218487757")
WEIGHT_PRECISION = Decimal("0.01")
FINGERPRINT_VERSION = 1


class ImportStatus(StrEnum):
    """Stable per-workout result statuses returned by MCP."""

    IMPORTED = "imported"
    WOULD_IMPORT = "would_import"
    SKIPPED = "skipped"
    CONFLICT = "conflict"
    FAILED = "failed"


class ImportReason(StrEnum):
    """Stable reasons suitable for automated clients."""

    IMPORTED = "imported"
    DRY_RUN = "dry_run"
    DUPLICATE_EXTERNAL_ID = "duplicate_external_id"
    DUPLICATE_FINGERPRINT = "duplicate_fingerprint"
    DUPLICATE_TIME = "duplicate_time"
    OVERLAPPING_WORKOUT = "overlapping_workout"
    MULTIPLE_MATCHES = "multiple_matches"
    INVALID_WORKOUT = "invalid_workout"
    IMPORT_FAILED = "import_failed"


class WeightUnit(StrEnum):
    """Units accepted by the generic import format."""

    POUNDS = "lb"
    KILOGRAMS = "kg"


class SetType(StrEnum):
    """Canonical StrengthOS set types."""

    WARMUP = "warmup"
    WORKING = "working"
    FAILURE = "failure"
    DROP = "drop"


HEVY_SET_TYPES = {
    "normal": SetType.WORKING,
    "warmup": SetType.WARMUP,
    "failure": SetType.FAILURE,
    "dropset": SetType.DROP,
}
SET_TYPE_ALIASES = {**HEVY_SET_TYPES, "working": SetType.WORKING, "drop": SetType.DROP}


class LoggingMode(StrEnum):
    """Canonical StrengthOS exercise logging modes."""

    WEIGHT_REPS = "weight_reps"
    BODYWEIGHT_REPS = "bodyweight_reps"
    WEIGHTED_BODYWEIGHT = "weighted_bodyweight"
    ASSISTED_BODYWEIGHT = "assisted_bodyweight"
    DURATION = "duration"
