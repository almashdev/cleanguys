# 0038 Partner sites (white label)

Release: R3 part 1 (subcontractors and partner sites). Migration `db/migrations/0038_partner_sites.sql`, DB test `db/tests/21_partner_sites.sql`. Pattern from the Zillions storefront tenants (host to tenant, custom domains, Caddy on-demand TLS). New for CleanGuys: price floors, the platform fee on the payout, leads owned by the company, partner-branded client emails.

**What.**
- An active subcontractor turns on its own site (`app.sub_site`): its name, logo, colour, contact email and phone, on `<name>.<wl_root_domain>` or its own domain. Names using the platform's brand are refused.
- It sells the services on its profile at its own starting prices (`app.sub_price`), never below `app.service.wl_floor_cents`; a service with no floor is not sold and the Admin gets a To-do.
- The host decides the site: the proxy passes a partner host on, `app.wl_site_for_host` finds the live site, `/internal/tls-allowed` lets Caddy issue a certificate only for a live site.
- Requests from the site are the company's own leads (`app.sub_lead`), never CleanGuys Sales leads. The company sends the quote from its portal (`app.wl_quote_send`, floor checked); the client accepts, signs the brand-free partner agreement (`partner_service_agreement`) and pays on the company's site. The booking is the company's job at once (no offer round, no Dispatch To-do, no `CG-` prefix on its numbers).
- Client emails about a partner quote, job or invoice are marked with the site (`notification_outbox.site_id`, set by trigger) and sent from the company's name with its reply address and colour; links open the company's site. Urgent texts to partner clients are kept to "on the way".
- The payout of a partner job is the price before tax less `wl_platform_fee_pct` (or the site's own fee).
- Admin: minimum prices, the fee per site, pausing a site (`/admin/sites`).

**Settings** (section partner_sites): `wl_on` true, `wl_platform_fee_pct` 10, `wl_root_domain` empty, `wl_email_from_address` empty.

**Schema marker** 0038.
