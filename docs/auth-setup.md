# Authentication setup

strengthOS supports email/password sign-in, password recovery, and optional Google sign-in. The application code does not enable providers or change a Supabase project automatically.

## Supabase URL configuration

Set the production Site URL to:

```text
https://strength-os-nu.vercel.app
```

Add these exact production redirect URLs to the Supabase Auth redirect allowlist:

```text
https://strength-os-nu.vercel.app/login
https://strength-os-nu.vercel.app/auth/reset
io.github.victorwong123.strengthos://auth/callback
```

Add exact localhost equivalents only for local development. Avoid broad production wildcards. Password reset mail always returns to the HTTPS reset page, including when requested from the iPhone app, so the link works in the browser where the email is opened.

## Google provider

1. Create a Google OAuth web client for the Supabase project.
2. In Google Cloud, add Supabase's callback as the authorized redirect URI:

   ```text
   https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
   ```

3. Enable Google in Supabase Auth Providers and enter the Google client ID and secret there. Never add the client secret to this repository or to a `VITE_` variable.
4. Verify both `https://strength-os-nu.vercel.app/login` and the native callback above are allowed in Supabase.

The web and iPhone flows use PKCE and request Google's account chooser on every attempt. iPhone authentication uses `ASWebAuthenticationSession`; it does not embed Google's login page in the app. If Google remains disabled, strengthOS shows a local unavailable message and does not open Supabase's raw provider error response.

## Password recovery

Supabase's recovery email must preserve its default recovery type and redirect to the allowlisted `/auth/reset` URL. The reset form is enabled only after the dedicated recovery client receives a `PASSWORD_RECOVERY` event. A normal signed-in session or a manually entered reset URL cannot change a password through that form.

Test an expired link, a reused link, a link opened in a different browser, and rate limiting before release. The request screen intentionally uses a neutral success response so it does not disclose whether an email is registered.

## iOS release note

Google sign-in is optional at runtime, but shipping it in the iOS app can trigger App Store Review Guideline 4.8. Before submission, provide an equivalent login option that meets Apple's privacy requirements (Sign in with Apple is one option) unless Apple confirms the app qualifies for an exception. Recheck the final archive and App Store privacy answers after enabling any provider.
