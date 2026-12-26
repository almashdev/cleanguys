# 0179 Documents to sign: any PDF, one or more people, one signed copy (almash REQ-112)

From the reference platform (REQ-1339) through kit 0.89.0 (`sign-docs`). The service agreement of a quote and the agreement of a subcontractor stay as they are.

- **Staff, Documents to sign** (Clients in the menu): upload a PDF, check the places to fill in, name 1 to 10 people, send. Each person gets a private link by email, reads, fills in and signs, typed or drawn, on a phone or a computer. When everyone has signed, each person and the sender get the PDF with its certificate.
- Who sees what: Sales, Dispatch and Finance have their own desk, an Admin sees all. Clients and subcontractors are offered to every desk; referral partners to Sales, Finance and Admin.
- What was sent never changes. A signature is append only, with the time of the database. A signed document is never withdrawn or replaced: a new one for a longer period stands beside it. A withdrawal after one signature needs a reason, and those who signed are told.
- One address for both: `/sign/<link>`. A document has a link of 64 hex characters, an agreement never has, so the page knows which one it is. A partner site shows agreements only.
- The link is only in the email, with no alert on a phone, and the outbox forgets it once the email is on its way (`app.outbox_result`). An address that bounced gets nothing, and staff see it at once.
- A deleted client (`app.client_delete`): what nobody signed is withdrawn and its PDF goes; what somebody else signed waits for the desk with a To-do; what is signed stays.
- Settings, section documents: `sign_link_days` 14, `sign_daily_emails` 60 for each staff member; an Admin has no limit.
- Emails: `document_to_sign`, `document_reminder`, `document_signed`, `document_withdrawn`, `staff_document_signed`. Jobs: `sign_copies` every minute, `sign_files` every hour, `sign_check` once a day.
- The phone app has the list and the page of each document, with a reminder and a withdrawal; the upload and the places are on the website. A signer's link opens in the browser.
- pdf.js is served from the site itself (`public/vendor/pdfjs`, made by the build).
- Test: `db/tests/99_zzzz_documents_to_sign.sql`, `tests/e2e/documents.spec.ts`, `src/features/mobile/slices/staff-ops.test.ts`; the rules and the PDFs in the kit.
- Undo: put the previous site version back; it does not use these tables. Signed documents stay in the database and the storage. Migration 0180 brings the guide text.
