# CleanGuys on the Almash server

- `Dockerfile`: the image of the app, from the platform's `infra/docker/app.Dockerfile`. Built in CI from `next build` (`output: 'standalone'`); nothing is built on the server.
- `site.caddy`: the Caddy site file (`cleanguys.ca`, `www`, and `api.cleanguys.ca` for Auth, REST and Storage). `/internal` answers 404 from the internet (the shared `almash_common` block); the app refuses it a second time.
- `cleanguys-tick.service` and `.timer`: the minute tick. Install once on the server; the timer calls `POST /api/jobs/tick` inside the container every minute.

Deploy, rollback and migrations run through `almash deploy cleanguys`, `almash rollback cleanguys` and `almash migrate cleanguys` (platform `infra/bin/almash`). Hosting decision and the notes behind it: `docs/hosting/server.md`.
