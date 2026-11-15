# CleanGuys open questions

Only decisions that block building. Each has a recommended default; the build proceeds on the default and lists it in the release notes, and every default is a setting or a one-line change later.

1. **Which domain is the CleanGuys site on, and is it on Cloudflare yet?**
   Default: Keep the domain the current site uses; move its DNS to Cloudflare at cutover A (one nameserver change by the owner).

2. **Which services and which GTA cities to launch with?**
   Default: Services from the current site, plus the seasonal ones the kit names (snow, leaf cleanup, spring cleanup); cities: Toronto and the cities of Peel, York, Durham and Halton. Both are settings tables, so changes need no release.

3. **Prices: published "from" prices or quote only?**
   Default: Quote only, with a "from" price per service shown only when the setting is filled.

4. **Crews: employees, subcontractor companies, or both?**
   Answered by the owner (2026-11-15): CleanGuys does no work in house; every job is done by a subcontractor company. Companies use the subcontractor portal (`/subcontractor`) and may run their own branded partner site (R3 part 1).

5. **Deposit to book?**
   Default: No deposit for residential jobs below a threshold setting; 25 percent deposit above it; saved card for recurring clients. All three are settings.
