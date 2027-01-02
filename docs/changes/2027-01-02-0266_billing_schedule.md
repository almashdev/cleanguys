# 0266: one billing schedule for a client who repeats (almash REQ-150)

- **The schedule.** `app.billing_schedule`, one for each set of repeat visits: an invoice after each visit, or one on a day of the month (1 to 28) with every finished visit in it. It starts on the day it is saved; older visits are not billed again. Pause and end stop new invoices. A visit with an open problem waits for the next one.
- **Once each.** A visit is on one invoice only. A month invoice carries its own lines, and a job on it says which one.
- **Saved card.** Charged on the due day only when both switches are on, the schedule offers it and the client ticked the box. The words the client agreed to are kept with the time. One claim per invoice and try, and one charge key, so two runs never charge twice. No clear answer is asked again with the same key. Every retry needs the client's yes, both switches and a running schedule; when one is gone the charge stops and Finance looks at the card company. A declined card is tried again after `card_auto_retry_days`; then Finance gets a To do and the client the pay link.
- **A month invoice that is cancelled.** Its visits wait to be billed again and their jobs are completed, also when a job was paid meanwhile through an invoice of its own.
- **Cards kept only with a yes.** The pay page asked the processor to keep the card on every payment. Now it does so only when the box is ticked.
- **Switches.** `billing_on` off, `card_auto_on` off.
- **Left as it was.** A refund of a month invoice does not open its visits again.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_billing_schedule.sql`.
