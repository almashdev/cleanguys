# 0210: today is the day in Toronto (REQ-120)

- The database runs on world time, so from 7 or 8 in the evening its own "today" was tomorrow. 16 functions and one column asked for it.
- A crew visit of today stays on its page all evening, a To do made in the evening is due that day, and a notice that goes once a day goes once.
- The month close list, the payments file and the academy list show Toronto days too.
- A database test and a unit test fail when world time comes back.
- After a rollback the older image still works: no function changed its name or its answer's shape.
