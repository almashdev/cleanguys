# 0123: Several services, property answers, photos and access notes on a quote request

A client can tick several services in one request, answer a few questions about the property, add up to six photos and leave access notes (REQ-068).

- `app.quote_request` has `service_slugs`, `details` and `access_notes`. `service_slug` stays the first service ticked, so an older caller that sends one `service` works as before.
- `app.service.asks` says which questions a service needs. An answer no chosen service asks for, or an unknown value, is dropped.
- The quote builder opens with one line per service. Every page, email and list that names the service of a quote or a job names all of them (`app.services_of`: the quote's lines, else the request, else the one service on the record).
- The crew's checklist of such a job has the lines of every service, each once.
- Access notes go to the crew that has the job, only while the job is open (`app.sub_job_row`, `app.fleet_app`). Staff see that there are some, not what they say. They are never in an email, a text, an alert or a To-do.
- Photos: the key is reserved in `app.quote_upload` before the bytes are stored, then moves to the request. An upload that never finished is removed after 24 hours (`quote_uploads` tick job). Deleting an account queues its photos for removal and clears the access notes.
- Settings: `quote_photos_max`, `quote_photos_per_hour`, `quote_upload_keep_hours`.

Test: `db/tests/99_quote_details.sql`. Rollback: none needed; the new columns can stay empty.
