# 0262 Companies sign the new version of their agreement (supplier program)

- An Admin asks the companies that signed an older version to sign the newest one, with what changed in plain words and a date. Each gets an email and an alert, and sees it on Home and Account.
- Reminders go out 7 and 2 days before the date. After it, Dispatch get a To-do to call.
- A setting decides if a company that did not sign gets no new offers. Off at first. Jobs it took stay its own, and the signed agreement stays in place until the new one is signed.
- No legal term was added. The notice and exit rules stand in the agreement text as they did.

Settings: all off at first: `sub_resign_on`, `sub_resign_pause`; `sub_resign_reminders` is 7 and 2 days.
Email: `subcontractor_sign_again`.
Migration: 0262_agreement_again
Guide: admin, The text of agreements; crew, Account
Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzb_agreement_again.sql
