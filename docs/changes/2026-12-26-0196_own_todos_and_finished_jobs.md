# 0196: own To dos, and a finished job leaves nothing open (REQ-112)

- A change a client asked for closes when the crew sets off (another day) or when the job is done (more hours). Before, a late yes could move the day of a finished job.
- Each desk sees and closes its own To dos, the ones given to a person and the ones for everybody. Before, any desk could press Done on "Pay out by e-Transfer", which books the payout as paid.
- Overview, Live and the list count the same To dos: one that is put off is in none of them.
- A scheduled job that keeps failing tells the Admins once a day, not each hour.
- A payout above the Finance limit is a To do for an Admin, and Finance reads that in place of a button that is always refused. A payout with an open problem shows the problem, not the button.
- A To do of a lead somebody took goes to that person. A salesperson who opens a colleague's lead reads that a colleague has it, in place of "page not here".

New functions `app.job_changes_over`, `app.todo_mine`, `app.payout_desk`, `app.todo_lead_owner`. An older image works with it.
