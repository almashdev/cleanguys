# Hosting: the Almash server

Owner rule (2026-11-13, final): no Vercel and no Cloudflare Workers. CleanGuys runs on the Almash server the way the platform's `infra/` describes.

- The site: `next build` with `output: 'standalone'`, one Node container (`infra/Dockerfile`) behind Caddy (`infra/site.caddy`). Cloudflare is DNS, proxy and cache only.
- The database: self-hosted Postgres on the same server, own database `cleanguys`; Auth, REST and Storage from the slim Supabase set at `api.cleanguys.ca` for the existing client and crew portals.
- Files: the server's storage (private bucket `cleanguys-private`, signed links). No public bucket for client photos.
- Scheduled work: a systemd timer calls `POST /api/jobs/tick` every minute (`infra/cleanguys-tick.*`). No cron file of a host, no Worker cron.
- Email, routed by category (kit 0.1.2): client, account and staff mail through Amazon SES; marketing through Resend only, never SES. Setting `email_transactional_fallback` (off) lets Resend carry transactional mail while SES cannot send. Never Cloudflare Email.
- Analytics: the first-party beacon (`/api/t`). No third-party tracker.
- CI and deploy: `.github/workflows/ci.yml` (check, then deploy over SSH with a key limited to `almash deploy cleanguys`). GitHub is the source of truth for code and database.

## What changed from the old host

Removed: the host's analytics and speed packages, its cron file, its lockfile, `ignoreBuildErrors`. The site now builds with type errors as failures.

## Trade-off to know

Every page is rendered per request so each response carries its own script nonce (a strict content security policy). Cloudflare caches the public pages in front; the cache rule for `/services/`, `/locations/` and `/blog/` is a server step. If first-byte time on a cache miss becomes a problem, the next step is a page store on the server (SEO_PAGES.md section 2), not a weaker policy.

## Local

`npm run db:up`, `npm run build`, `bash scripts/serve-local.sh`. `bash scripts/check-all.sh` runs the whole check run.
