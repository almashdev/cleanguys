# 0100: Missing photos and the crew's day (REQ-068, D10)

- A done job without a before or an after photo opens one To-do for Dispatch, `photo_missing_hours` after it was done, and reminds the crew once by email and portal notice (`subcontractor_photos_missing`). The To-do closes itself when both photos are there.
- The crew can add the missing photo after the job is done (`app.sub_photo_add`), within `photo_missing_days`. Before, a done job took no photo at all.
- Today's jobs in the crew portal carry the address and the contact, by the rule of the job page (only while the job is open and theirs).

Test: `db/tests/36_photos_crew_day.sql`. Rollback: the previous image works on this schema.
