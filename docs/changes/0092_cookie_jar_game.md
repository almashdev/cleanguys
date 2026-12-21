# 0092: cookie jar game (almash REQ-111, CarmaCars REQ-1250)

- A twelfth discount game, "Guess the cookies": three guesses, the count runs up, every guess wins. The game is the kit's (`@almash/kit/games/Jar`, kit 0.45.1); CleanGuys adds its title and pitch (`GamePopup.tsx`). CleanGuys keeps its own window wipe (Scratch).
- `app.game_kinds_on()` accepts `jar`; the `game_kinds` setting gains it (list or one-line form). Remove it in Settings to turn it off.
- The prize is still the one the database drew; the jar is for show.
- Backward compatible: the old image ignores a game name it has no file for.
- Test: db/tests/15_games.sql (the jar is on by default), tests/e2e/games.spec.ts, src/features/games/rules.test.ts. Schema marker 0092.
