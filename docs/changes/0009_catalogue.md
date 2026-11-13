# 0009 Services and service areas

Release: R1.

**What.** `app.service` (9 services: the 7 on the site plus leaf cleanup and spring cleanup) and `app.service_area` (25 GTA municipalities and 3 Toronto districts) as editable tables; `app.area_of` matches a typed city, a known place name or a Toronto postal code.

**Source.** Engine from CarmaCars `0014_reference_data`. Open question 2, default.

**Tests.** `db/tests/10_quote_requests.sql`, `14_seo.sql`.

**Guide.** `docs/guides/staff-portal.md`.
