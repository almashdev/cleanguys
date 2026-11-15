# 0040 Partner sites: free addresses and a paid own-domain add-on

Release: R3 part 1 (queued into the same release). Migration `db/migrations/0040_partner_domains.sql`, DB test `db/tests/22_partner_domains.sql`.

**What.**
- Every partner site is free at `<name>.<wl_root_domain>` (default `cleanguys.ca`). There is no neutral partner domain and no separate sender address setting (`wl_email_from_address` is removed): each site sends from `no-reply@<name>.<root>` in the company's name, covered by the platform's email domain identity.
- A domain of the company's own is a monthly add-on. The company writes the domain (`app.wl_domain_set`), proves it with a DNS record that leads to its free address (checked by the server, `app.wl_domain_verified`), then subscribes through Stripe Checkout (`src/integrations/subscriptions`, the same Stripe account and key as the kit payments).
- `app.wl_domain_live` says when the own domain serves: proven and active, or cancelled until the paid month ends, or payment failed inside the grace. `app.wl_site_for_host`, `wl_origin`, `wl_hosts` and so `/internal/tls-allowed` (Caddy on-demand TLS) follow it. Free addresses always work.
- The subscription state is `app.sub_site.domain_*`, moved by `app.wl_domain_event` from the provider's `customer.subscription.created, updated, deleted` events (our own, by metadata `purpose = partner_domain`) and by the tick job `app.job_wl_domains` (grace over, or cancelled month over: back to the free address; a reminder two days before the grace ends; the provider subscription of a failed payment is cancelled).
- Notices to the company (email and portal bell): `subcontractor_domain_on`, `_payment_failed`, `_ending`, `_ended`. The Admin sees an activity row when a domain ends and the status on `/admin/sites`.
- Subcontractor agreement version 2 adds a clause on the partner site and the own domain.

**Settings** (section partner_sites): `wl_root_domain` now `cleanguys.ca`, `wl_domain_price_cents` 1500, `wl_domain_grace_days` 7.

**Schema marker** 0040.
