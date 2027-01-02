# 0246: phone numbers are covered for staff who do not need them (contact-masking-by-role)

- **Three settings** (Settings, Staff), one for each of Sales, Dispatch and Finance: `full` shows numbers, `press` covers them and shows one at a press, `hidden` always covers them. From the start: Sales and Dispatch full, as today, and Finance press. An Admin always sees numbers.
- **One place decides:** `app.door`, which every staff page, list, search and export and the app's api go through, covers the answer before it leaves the database. Numbers written in words (a note, an email, a text, a chat) are covered too. The live chat's own calls do the same. Our own number, references, dates and prices stay. Suppliers' numbers stay: they are companies we buy from.
- **Show number** is a press that the audit log keeps, with whose number it was and never the number (`phone_number.shown`). Each kind of record shows to the roles whose pages have it.
- **Call** works for all: our server hands the number to the shared line and the browser gets only the page of the call (`call.started`). Texts and emails go through the inbox, which never needed the number.
- **Search.** With covered numbers a search by digits finds a whole number only, so nobody finds one out digit by digit. The inbox list searches the words as the person sees them.
- **A covered number cannot be saved** over the real one: the form is refused in plain words.
- The inbox took the number away from Finance by a rule of its own (0234). That is this rule now: Finance sees it covered.
- A dispute pack that Finance opens has the number covered. An Admin's has it in full.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_contact_masking.sql`. `db/tests/23_r2_rest.sql` searches by four digits as Dispatch now, no longer as Finance.
