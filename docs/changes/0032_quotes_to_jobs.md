# 0032 Quotes to booked jobs

Release: R2. Migration `db/migrations/0032_quotes_to_jobs.sql`, DB test `db/tests/18_quotes_jobs.sql`. From CarmaCars 0129 (one offer per request, expiry, reminders), 0019 (sign and pay on one page), 2810 (totals follow every line change, a hand-set total).

**What.** The portal's own quote table (0008) is extended, not replaced: every live row keeps its data and gets a number and a private link. One quote per website request, built by Sales from lines (services and add-ons), HST from the `tax_rate_bp` setting, a rush surcharge, a seasonal promo code or an unused prize game code, and a hand-set price that replaces the price before tax. A change to a sent quote puts it back to draft until it is sent again. Sending sets the expiry (`quote_valid_days`), the client gets one reminder (`quote_reminder_days`) and, unanswered, the quote expires: the lead goes back to Sales with a To-do and the client is told once. The client accepts on `/q/<link>`: picks a date (from `quote_min_days_ahead`), signs the CleanGuys Service Agreement (version 1 published here), pays the deposit when the total is at or above `deposit_min_total_cents` (`deposit_pct` of it), and the job lands on the Dispatch list as `quote_accepted` with a Dispatch To-do that closes itself when a crew and a date are set. Sales can book a quote at once with a reason (kept with their name). Clients can decline with a reason; Sales get a To-do. Admins make seasonal codes; a code counts as used when its quote is booked.

**Existing triggers.** 0029's quote email now carries the quote link and deposit; a quote made from a website request, and a job booked from a quote, no longer send a second "request received".

**New (not in the inventory).** Promo codes on quotes are CleanGuys' own (the inventory's game codes were for bookings).

**Schema marker** 0032.
