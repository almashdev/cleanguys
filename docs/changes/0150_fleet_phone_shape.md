# 0150: a crew company's phone is stored in one shape (REQ-120)

- A number saved on the crew's account page was kept as typed, so texts and the caller lookup could miss it. It is now stored like every other phone number.
- Staff pages, crew pages and the phone app show numbers as (416) 555-0144. A number from another country is shown as it is.

Migration: db/migrations/0150_fleet_phone_shape.sql
Test: db/tests/99_fleet_app.sql. Rollback: none needed.
