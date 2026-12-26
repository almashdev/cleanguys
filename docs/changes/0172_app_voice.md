# 0172: the app with no signal, by voice, and its guides (REQ-112)

- In the store app a client's jobs and a crew's day open again with no signal, with the time they were loaded. They are kept sealed on that phone for seven days, for that sign-in only, and go at sign-out. Money pages, papers, private links, how to get in, and every staff and investor page are never kept.
- "Speak instead of typing" under each long box, for clients (20 clips a day), crews and staff (60). `GET` and `POST /api/m/v1/voice`: the clip goes through the site's server to Cloudflare's speech service, becomes words, and we do not keep it.
- A tick says that a save is done.
- The client, crew and staff guides say so. Kit 0.91.2. A new store build is needed: the app now asks for the microphone.

- The privacy policy has a part "Voice in the app". It waits for an Admin to approve it in Settings.

Migration: db/migrations/0172_app_voice.sql (the privacy text, then the content from `npm run learn:migration`)
Test: `npm run learn:check`, `apps/cleanguys-native/src/kept.test.ts`
