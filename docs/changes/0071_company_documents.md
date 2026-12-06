# 0071: Company documents desk (parity row D11)
- Tables `app.company_document` and `app.company_document_version` (RLS on, no grants). A document has a kind, title, notes, an optional end date and numbered file versions; files are PDF, PNG or JPEG up to 20 MB, stored under `company-documents/YYYY/MM/uuid.ext` (the key shape is a table check).
- Door names, Admin only: `admin_read company_documents`, `company_document_file`; `admin_do company_document_save`, `company_document_file_add`. The server action checks the file type from its bytes before it stores anything.
- Daily job `job_company_documents` (`public.server`): 30, 7 and 0 days before a document ends it notifies Admin with `staff_company_document_due` (catalogue 105).
- UI: `/staff/company-documents` (Admin), file download through an Admin-only route.
- Tests: `db/tests/33_company_documents.sql`, `src/emails/templates.test.ts`.
