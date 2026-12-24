# CleanGuys app: store listing words

The words live in one place, the store pack that the stores read: `apps/cleanguys-native/store/ios/en-CA/*.txt` and `apps/cleanguys-native/store/android/en-CA/*.txt`, with the review notes in `store/review_notes.txt` and the screenshot list in `store/screenshots.json`. Check them with `node node_modules/@almash/kit/bin/native-store-check.mjs`.

- Written in CleanGuys' voice. No other brand's name appears.
- Apple guideline 4.3: every screen is native (booking, signing, jobs, crew offers and clock, alerts, unlock), not a web wrapper.
- **Category:** Lifestyle. **Age rating:** 4+.
- The icons and the feature graphic are drawn from the brand's logo file by `node scripts/icons.mjs` in `apps/cleanguys-native`.
