# 0143: widgets, the Lock Screen and Dynamic Island card, and phone alerts put right (REQ-120)

- **Widget.** Home Screen (small, medium, large) and Lock Screen on iPhone, Home Screen on Android. A client sees the next visit and quotes to answer, a crew the next job and offers, staff the day's jobs and what waits for their role.
- **Card.** One card on the Lock Screen and in the Dynamic Island. Client: the crew is on the way, then working. Crew: on the way, the job timer, or an offer with its time left. The app starts it while open, the minute tick through Firebase while closed. A card swiped away does not come back.
- **What it may say.** Fixed phrases with a job number, a time, a count or a service. Names, addresses, phone numbers and money are refused (`src/features/mobile/glance-view.ts`, kit `glance`).
- **Icon menu.** Long-press the icon: up to four pages for the person's role.
- **Alerts open their page.** A tap on an alert only opened the app before. A job's alert now opens that job.
- **Reminder at the right time.** "Your crew comes tomorrow" reached the phone the moment the job was booked, and stayed when the job was cancelled. It now waits for its email's time and goes when the email is called back.
- **Crew alerts.** Every kind has its own title. Damage claim and "details to fix" notices linked to a page that does not exist: fixed, also for the ones already sent.
- **Notification map.** `docs/notifications/map.json`: who, channels, phone surfaces and the page a tap opens for all 128 events. `npm run check:notifications` runs in the full check.
- **App.** Version 1.1.0. No signal while a sign-in renews no longer signs the person out. An alert that starts the app behind the Lock Screen waits for the front before asking for Face ID.
- **Access that ended.** A suspended or former staff member and a suspended crew company are shown nothing, also when the minute tick asks. A phone with no sign-in is forgotten.

Kit 0.66.0, in the site and the app. Taps on alerts go through the kit (`useAlertTaps`); the app's own copy is gone.

Seen on the iPhone Simulator with made-up jobs (`.github/workflows/widget-shots.yml`). A card started by a real push still needs an iPhone with a store or test build and the Firebase keys.

Open: staff have no phone alerts, only email and the Alerts list.

Migration: db/migrations/0143_glance.sql
Test: db/tests/99_glance.sql, db/tests/64_phone_alerts.sql, src/features/mobile/glance-view.test.ts, apps/cleanguys-native/src/glance.test.ts, `npm run check:notifications`. Rollback: none needed, the older site keeps working on this schema.

## For clients
- Phone app: add the CleanGuys widget to your Home Screen or Lock Screen to see your next visit.
- Phone app: when your crew is on the way, a card on the Lock Screen and in the Dynamic Island shows it.
- Phone app: tap an alert about a job to open that job.

## For crews
- Phone app: the job timer shows on the Lock Screen and in the Dynamic Island after you clock in.
- Phone app: an offer shows how long you have left to answer.
- Phone app: long-press the icon for Today, Jobs, Calendar and Earnings.

## For staff
- Phone app: the widget shows today's jobs and what waits for your role.
- Phone app: long-press the icon for your role's pages.
