# 0089: The monthly social plan with an approval queue (almash REQ-008)

**Why.** The owner asked for "an auto-generated CONTENT CALENDAR per business, approved by staff before anything goes live" (almash REQ-008). Every other Almash brand has had the plan since its R48 port; CleanGuys had none.

**What.** `app.social_post` holds one row per post: month, channel, day, time to post, pillar, format (photo, carousel or video), caption with hashtags, and the page it links to. On and after the plan day the daily job `social_plan` (07:15 Toronto, `public.server('job_social_plan')`) writes next month's posts for each channel in `social_channels`, spread over the month. The pillars rotate over five: a service (before and after carousel), an area, the season (video), how it works or our crews, and crews wanted. TikTok posts are always video. Sales get an alert, the `staff_social_plan_ready` email and one To-do, which closes once no draft is left.

**Staff.** `/staff/social` (Sales and Admin, menu "Social plan"): edit a caption (back to draft), **Write it again** (the next pillar variant, same day and channel), **Approve**, **Do not use**, **Approve all**, and **Mark as posted** with the post link. The database refuses "posted" on a post that was not approved, also for a direct table write (trigger `social_post_guard`).

**Settings (Admin, section Social plan).** `social_on`, `social_channels`, `social_posts_per_channel`, `social_plan_day`, `social_post_time`, `social_hashtags`.

**Not done here.** Posting to the networks and the live connections (Instagram, TikTok, Facebook, WhatsApp) need the accounts (owner). Audio suggestions and per-post performance wait for those connections. The hub approvals feed does not list social drafts yet.

Tests: `db/tests/99_social_plan.sql` (17 checks), `db/tests/12_notifications.sql` counts 107 emails, `src/emails/templates.test.ts`. Schema marker 0089. Written here from the pattern of the other brands' R48 social plan (CarmaCars inventory: social content plan); no CarmaCars file holds the CleanGuys pillars.
