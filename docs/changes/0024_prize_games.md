# 0024 Prize games

Release: R1 (pulled forward from R2 by the owner rule: lead-capture prize games for every business).

**What.** The eleven CarmaCars games (wheel, scratch card, blackjack, cups, Plinko, card pack, coin, dice, slots, prize drop, mystery boxes) on the public site. The database draws the prize by weight from `app.game_prize` (5% off, 10% off, $25 off, 15% off, $50 off rare, another go), the game only shows it. To get the code a visitor gives a first name and an email (mobile optional): `app.game_claim` makes a `CG` code good for 30 days, a lead from the `game` form, a Sales To-do "Call the prize winner", the code email and a reminder three days before it ends (marketing, Resend only, one-click unsubscribe). Rules kept from CarmaCars: one play per browser held 14 days, a revealed prize comes back as "saved", another go starts a second game that is always a discount, play again on a saved prize keeps the better prize (once a day), no game for the rest of a visit after a claim and none for a day after, one code per email in that time, never on the quote form, portals, sign-in, my-request, legal or careers pages, never to a signed-in client or staff member, never over the cookie notice. Plays never claimed are deleted after 90 days (tick `game_purge`). Staff: `/staff/games` lists codes (Admin, Sales) with Mark used; Admin edits each prize's label, weight and on or off there, and timing in Settings > games.

**Source.** CarmaCars 0069, 0081, 0100, 0170, 0171, 0172, 0176, 0353 and `web/src/features/games` (rules, gate, popup, the eleven games, styles) ported; the SQL was rewritten on CleanGuys' leads, To-dos and outbox (no promo code engine yet: R2 applies codes on quotes). Booking nouns became quote nouns, the prize is off the first clean, the colours are CleanGuys teal.

**Tests.** `db/tests/15_games.sql` (43 assertions), `src/features/games/rules.test.ts` (68), `tests/e2e/games.spec.ts` (play, win, claim at 375 and 1440 with axe; no game on the quote form or for automated browsers), template tests for the two emails.

**Guide.** `docs/guides/staff-portal.md` (Prize games).
