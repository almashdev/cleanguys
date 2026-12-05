# 0066: review request, review page and Reviews desk (REQ-068, gap D12)
- `app.job_reviews()` (hourly tick job `reviews`): a job done `review_ask_hours` (24, setting, 0 turns it off) ago, with a crew company and no client rating, gets one email `client_review_request` with a private link `/review/<token>` (table `app.job_review_ask`, RLS on, no grants). Looks back 14 days only.
- `/review/<token>` (noindex, private path): 1 to 5 stars and a note, saved through `app.sub_rate_do` (so the crew company's rating and the low-rating quality flag work as before). A review can be changed. 4 and 5 stars link to the Google review page when set in Settings.
- `/staff/reviews` (Dispatch, Sales, Admin): average, count, asked, newest first, low ratings filter.
- Email in CleanGuys' brand; registered in `docs/notifications/registry.md`.
