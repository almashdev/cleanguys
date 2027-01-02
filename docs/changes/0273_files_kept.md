# 0273 files kept

**What.** Each kind of private file has a keep time, an Admin setting in months: job photos 24, photos of problems and claims 36, quote photos 12, old insurance and WSIB proof 36, supplier prices 24. 0 keeps them for ever; else 6 to 120.

**Nothing is deleted by this release.** `files_delete_on` is off. An Admin turns it on from **Files kept**, for the number of files shown there. A list that changed since refuses the switch, and a new keep time turns it off again.

**Kept past the time.** A legal hold (`app.file_hold`), a job that is not finished (or a visit that makes it right), an open dispute, claim, problem or refund, money still to be paid, a crew payout not decided. Crew proof stays while a job of that company has a hold, a claim or a dispute.

**Never in the list.** Signed agreements, invoices, receipts, company documents, the books.

**How.** The tick (`files_kept`, every hour) asks for at most 50 keys, deletes the file, then writes the key in `app.file_gone`. The record of the photo stays, and pages show "Deleted after its keep time".

**Ranges for the number settings.** `app.setting_range` lists the lowest and the highest value of every number setting since 0240 (hours, minutes, days, counts, cents, months). The Settings page refuses anything else in plain words. A new number setting goes in that list; a test fails until it does.

**Roles.** Admin reads the page, sets the times, turns it on and ends a hold. Dispatch and Finance put a hold on. **Tests.** `99_ops_files_kept.sql`, `files-kept.test.ts`. **Schema marker** 0273.
