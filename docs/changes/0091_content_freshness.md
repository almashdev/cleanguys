# 0091: content freshness (almash REQ-110, CarmaCars REQ-1229)

- Blog post dates: trigger `blog_post_content_touch` (kit `app.content_touch`). `updated_at` moves only when title, excerpt or body changes; a hand-edited date is put back.
- Stale winners: a blog post with 3 or more Search Console clicks in 28 days and no content change for 180 days joins `app.gsc_rewrite_queue` with reason `stale`. `app.gsc_sync_begin` returns `content_dates`; `app.gsc_sync_finish` accepts the reason; `/staff/seo` says why in words (`rewriteReasonText`).
- Kit 0.44.2. Test: db/tests/99_content_freshness.sql.
