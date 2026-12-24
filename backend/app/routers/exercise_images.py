"""Authenticated ExerciseDB image proxy with a local cache and a daily provider budget."""

import asyncio
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from app.auth.dependencies import AuthenticatedUser, get_authenticated_user
from app.config import get_settings
from app.providers.exercisedb_client import (
    EXERCISEDB_ID_PATTERN,
    MAX_IMAGE_BYTES,
    ExerciseDBClient,
    image_type,
)

router = APIRouter(prefix="/exercise-images", tags=["exercise-images"])

ALLOWED_RESOLUTIONS = {"180", "360", "720", "1080"}
IMAGE_CACHE_DIR = Path(".cache/exercise-images")
CACHE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60
PROVIDER_DAILY_MISS_LIMIT = 500
# A bounded lock pool coalesces matching thumbnail and detail requests in this worker.
_IMAGE_LOCKS = tuple(asyncio.Lock() for _ in range(32))


async def require_app_session(
    user: Annotated[AuthenticatedUser, Depends(get_authenticated_user)],
) -> None:
    """Allow only signed-in app sessions to use the provider quota."""

    if user.client_id is not None:
        raise HTTPException(status_code=403, detail="Exercise images require an app session.")


@router.get("/{external_id}", dependencies=[Depends(require_app_session)])
async def get_exercise_image(
    external_id: str,
    resolution: str = Query(default="180"),
) -> Response:
    """Serve only validated raster images, never the provider response headers or error body."""

    if not EXERCISEDB_ID_PATTERN.fullmatch(external_id):
        raise HTTPException(status_code=400, detail="Invalid exercise id.")
    if resolution not in ALLOWED_RESOLUTIONS:
        raise HTTPException(status_code=400, detail="Invalid image resolution.")

    lock = _IMAGE_LOCKS[hash((external_id, resolution)) % len(_IMAGE_LOCKS)]
    async with lock:
        cached = read_cached_image(external_id, resolution)
        if not cached:
            cached = await _fetch_image(external_id, resolution)
            try:
                write_cached_image(external_id, resolution, *cached)
            except OSError:
                # A failed cache write should not hide an already validated image.
                pass
    content, content_type = cached
    return Response(
        content=content,
        media_type=content_type,
        headers={
            "Cache-Control": f"private, max-age={CACHE_MAX_AGE_SECONDS}",
            "Vary": "Authorization",
            "X-Content-Type-Options": "nosniff",
        },
    )


async def _fetch_image(external_id: str, resolution: str) -> tuple[bytes, str]:
    """Charge a cache miss once and translate upstream failures into safe HTTP errors."""

    settings = get_settings()
    if not settings.has_exercise_credentials:
        raise HTTPException(status_code=503, detail="Exercise image provider is not configured.")
    try:
        provider = ExerciseDBClient(settings)
    except ValueError:
        raise HTTPException(
            status_code=503, detail="Exercise image provider is not configured."
        ) from None
    try:
        if not reserve_provider_miss():
            raise HTTPException(status_code=429, detail="Daily exercise image limit reached.")
    except OSError:
        raise HTTPException(status_code=503, detail="Exercise image budget unavailable.") from None

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            return await provider.get_image(client, external_id, resolution)
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(status_code=404, detail="Exercise image not found.") from None
        if exc.response.status_code == 429:
            raise HTTPException(
                status_code=429, detail="Exercise image provider rate limit reached."
            ) from None
        raise HTTPException(
            status_code=502, detail="Exercise image provider returned an error."
        ) from None
    except (httpx.HTTPError, ValueError):
        raise HTTPException(status_code=502, detail="Exercise image unavailable.") from None


def _cache_path(external_id: str, resolution: str) -> Path:
    """Reuse existing image cache files without trusting caller-supplied file names."""

    digest = hashlib.sha256(f"{external_id}:{resolution}".encode()).hexdigest()
    return IMAGE_CACHE_DIR / f"{digest}.bin"


def read_cached_image(external_id: str, resolution: str) -> tuple[bytes, str] | None:
    """Discard old HTML, JSON, oversized or unreadable cache entries on the next fetch."""

    try:
        with _cache_path(external_id, resolution).open("rb") as file:
            content = file.read(MAX_IMAGE_BYTES + 1)
    except OSError:
        return None
    kind = image_type(content)
    return (content, kind) if kind else None


def write_cached_image(
    external_id: str, resolution: str, content: bytes, content_type: str
) -> None:
    """Cache validated exercise images only, without copying provider-controlled headers."""

    if image_type(content) != content_type:
        return
    IMAGE_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    _cache_path(external_id, resolution).write_bytes(content)


def reserve_provider_miss() -> bool:
    """Reserve one daily provider request for an uncached image fetch."""

    today = datetime.now(UTC).date().isoformat()
    state_path = IMAGE_CACHE_DIR / "daily-provider-misses.json"
    count = 0
    if state_path.exists():
        try:
            state = json.loads(state_path.read_text(encoding="utf-8"))
            if state.get("date") == today:
                count = int(state.get("count", 0))
        except (OSError, TypeError, ValueError, json.JSONDecodeError):
            count = 0
    if count >= PROVIDER_DAILY_MISS_LIMIT:
        return False

    IMAGE_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    state_path.write_text(json.dumps({"date": today, "count": count + 1}), encoding="utf-8")
    return True
