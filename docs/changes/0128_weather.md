# 0128: Weather for outdoor jobs (REQ-068)

- Twice a day (06:10 and 15:10) the minute tick reads the forecast around the jobs of the next seven days in one request and keeps it by city (`app.weather_day`). No answer means no flags; nothing else depends on it.
- Limits are settings per service: rain chance for driveway sealing and pressure washing, coldest night for sealing, wind for windows and gutters. An empty value is no limit.
- A flagged job shows it on the schedule, on the job and to the crew. The day before, Dispatch gets a To-do that names the next fine day when the crew is free; it closes itself when the forecast improves or the job moves.
- **Offer another day** on the job fills that day into the schedule form. Nothing is saved or sent until Dispatch press the button.

Source: Environment and Climate Change Canada, City Page Weather on MSC GeoMet (no key; the licence allows commercial use with the attribution shown beside each flag). Open-Meteo's free service is for non-commercial use only, so it is not used. `WEATHER_PROVIDER=off` stops the reads.

Test: `db/tests/37_weather.sql`, `src/integrations/weather/forecast.test.ts`. Rollback: the previous image works on this schema.
