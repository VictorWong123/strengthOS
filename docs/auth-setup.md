# Web authentication setup

strengthOS supports email and password authentication, password recovery, and Google sign-in through Supabase Auth. The frontend uses the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. No Google secret belongs in the frontend.

## Redirect allowlist

Add the exact deployed URLs to **Authentication > URL Configuration > Redirect URLs** in Supabase:

```text
https://strength-os-nu.vercel.app/login
https://strength-os-nu.vercel.app/auth/reset
```

Add the corresponding exact localhost URLs only for local development. Do not use an unrestricted production wildcard.

Confirmation links return to `/login`. They verify the email at Supabase, then ask the user to sign in with their password. The app does not accept session credentials from the confirmation URL. Password recovery links return to `/auth/reset` and are processed only by the isolated recovery client on that route.

## Google provider

1. Create a Web application OAuth client in Google Cloud.
2. Add the Supabase callback URL shown under **Authentication > Providers > Google** as an authorized redirect URI. It has the form `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Add the deployed strengthOS origin as an authorized JavaScript origin.
4. Configure the Google client ID and secret in the Supabase Google provider settings, then enable the provider.

The application checks the public Supabase provider settings before starting Google sign-in, uses web PKCE, and asks Google to show the account picker. Google returns to the exact `/login` allowlisted URL. A callback is accepted only when the same browser tab initiated the flow. Stale or unsolicited callback credentials are discarded.

## Password recovery

Configure Supabase email delivery and templates before enabling recovery in production. Recovery requests always show a neutral success response so the UI does not disclose whether an email is registered. Expired, reused, malformed, or wrong-route recovery credentials are removed from the browser URL and cannot update an unrelated signed-in account.

Both `/login` and `/auth/reset` should remain uncached and use `Referrer-Policy: no-referrer`. These headers are configured in `frontend/vercel.json`.
