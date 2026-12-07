# Native app slices (REQ-094)

The CleanGuys app is fully native and mirrors the website page by page: every word, image, button, animation and
workflow, laid out for a phone. No WebView, no `expo-web-browser`, no website link standing in for a screen. The
app and the site change together (the server data for a page is shared; the site page and the app screen read it).

One slice per part of the site. A slice owns its own files and never edits another slice's files, `App.tsx` or the
route handler.

| Slice | Site routes | App files | Server file |
|---|---|---|---|
| public | everything not listed below, incl. `/`, `/quote` landing, `/wl/**`, `/in/**`, `/get`, `/versus`, `/become-a-subcontractor`, `/unsubscribe`, `/link-expired` | `src/slices/public.tsx`, `src/screens/public/**`, `src/api/public.ts` | `src/features/mobile/slices/public.ts`, `src/features/site-pages/**` |
| client | `/account/**`, `/quote`, `/q/*`, `/my-request/*`, `/pay/*`, `/invoice/*`, `/sign/*`, `/review/*`, `/tip/*` | `src/slices/client.tsx`, `src/screens/client/**`, `src/api/client.ts` | `.../slices/client.ts` |
| crew | `/subcontractor/**` | `src/slices/crew.tsx`, `src/screens/crew/**`, `src/api/crew.ts` | `.../slices/crew.ts` |
| fleet + investor | `/fleet/**`, `/investor/**` | `src/slices/fleet.tsx`, `investor.tsx`, `src/screens/fleet/**`, `src/screens/investor/**`, `src/api/fleet.ts`, `investor.ts` | `.../slices/fleet.ts`, `investor.ts` |
| staff | `/sign-in`, `/staff-restore`, `/staff` home, jobs, quotes, leads, disputes, subcontractors, check-ins, schedule, payments, payouts, accounting, kpis, tips, reviews, approvals, promos, listings, incidents (each with its `[id]` page) | `src/slices/staff.tsx`, `src/screens/staff/**`, `src/api/staff.ts` | `.../slices/staff.ts` |
| staff ops | `/staff/unanswered`, `bug-reports`, `no-access`, `company-documents`, `seo`, `messages`, `work-chats`, `chat`, `todos`, `data-checks`, `search`, `games`, `guide`, `live`, `alerts`, `academy` (+ `[slug]`), `visitors` | `src/slices/staffOps.tsx`, `src/screens/staff-ops/**`, `src/api/staff-ops.ts` | `.../slices/staff-ops.ts` |
| admin | `/admin/**` | `src/slices/admin.tsx`, `src/screens/admin/**`, `src/api/admin.ts` | `.../slices/admin.ts` |

## How a slice plugs in

- App: export `slice` from your `src/slices/<name>.tsx` (`portals`, `auth`, `screens`, `links`; see `src/slice.ts`).
  Tabs go in a `Portal` (kit `PortalShell`). Detail pages are `screens` entries opened with `useGo()`.
  Every list uses the kit `PullActionsList` (search, new, filter actions per `/mnt/project-files/pull-down-actions/spec.md`).
  Use kit components only (`@almash/kit/native-app/ui`, `theme`, `PullActions`); brand tokens are in `src/brand.ts`.
- API: add typed wrappers in `src/api/<slice>.ts` on top of `api.call(who, method, path, body)` from `src/api.ts`.
- Server: add routes to `src/features/mobile/slices/<name>.ts` (`routes` plus `handle(ctx)`; helpers in
  `src/features/mobile/respond.ts`). Use `auth: 'module'` for staff, partner and investor routes and check the caller
  inside `handle`. Reuse the same data functions the site pages call (`server`, `door`, `investorEntry`): never copy a query.
  Rate limits, tokens and the database rules are the site's. A new write, money or security change gets a fresh-eyes review.
- Shared page words: when a site page has its copy inline, move the copy to a shared module that both the site page and the
  app screen read (see `src/features/site-pages/`), so the words change in one place.
- Parity: write `apps/cleanguys-native/parity/<slice>.json` (`{ "/route": "ScreenFile" }` or `"none: <reason>"` for a
  redirect only), then `npm run native:parity`. It merges the fragments into `parity.json` and runs the kit check.
- Sign-in: staff, partner and investor sign-ins are `auth` entries (`AuthMethod`) of their slice; the token is saved with
  `saveToken(role, token)` in `src/session.ts`; staff also `saveFunctions([...])` (admin, sales, dispatch, finance).
- Tests: API wrappers (pure, `node --test`), server handlers and contract (vitest), one render-free test per screen type
  where logic exists. Targeted tests only; the full suite runs once on the combined branch.
