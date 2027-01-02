# 0261 The text of each agreement is changed on the site (supplier program)

- Admin, Agreements: change the title and the text of an agreement, read it filled in with examples, tick that it was read and publish it as a new version. The words are kept exactly as written.
- The publish is refused when the draft changed since it was read, when a field is not known, or when a field the agreement needs is missing.
- Signed copies and older versions never change. Nobody signs a draft.
- The migration changes no agreement text.

Migration: 0261_agreement_texts
Guide: admin, The text of agreements
Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzza_agreement_texts.sql
