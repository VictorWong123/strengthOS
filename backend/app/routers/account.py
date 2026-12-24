"""Authenticated account management endpoints."""

from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth.dependencies import AuthenticatedUser, get_authenticated_user
from app.config import get_settings
from app.services.supabase import SupabaseService

router = APIRouter(prefix="/account", tags=["account"])


@router.delete(
    "",
    responses={
        status.HTTP_403_FORBIDDEN: {
            "description": "Delegated OAuth sessions cannot delete accounts. A first-party session is required."
        }
    },
)
async def delete_account(
    user: Annotated[AuthenticatedUser, Depends(get_authenticated_user)],
) -> dict[str, bool]:
    """Delete the authenticated user's account using a first-party session only.

    Delegated OAuth sessions are rejected so connected clients cannot perform this
    destructive account operation. Owned data is removed through existing cascades.
    """

    if user.client_id is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account deletion requires a first-party session.",
        )

    settings = get_settings()
    if not settings.has_supabase_credentials:
        raise HTTPException(
            status_code=500, detail="Supabase service credentials are not configured."
        )

    async with SupabaseService(settings) as supabase:
        try:
            await supabase.delete_auth_user(user.id)
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == status.HTTP_404_NOT_FOUND:
                return {"deleted": True}
            raise HTTPException(status_code=502, detail="Unable to delete account.") from exc
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail="Unable to delete account.") from exc

    return {"deleted": True}
