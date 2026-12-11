# 0080: App phone check on the kit (REQ-094)

The native app's phone check moved from our own Apple App Attest and Play Integrity code to `@almash/kit/attest` (kit-v0.26.2). The kit checks the proof over a one-use challenge and the exact form text; the proof travels in the `x-attest` header.

- `app.attest_key` and `app.attest_seen`: the kit's template `sql/attest.sql.tmpl` as written (an iPhone key with its public key and counter; challenge ids already used). Its functions are revoked from the service role again and reached through `public.server` (`attest_key_get`, `attest_key_put`, `attest_key_bump`, `attest_seen`), so the pinned list of callable functions stays the same.
- `app.app_attest_failure`: each failed check by route, platform and the kit's reason, no person or body, kept 30 days. `public.server('app_attest_log')` writes it.
- Setting `app_attest_mode` (section security), default `log`: a failure is recorded and the form goes on. `enforce` refuses it. Any other word counts as `enforce`. `app_attest_policy` now answers `{ required, mode }`; `app_attest_required` (0079) still turns the check off.
- New route `POST /api/m/v1/attest/register` (an iPhone's key, once per install) and `GET /attest/challenge?purpose=register|form`.

DB test: `db/tests/67_app_attest_store.sql`. Genuinely new (no CarmaCars source): the CarmaCars app was a web shell.
