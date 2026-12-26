# A staff form in the app shows what was just saved (almash REQ-135)

No migration. After a save, the shared staff and Admin forms of the app went back to the values from before it, so a second save could put
the old note, code or price of a quote back without a word. Each field nobody typed in now follows the saved value (kit 0.99.10,
`useSavedFields`). Kit 0.99.9 comes with it: a save on the website does not load the page anew, and words spoken into a refused form stay.

Test: `apps/cleanguys-native/scripts/walk.mjs` (sales save a quote twice): it fails without the change and passes with it.
Undo: put the previous version back.
