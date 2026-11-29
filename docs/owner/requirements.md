# Owner requirements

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

### One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.
