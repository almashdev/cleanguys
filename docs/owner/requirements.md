# Owner requirements

Every owner instruction is written here (his words, the date, a Done when) before work on it starts.

## Nov 28

### Port the CarmaCars Nov 28 hotfixes
- Status: done
- Proof: see the checklist below, each item with its file and line
- Test: lib/admin-top.test.ts (npm test, 4 pass)
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [x] 14892176: Top bar direct buttons: the most used pages of each portal as their own buttons beside Alerts and Account (one row at 320 and 375 px). Why: everything behind Account was slow to reach; the owner called the bar too empty.
    - Proof: components/admin/sidebar.tsx (AdminTopBar: menu, 4 direct buttons from lib/admin-top.ts:9, visible Log out; sidebar hidden below md); app/admin/layout.tsx
    - Test: lib/admin-top.test.ts (npm test, 4 pass)
  - [x] 40f1160f: Process: fixes to the live site ship as hotfixes on the live branch, deployed as soon as the full checks pass; never a new release name or number (CarmaCars REQ-160). Why: the owner does not want a release per fix.
    - Proof: CLAUDE.md (section: Fixes ship as hotfixes)
    - Test: none, a process rule (recorded as the rule, no code to test)
- Not applicable here: database items (3 plain migrations, no settings cache), sitemap (static), live refresh, email, academy, design kit, usage notices. Item 'top' means the admin sidebar on a phone and visible sign out.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.

### Admin sign-in cannot be forged
- Status: in progress (built and tested on branch admin-auth-fix; waits on the fresh-eyes review, the merge and the owner's one-time Supabase step)
- Proof: Admin layout app/admin/(portal)/layout.tsx:11-12; every Admin route handler lib/admin-guard.ts:14-19 (17 handlers in app/api/admin, each starts with requireAdmin); sign-in server action app/admin/actions.ts:8-21; middleware.ts:43-50; RLS supabase/migrations/004_admin_users.sql:9 (admin_users) and :40 on (Admin policies on all 11 tables); Admin pages read with the signed-in user's client (app/admin/(portal)/**). Removed: lib/admin-auth.ts, app/api/admin/login, app/api/admin/logout. Owner step: README.md:40.
- Test: lib/admin.test.ts (npm test, 12 pass: forged admin_auth cookie, forged Supabase session cookie, non-admin refused, no admin_auth left, every handler checks first); supabase/tests/01_admin_rls.sql (npm run test:db on a fresh database, pass); tsc: no errors in touched files.
- Asked: Nov 28, found in review; owner's standing rule on security
- Owner: "Keep cybersecurity in mind." (standing rule). Review, Nov 28: the Admin check trusted a cookie the browser can set, so anyone could give themselves full Admin.
- Rule: Admin sign-in is Supabase Auth plus a row in admin_users, checked in the Admin layout, in every Admin route handler and server action, and by RLS in the database. No cookie a browser can write grants Admin. The old cookie checks are gone.
- Done when: a forged cookie gets no Admin access and a signed-in user who is not in admin_users is refused (unit tests pass), every Admin route handler checks the session and admin_users, RLS shows Admin rows only to admin_users, every existing Admin page works behind the new check, the change is on the default branch, and the owner has created his Admin user and run the admin_users insert.
