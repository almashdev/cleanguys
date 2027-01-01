# Change record: one tap works while the keyboard is up (app and kit 0.121.18, no migration)

- App: on an iPhone with the keyboard up, the first tap on a row or a button only closed the keyboard, on Search, the client's lists, a crew company's jobs and the forms. Now one tap opens the row or presses the button (platform REQ-120).
- Test: `apps/cleanguys-native/src/keyboards.test.ts` reads every page and list of the app.
