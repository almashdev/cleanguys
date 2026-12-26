# 0174: a form left unfinished is a lead, the result of a call in one tap and a quote from the lead (almash REQ-112)

- **Unfinished forms.** A person who types an email address or a phone number in one of our forms and leaves is a lead after ten minutes, with one To do for Sales. Kit `sql/leads.sql.tmpl` and `leads` (0.93.1). The contact is kept for 90 days at most, nothing is kept after "Decline" on the cookie notice, and the form sent later becomes the one open lead.
- Nobody and nothing writes to such a lead by itself: no email, no text, no agent. A person reaches out once. The privacy policy says what is kept and for how long.
- Nothing is kept until the new version of the privacy policy is the one on the site (`app.unsent_told`).
- Switch: setting `unfinished_forms_on` (1 on, 0 off).
- **The result of a call, in one tap** on the lead: talked, no answer, left a message, call later, not interested. It writes the note, moves the status and opens a To do when it is time to call again (`app.lead_outcome`).
- **Why now**: the lead page says what makes the lead hot.
- **A quote straight from the lead.** A lead that never sent the quote form gets its request and a draft quote from the lead page (`app.lead_quote`). Nothing goes to the client until the quote is sent.
- Tests: `db/tests/99_zz_unfinished_forms.sql`.
- Rollback: put the previous site version back; the table and the functions may stay.
