# 0111: Free and Pro for partner sites (REQ-115)

- **Two plans.** Free: the site at name.cleanguys.ca, a small "Powered by CleanGuys" line and 5 services. Pro, CA$15 a month: the company's own domain, no such line, every service, and its logo in the emails its clients get. The price, the number of free services, the days of grace and whether Pro is on sale are settings (`wl_domain_price_cents`, `wl_free_services`, `wl_domain_grace_days`, `wl_pro_on`). A price change never moves an open plan.
- **Buying.** My site has a Plan card. Upgrade opens our own pay page. The first payment starts Pro and saves the card for the monthly payment only. While card payments are off the card says so and no payment can start.
- **Renewals.** The kit's plans engine (`@almash/kit/plans`): charged once a month, a refusal gives days of grace and one reminder, then the site goes back to Free with everything kept. A payment without a plan, and a charge without a clear answer, open a Finance To do. Suspending or declining a company stops its charges.
- **What was live stays.** A site or a company from before this change keeps every service and has no "Powered by" line on Free (its agreement says the site shows only its own name). An own domain on the older monthly payment stays on; it is no longer sold.
- **An own domain needs proof.** Each site has its own token. A domain works only after a TXT record at `_cleanguys.<domain>` with that token is seen. A name that only points at the server is not enough. One proven domain belongs to one company. Domains that were proven before stay valid.
- **Staff.** Partner sites shows each site's plan. Admin can give Pro at no charge until a date and take it back; both are in the audit log.
- **Books.** Plan payments post to account 4040, Partner-site plans.
- **Agreement.** Version 3 of the subcontractor agreement describes Free and Pro. New companies sign it; signed ones stay on theirs.

`/internal/tls-allowed` answers 503 when the database does not answer, never 404. The old monthly subscription adapter (`src/integrations/subscriptions`) is removed.

Migration: db/migrations/0111_plans.sql
Test: db/tests/99_plans.sql, db/tests/22_partner_domains.sql, src/server/domain-dns.test.ts, src/features/subs/plan.test.ts, tests/e2e/subcontractors.spec.ts. Rollback: none needed, the older site keeps working on this schema.

## For staff
- Partner sites: see each site's plan; an Admin can include Pro at no charge.

## For subcontractors
- My site: choose Free or Pro. Pro adds your own domain, every service and your logo in client emails.
