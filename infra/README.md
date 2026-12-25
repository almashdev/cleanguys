# CleanGuys on the Almash server

- `Dockerfile`: the image of the app, from the platform's `infra/docker/app.Dockerfile`. Built in CI from `next build` (`output: 'standalone'`); nothing is built on the server.
- `site.caddy`: the Caddy site file (`cleanguys.ca`, `www`, and `api.cleanguys.ca` for Auth, REST and Storage; of Auth only the routes a browser or an email link uses, REQ-112). `/internal` answers 404 from the internet (the shared `almash_common` block); the app refuses it a second time. A catch-all `https://` block serves partner sites (subcontractors' own branded sites) with on-demand certificates (free <name>.cleanguys.ca addresses, and an own domain only while its subscription is paid); the server's global Caddy block must carry `on_demand_tls { ask http://cleanguys-web:3000/internal/tls-allowed }`, and the app allows only the hosts of live partner sites.
- `cleanguys-tick.service` and `.timer`: the minute tick. Install once on the server; the timer calls `POST /api/jobs/tick` inside the container every minute.

Deploy, rollback and migrations run through `almash deploy cleanguys`, `almash rollback cleanguys` and `almash migrate cleanguys` (platform `infra/bin/almash`). Hosting decision and the notes behind it: `docs/hosting/server.md`.
