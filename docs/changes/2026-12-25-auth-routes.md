# The sign-in service's public routes are closed (REQ-112)

- `infra/site.caddy`: the api address passed every `/auth/v1` route to the sign-in service, so anyone could sign up or try passwords past the limits of our own API. Now only these answer, and every other route is a 404: `GET health`, `GET verify` (email links), `GET user`, `POST otp`, `POST logout`, and `POST token` for a renewed session or a finished email link, as JSON. Never a password.
- `src/lib/supabase/auth-fetch.ts`: this server used the public name for its own sign-in calls. On the platform's server it now asks `http://cleanguys-auth:9999` on the private network. No new setting: it follows `ALMASH_BIZ`, which the compose file sets, and only when the service is at `https://api.<our domain>`.
- The service counted all of our server's calls as one visitor (30 in 5 minutes for everyone). It no longer does; the limits per visitor are our API's own (`src/features/mobile/contract.ts`).
- Applied by this app's next deploy: the new version starts first, then the site file. `almash rollback` keeps the new site file: website sign-in then still works, but the phone app's password sign-in, sign-up and reset wait for the next deploy.
- Sign-up cannot be turned off in the service itself: the email link makes the account the first time.
- To check on the server: `GOTRUE_CORS_ALLOWED_HEADERS` must hold `apikey` in `cleanguys-auth.env`. Without it a browser refuses to send the email link form.
- Test: `src/lib/auth-routes.test.ts`.
