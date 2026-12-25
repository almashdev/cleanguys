# 0135: every service on every page (REQ-012)

- **Fault.** Leaf cleanup and spring cleanup were marked as having no page, so place pages never linked to them. A place page showed at most four other services.
- **Fix.** Both are marked as having a page. Place, grid and comparison pages list every service.
- **Pages.** Each service page says what moves its price (and a starting price once an Admin sets one and shows prices). Pressure washing compares it with a soft wash; junk removal compares it with a bin rental. The FAQ answers how often, the signs, rain and cost. The commercial page lists and links all nine services.
- **Contact address.** The public address is the desk address hello@cleanguys.ca, unless an Admin chose another. The Interac e-Transfer address does not change.

Migration: db/migrations/0135_every_service_linked.sql
Test: db/tests/99_every_service_linked.sql, src/lib/seo/cost.test.ts. Rollback: none needed.
