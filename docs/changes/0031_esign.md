# 0031 E-signature and document store (kit template)

Release: R2. Migration `db/migrations/0031_esign.sql`. Kit 0.1.7 `sql/esign.sql.tmpl` as it is: agreement versions that never change, sign requests by private link, signatures accepted only for the exact text shown (its SHA-256) and kept as chained evidence, the signed copy made by a PDF job, and the document store. Grants are taken back as in 0030.

**Schema marker** 0031.
