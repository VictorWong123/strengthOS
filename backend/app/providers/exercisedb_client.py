"""Shared ExerciseDB HTTP helpers."""

import asyncio
import re
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime

import httpx

from app.config import Settings

EXERCISEDB_ID_PATTERN = re.compile(r"[A-Za-z0-9_-]{1,64}")
MAX_IMAGE_BYTES = 20 * 1024 * 1024


def image_type(content: bytes) -> str | None:
    """Recognize supported raster files without trusting upstream or cached headers."""

    if len(content) < 14 or len(content) > MAX_IMAGE_BYTES:
        return None
    if content.startswith((b"GIF87a", b"GIF89a")) and content.endswith(b";"):
        return "image/gif"
    if content.startswith(b"\x89PNG\r\n\x1a\n") and content.endswith(b"IEND\xae\x42\x60\x82"):
        return "image/png"
    if content.startswith(b"\xff\xd8\xff") and content.endswith(b"\xff\xd9"):
        return "image/jpeg"
    if content.startswith(b"RIFF") and content[8:12] == b"WEBP":
        return "image/webp"
    return None


class ExerciseDBClient:
    """Small RapidAPI ExerciseDB client with shared auth headers and retry behavior."""

    def __init__(self, settings: Settings) -> None:
        """Create a client from backend-only ExerciseDB settings."""

        self.settings = settings
        self.base_url = settings.exercise_api_base_url.rstrip("/")
        if self.base_url != f"https://{settings.exercise_api_host}" or not re.fullmatch(
            r"[a-z0-9-]+\.p\.rapidapi\.com", settings.exercise_api_host
        ):
            raise ValueError("ExerciseDB requires a matching HTTPS RapidAPI host and base URL.")
        self.headers = {
            "x-rapidapi-host": settings.exercise_api_host,
            "x-rapidapi-key": settings.exercise_api_key.get_secret_value(),
            "content-type": "application/json",
        }

    async def get(
        self,
        client: httpx.AsyncClient,
        path: str,
        params: dict[str, int | str] | None = None,
    ) -> httpx.Response:
        """GET one ExerciseDB endpoint with bounded 429 retry handling."""

        retries = 0
        while True:
            response = await client.get(
                f"{self.base_url}{path}",
                headers=self.headers,
                params=params,
            )
            if response.status_code != 429:
                return response
            if retries >= self.settings.exercise_api_max_retries:
                response.raise_for_status()
            retry_after = retry_after_seconds(
                response.headers.get("retry-after"),
                self.settings.exercise_api_max_retry_delay_seconds,
            )
            await asyncio.sleep(retry_after)
            retries += 1

    async def get_image(
        self, client: httpx.AsyncClient, external_id: str, resolution: str
    ) -> tuple[bytes, str]:
        """Fetch one bounded image. Do not retry quota errors or forward keys on redirects."""

        async with client.stream(
            "GET",
            f"{self.base_url}/image",
            params={"exerciseId": external_id, "resolution": resolution},
            headers={**self.headers, "accept-encoding": "identity"},
            follow_redirects=False,
        ) as response:
            response.raise_for_status()
            if (
                response.status_code != 200
                or response.headers.get("content-encoding", "identity") != "identity"
            ):
                raise ValueError("Unexpected ExerciseDB image response.")
            body = bytearray()
            async for chunk in response.aiter_bytes():
                if len(body) + len(chunk) > MAX_IMAGE_BYTES:
                    raise ValueError("ExerciseDB image is too large.")
                body.extend(chunk)
            content = bytes(body)
            kind = image_type(content)
            declared = response.headers.get("content-type", "").split(";")[0].strip().lower()
            if not kind or declared not in ("", "application/octet-stream", kind):
                raise ValueError("Invalid ExerciseDB image.")
            return content, kind


def retry_after_seconds(header_value: str | None, max_delay_seconds: int) -> int:
    """Parse and bound an HTTP Retry-After value."""

    fallback = 2
    if not header_value:
        return fallback
    try:
        delay = int(header_value)
    except ValueError:
        try:
            retry_at = parsedate_to_datetime(header_value)
            if retry_at.tzinfo is None:
                retry_at = retry_at.replace(tzinfo=UTC)
            delay = int((retry_at - datetime.now(UTC)).total_seconds())
        except (TypeError, ValueError):
            delay = fallback
    return max(1, min(delay, max_delay_seconds))
