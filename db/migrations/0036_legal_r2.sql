-- R2 terms and privacy, version 2 of each (version 1 was never approved): quotes, the signed service agreement,
-- deposits, invoices, changes and cancellations, refunds, card payments and urgent texts. They wait for an Admin's
-- approval in Settings like version 1 (OWNER_STEPS 9); until then the newest draft is what the pages show.
insert into app.legal_text (slug, version, title, body_md)
select 'terms', 2, title, body_md || $t$

## Quotes and booking

A written quote lists the work, the price before tax, HST and the total, and the date it is open until. To book it you pick a date, accept these terms and sign the CleanGuys Service Agreement online. On larger jobs a deposit is paid when you book. The agreement you sign is the one shown on screen; a copy is kept in your account.

## Payments

Card payments are taken by our payment provider; CleanGuys never sees or stores your card number. A deposit counts toward the total. The balance is invoiced when the job is done and is due within the days shown on the invoice. Extra work or added hours are added only after you agree to them. We also accept e-transfer and cheque on request.

## Changes and cancellation

You can ask to move the date at the same price from your account. Cancel more than 48 hours before the visit and the deposit comes back in full. Between 48 and 24 hours before, we keep 25 percent of the total; under 24 hours, 50 percent. A cancellation fee is only ever taken from a deposit you paid and is never more than it. If we cancel, everything you paid comes back.

## Refunds

Refunds go back to the card that paid, usually within 5 to 10 business days of the email that tells you it is sent. Something missed on the job? Tell us within 7 days and we come back to make it right at no charge.
$t$
from app.legal_text where slug = 'terms' and version = 1;

insert into app.legal_text (slug, version, title, body_md)
select 'privacy', 2, title, replace(body_md, $o$## Why we use it$o$, $n$- **Payments and signatures.** When you pay, our payment provider handles the card; we keep only the card brand, the last four digits and the amount. When you sign a service agreement we keep the name you typed, the time, and the device and network address it came from, as evidence of the signature.

## Why we use it$n$) || $t$

## Texts

We text you only when it is urgent: a card that did not go through, your crew on the way, your job done, a job we had to cancel, or a second reminder about an invoice. Every other message comes by email.

## Deleting your account

You can delete your account from Settings in your account once no job is booked and no invoice is open. Your name, phone and address are removed at once; records of paid work are kept for tax law, with your email only.
$t$
from app.legal_text where slug = 'privacy' and version = 1;

update app.schema_marker set version = 36, applied_at = now();
