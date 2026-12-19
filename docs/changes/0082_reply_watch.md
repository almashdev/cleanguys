# 0082 Reply watch (REQ-108 in almash, CarmaCars REQ-1173)

From the kit `sql/reply-watch.sql.tmpl` (kit 0.37.0): `app.reply_channel` (Live chat), `app.reply_event`, `app.reply_in` and `reply_out`, `app.reply_watch()` (one To do for a message with no reply in 10 minutes, the window is a setting), `app.reply_channel_matrix()`, and the trigger `chat_message_reply_watch` on `app.chat_message`. Reached through `public.server` (name `job_reply_watch`) and `app.door` (`admin_read:reply_channels`), with no grant for the server role.

Code: job `reply-watch` every minute (`src/server/tick.ts`), Admin > Reply channels (`src/app/admin/reply-channels`), sidebar link next to Self-healing, native screen `AdminReplyChannels` with the same kit words. Texts arrive on the shared line in the hub, not in this database.

Test: `db/tests/99_reply_watch.sql`.
