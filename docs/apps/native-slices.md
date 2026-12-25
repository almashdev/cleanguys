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
  Tabs go in a `Portal`: each `Tab` has a `key`, a `title`, an `icon` (`src/ui/icons.tsx`), the site `path` it mirrors and,
  for staff, the `fns` that see it. `src/shell.tsx` draws the bar per person and always adds the All tab, which lists every
  page that person may open (`src/menu.ts`); a new page appears there through its link. Detail pages are `screens` entries
  opened with `useGo()`. Screens scroll only through `src/guide-scroll.tsx` (pull to refresh, safe areas, keyboard).
  Every list uses `src/ui/pull-list.tsx`, the kit `PullActionsList` (search, new, filter actions per `/mnt/project-files/pull-down-actions/spec.md`).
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
- Shapes: ask `useShape()` (`src/ui/layout.tsx`) at render, never `Dimensions.get` when a file loads and never "is it an iPad".
  A list whose rows open a page is wrapped in `beside(...)` (`src/ui/split.tsx`): list and page side by side on an open iPhone
  Duo or an iPad, one column elsewhere, and folding keeps the open page with what was typed. Keep all four insets free.
- Walk: `node apps/cleanguys-native/scripts/walk.mjs` (after `npx next build`) opens every screen as every person at two
  phone sizes on the app's web build against a local site, takes a picture of each and fails on a script error, an empty
  screen, a load failure, a target under 44 px or sideways scroll. A new route is added to its lists.
  `--size all` adds the iPhone Duo in each shape and the iPad, `--dark` and `--text 1.3` the other looks; it also finds words on
  top of each other, under an edge the phone keeps, cut, or hard to read. Look at the pictures too: looking is the test.
  The real app on a Simulator, with a video per role: `.github/workflows/simulator-look.yml`, run by hand (its top says how). `src/text.test.ts`
  fails on words outside a `<Text>`.
- Tests: API wrappers (pure, `node --test`), server handlers and contract (vitest), one render-free test per screen type
  where logic exists. Targeted tests only; the full suite runs once on the combined branch.

## Staff sign-in

Staff sign in on the phone with their Almash account and its second step (2FA); a password alone never gives a token.

1. `POST /staff/auth/begin` `{ email, password }`: the server sends them with a fresh nonce to the hub (signed internal
   call). The phone gets a signed, 10 minute `flow` and the words for the second step, or `{ enrol }` (words the phone
   shows as a message) when the account has no authenticator yet.
2. `POST /staff/auth/finish` `{ flow, code, device }`: `code` is the authenticator code or a recovery code (6 to 64
   letters, digits and dashes). The server sends it to the hub and checks the hub's assertion
   exactly as `/sso/callback` does (`verifyAssertion`: signature, audience, age, nonce, aal2, known role, single use),
   maps the role with `ROLE_MAP`, runs `staff_sync`, and answers `{ token, role, name, functions, expires_at }`. The token
   is 32 random bytes; only its SHA-256 is kept (`app.staff_app_session`, migration 0077) with the hub `sid`, `sfa`, `mv`
   and an expiry (setting `staff_app_session_hours`, default 12 like the website). The app keeps it with
   `saveToken('staff', token)` and `saveFunctions(functions)`.
3. Every call: `staffSession(req)` reads the row by the token's hash. Expired, revoked hub session, person revoked since
   the sign-in or not active: the row is deleted at once. Every 5 minutes it asks the hub (`/internal/v1/sso/check`); an
   inactive answer revokes the session. A silent hub gives 30 minutes of grace with money actions refused, then ends.
   A suspended person reaches only `GET /staff/me` and `POST /staff/restore`.
4. `POST /staff/sign-out` deletes the row and revokes its hub session.

For sibling slices (`src/features/mobile/slices/staff.ts`):

- `staffSession(req): Promise<AppStaff | null>`: `{ id, aal, role, sid, name, suspended, grace, token_sha256 }`. `id` and
  `aal` are what `door()` needs.
- `staffDoor(ctx, run, { admin?, suspended? })`: answers 401 when not signed in, 429 past the person's own per-minute
  limit for the route, refuses a suspended person (unless `suspended: true`) and a non-Admin on an `admin: true` route,
  else returns `run(me)`. Inside `run`, read and write only with `door(me, ...)`. While `me.grace` (hub silent), money
  actions and every Admin change (`admin_do`, the Admin portal's actions) are refused.
- Money actions (askRefund, decideRefund, recordPayment, bookQuoteNow, approvePayout, switchPayouts) take two calls
  (`slices/confirm.ts`): the first answers `{ message, confirm: { message, amount, confirm_id } }` and changes nothing; the
  second repeats the fields with `confirm: true`, `confirm_id` and `confirm_amount`. Each confirm id works once. The app's
  `ActForm` and `AdminForm` show the "Check and confirm" sheet.
- Signed-out writes are `attest: true` routes: the route handler checks the phone (`src/server/attest.ts`, on
  `@almash/kit/attest`) over the exact body text and the `x-attest` header before the module runs. A new signed-out
  write gets `attest: true` and its path in the app's `ATTEST_PATHS` (a test compares them), or `noAttest: '<reason>'`
  when it is read-only or consent-only (the cookie choice; chat calls that need the token of a checked `/chat/open`).
- App side: `createStaffApi(api.call)` in `src/api/staff.ts`; `staff`, `useMe`, `useRead`, `ActForm`, `List`, `Page`,
  `Section`, `Pill`, `Tiles`, `FilePhoto` and `useOpen` in `src/screens/staff/parts.tsx`. The staff All tab lists
  every page of the site's staff menu whose path a slice maps in `links` (for example `'/staff/todos': 'StaffTodos'`), so
  a sibling's screens appear there by adding their links.
- Generic routes: `POST /staff/read { name, params }` runs one of the staff pages' door reads (`READS`, each with its
  allowed parameters) and `POST /staff/act { name, params }` one of the pages' server actions (`ACTS`, same door name,
  parameters and words as `src/server/actions/staff.ts` and `subs-staff.ts`). A name not on the list answers 404.

The hub's side (almash hub, `hub/src/app/internal/v1/sso/app/`), both signed with the business key like
`/internal/v1/sso/exchange` (`hubAsk` in `src/server/session.ts`). Answers come in the hub envelope `{ data, next_cursor,
as_of }`, refusals as `{ error: { code, message } }`; `hubAsk` returns the `data`, or the status and the code. The table
says what the phone gets; app code `auth` sends the phone back to step 1, the others keep the code step open.

| Hub call | Hub answer | Phone gets |
|---|---|---|
| `POST /internal/v1/sso/app/start` `{ biz, email, password, nonce }` (nonce 16 to 48 of `A-Za-z0-9_-`) | 200 `{ ticket, second_step }` | `{ flow, second_step }` |
| | 401 `bad_credentials` | 401 `auth`: email and password do not match, or the account is locked |
| | 409 `enrol_on_web` | 200 `{ enrol }`: set up the authenticator on the Almash sign-in page first |
| | 429 `rate_limited` | 429 `rate` |
| | 404, another 401 (key), 5xx, no answer | 503 `refused`: the service did not answer |
| `POST /internal/v1/sso/app/verify` `{ biz, ticket, code }` | 200 `{ assertion }` | `{ token, role, name, functions, expires_at }` after `verifyAssertion` |
| | 401 `bad_code`, `code_reused` | 401 `refused`: try the newest code |
| | 401 `sign_in_ended`, `bad_ticket` | 401 `auth`: start again |
| | 403 `no_access`, other 403 | 403 or 401 `auth`: no access, or start again |
| | 429 `rate_limited` | 429 `rate` |

The hub's `/internal/v1/sso/check` and `/sso/exchange` answers also come in the envelope: `hubData` opens it for the
website's `/sso/callback`, the website session check and the app session check.
