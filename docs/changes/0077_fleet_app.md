# 0077: Fleet portal in the native app (REQ-094)

Adds `app.fleet_app_begin` (a company asks for a sign-in code by email), `app.fleet_app` (the /fleet pages' reads and writes: home, jobs, job, earnings, account, status, message, photo, account_save) and the server names `fleet_app_begin` and `fleet_app`.

- The app signs in with a one-use code (16 characters, valid 15 minutes). The code's SHA-256 goes in `app.sub_login`; `sub_login_finish` swaps it for a session in `app.sub_session` (30 days), the same table the crew portal uses, so suspending a company ends it. Only hashes are stored.
- Every call passes the session hash; `app.sub_of` finds the company and every job id is checked against it.
- The status flow mirrors the website: assigned, en route, started (needs a before photo), completed (needs an after photo). The database now enforces what the website only enforced in its buttons.
- Photos are stored by the server first; the database accepts only a server-made key for the right kind.
- Rate limits: 10 codes an hour per caller, 5 an hour per address.
- Test: `db/tests/99_fleet_app.sql`.
