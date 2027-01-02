# 0263 An Admin writes to crew companies we do not work with yet (supplier program)

- On Supplier prices an Admin writes to a company on the list. Each message needs the press of a person who read that exact text. An agent cannot send one.
- For each address the reason we may write is kept first (Canada's anti-spam law): who, when, where it was found. A reason from an inquiry counts for 6 months, from work together for 2 years.
- At most 10 messages a day, 14 days between two messages, three messages for one company, and none after an answer.
- A reply, an application and a stop are followed by themselves. Who writes "stop", presses the link or bounces is not written to again.
- Off at first. It also needs the mailing address in Settings. Nobody is contacted by the migration.

Settings: `outreach_on` off, `outreach_daily_cap` 10, `outreach_gap_days` 14, `outreach_subject`, `outreach_text`.
Email: `subcontractor_invite`, marketing, with the stop link.
Migration: 0263_supplier_outreach
Guide: staff, The first choice, and comparing prices
Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzc_supplier_outreach.sql
