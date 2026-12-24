# 0106 Refer a friend and seasonal reminders (REQ-068)

- Refer a friend, on by default: each client has a link on their account. The friend's first quote opens with 10 percent off; when that job is paid the client gets a one-use code of $25 by email. Percent, amount, days and the yearly limit (10) are settings.
- The codes are `app.promo_code` rows with a client and a `kind`, so one discount per quote still holds. A smaller code no longer takes the place of a larger one on a quote.
- Not counted: the same email, phone or address as the client, or a friend who is a client already. Checked at the request and again at the payment. The visitor is not told why; an Admin sees it on Promo codes.
- A refunded first job stops an unused code.
- Seasonal reminders, off by default: one email per service per year, in the months set for the service (gutters April and October, windows May), only with marketing consent, with one-click unsubscribe. Two months means the first that fits, never both in one year.
- Promo codes shows an Admin who would get one, before anything is sent. The email opens a request with the service and address filled in; the email address and phone are never on that page.

Test: db/tests/36_refer_and_season.sql, tests/e2e/client-more.spec.ts.

Schema marker 0106.

## For clients
- Send a friend from your account: they get a discount on a first job and you get one on your next.

## For staff
- Admin: Promo codes lists the friends clients sent and who would get a seasonal reminder.
- Admin: Settings, Seasonal reminders turns them on and sets the months.
