# Web authentication setup

strengthOS uses Supabase Auth for email and password sign-in, password recovery, and Google sign-in. The web app needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the [configuration guide](../DEPLOYMENT.md#configuration). Google credentials stay in Supabase.

## Redirect allowlist

In **Authentication → URL Configuration**, set **Site URL** to the frontend origin for that environment. Add the two exact **Redirect URLs** for that origin. Use the development URLs in your development project and avoid production wildcards.

| Environment | Site URL | Confirmation and Google return | Recovery |
| --- | --- | --- | --- |
| Hosted | `https://strength-os-nu.vercel.app` | `https://strength-os-nu.vercel.app/login` | `https://strength-os-nu.vercel.app/auth/reset` |
| Local | `http://localhost:5173` | `http://localhost:5173/login` | `http://localhost:5173/auth/reset` |

If you use a different domain or port, substitute that exact origin in all three URLs. The app builds callback URLs from the current browser origin. Preserve the SPA rewrite and the `Cache-Control: no-store` and `Referrer-Policy: no-referrer` headers for both return paths in [vercel.json](../frontend/vercel.json).

## Email confirmation

Enable the email provider and configure mail delivery and templates. When confirmation is required, the link verifies the email at Supabase and returns to `/login`. The user signs in with their password. The main Supabase client ignores session credentials embedded in the URL.

## Google provider

1. Create a Web application OAuth client in Google Cloud.
2. Add the Supabase callback shown in **Authentication → Providers → Google** as an authorized redirect URI. It has the form `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Add the frontend origin as an authorized JavaScript origin.
4. Save the Google client ID and secret in the Supabase Google provider settings and enable the provider.

The [Google sign-in flow](../frontend/src/lib/googleAuth.ts) checks the project's public provider settings, uses PKCE, and requests the account picker. Start and complete the flow in the same tab. The app discards unsolicited callbacks. It accepts only [safe internal return paths](../frontend/src/lib/returnTo.ts) and keeps the saved Google return path for up to ten minutes.

## Password recovery

The request shows the same neutral success message whether or not an email is registered. Send recovery links to `/auth/reset`. The [recovery client](../frontend/src/lib/recoveryAuth.ts) uses an isolated, non-persistent session and the app requires a `PASSWORD_RECOVERY` event before accepting a new password.

After a successful update, sign in again at `/login`. Expired, reused, or malformed links require a fresh request. Avoid sharing callback URLs or screenshots containing credentials.

## OAuth for connected apps

For [MCP clients](mcp.md), enable Supabase as the OAuth server and configure the authorization path as `/oauth/consent` under the frontend Site URL. In production this resolves to `https://strength-os-nu.vercel.app/oauth/consent`. The backend advertises `openid`, `email`, and `profile` through its protected resource metadata.

The consent page loads the pending `authorization_id` through Supabase. Signed-out users go through `/login` and return to the pending approval. Granting consent allows authenticated reads. The user controls workout imports separately for each client under **Profile → Connected AI apps**.

## Verification

Run `npm run test:auth-flow` and `npm run test:return-to` from `frontend/`. With a development account, verify confirmation, same-tab Google login if enabled, and a fresh recovery link. Check that credentials disappear from the address bar and that a signed-out consent flow returns to the intended app.
