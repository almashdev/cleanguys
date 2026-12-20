# 0090: The social plan runs on the kit (almash REQ-008, REQ-078)

**Why.** Owner rule (Dec 6): "Don't rebuild a feature everywhere it has to be used." The monthly social plan was built separately in each brand. It now lives once in `@almash/kit` (kit 0.43.0, `sql/social-plan.sql.tmpl` and `@almash/kit/social`), and CleanGuys only configures it.

**What.** The kit template is copied unchanged into 0090. CleanGuys sets its five hooks: `app.social_config` (the Social plan settings, Sales, `/staff/social`), `app.social_compose` (the five pillars of 0089 from the live services and areas), `app.social_actor`, `app.social_who` and `app.social_after` (Sales' To do, the `staff_social_plan_ready` alert and email, live updates). The kit adds the channel rules: TikTok posts are video, and hashtags go on Instagram and TikTok. Every row of `app.social_post` is copied to `app.social_plan_post` with its id, state, decision and link.

**Hub.** `app.internal_approvals` now lists each draft (kind `social_post`). The hub approves it or sets it aside through the door as the signed-in staff member (Sales or Admin); Dispatch is refused.

**Staff.** `/staff/social` and the app's Social plan screen use the kit's page and words. The actions and rules are the same as before.

**Backward compatible.** The door names `social` and `social_decide` and the server job `job_social_plan` keep their names and the same answer shape, so the 0089 image works against this schema. **Drop in the next release:** table `app.social_post` and function `app.social_post_guard()`.

Tests: `db/tests/99_social_plan.sql` (21 checks, with the hub feed and decide). Schema marker 0090.
