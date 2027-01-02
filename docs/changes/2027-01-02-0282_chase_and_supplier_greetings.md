# A document to sign is chased, crew companies are greeted, two days between offers (platform REQ-150, 0282)

- **Documents to sign**: whoever has not signed gets a reminder by itself 2, 5 and 10 days after the first email (`sign_chase`, 09:20). Then the desk gets one To do to call. There was no chase of our own, and the crew agreement (0182, 0262) is not such a document, so nobody gets two.
- **Crew companies** (active or paused) get the holiday greeting: the words only, no code, no button. One who unsubscribed, bounced or texted STOP gets nothing.
- **Two days between marketing emails**: birthday codes, season reminders and book again wait. A client who had an offer is not greeted. The prize code reminder waits too, unless the code would end first. Job, invoice and account emails are never held. Messages an Admin approves to new companies keep their own 14 days.
- Kit 0.136.0. No switch is turned on by this release.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_chase_and_supplier_greetings.sql`, `src/emails/templates.test.ts`

Migration: 0282_chase_and_supplier_greetings, 0283_learn_content
Guide: staff, Documents to sign; admin, Holiday greetings

## For Sales, Dispatch and Finance
- A document to sign reminds the signer by itself. After the last reminder your desk gets a To do to call

## For Admin
- Crew companies get the holiday greeting, and nobody gets two offer emails within two days
