# Calendar invites in the emails about a job (0256)

- The emails that book, move or cancel a job carry a calendar invite for the client and the crew company. It is one event for the life of the job: the same UID, a SEQUENCE that rises when the day, the window, the crew, the address or a cancellation changes, METHOD REQUEST or CANCEL. A cancellation goes only to an address that has the event. No email was added for them, but each real change sends the one there is: a job that moves to another day and back tells the client and the crew both times, and the client also hears when only the end of the window or the address changed. A save with no change sends nothing.
- Dispatch can get the same invites in emails of their own (new code staff_job_calendar).
- No arrival window yet: the event is the whole day, and it leaves the day open in the calendar.
- The download on the job page is the same event as in the email.
- On a partner site the invite carries the partner's name and address only.
- Settings, Scheduling: Calendar invites in job emails (on), Calendar invites for Dispatch (off).

Migration: 0256_calendar_invites
Guide: staff (The schedule), customer (Your account), admin (Settings)
