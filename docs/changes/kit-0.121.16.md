# Change record: crews can set their hours and the expiry day on an iPhone (app and kit 0.121.16, no migration)

- App: a crew's working hours are chosen from a list of times, and the day an insurance or WSIB proof expires from a calendar. Before, both opened the iPhone's number keys, which have no colon and no dash, so neither could be written there.
- App: fast typing keeps its letters in order, and the app stays open when an iPhone Duo is opened again (platform REQ-120).
- Site: the chat's line hides while a button of the page is under it, and comes back when the button is free (platform REQ-145).
- Tests: `apps/cleanguys-native/src/keyboards.test.ts` reads every field of the app. The Simulator check writes a sentence, folds and opens the Duo twice and compares the words, opens the visitors map, and fails when the app closed by itself.
