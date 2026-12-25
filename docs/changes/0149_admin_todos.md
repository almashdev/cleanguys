# 0149: To dos only an Admin can act on show to Admins (REQ-116)

- To dos about bug reports, crashes, self-healing and AI spend were listed to every staff member, with a link most roles cannot open. They now show to Admins, and to the person an Admin gives one to.
- The To do numbers on Overview and Live count the same To dos as the list, on the website and in the phone app.
- The social plan To do stays with Sales.

Migration: db/migrations/0149_admin_todos.sql
Test: db/tests/11_leads_door.sql. Rollback: none needed.
