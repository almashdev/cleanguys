# 0023 Places wiring

Release: R1.

**What.** The 25 municipalities CleanGuys serves point at their row in the shared place set (`service_area.place_slug`); the three Toronto districts stay our own rows. Place facts (population, coordinates) are read from the shared set, and the quality gate now also needs the population, so every place page stays noindex until those facts are loaded from a named source. The migration stops if a served municipality is missing from the set. The server reads places only through `app.seo_page`.

**Source.** New (kit 0.1.3 wiring). Functions changed with `pg_temp.patch_fn`.

**Tests.** `db/tests/14_seo.sql` (gate needs population, distance and crew date).

**Guide.** `docs/guides/admin.md`.
