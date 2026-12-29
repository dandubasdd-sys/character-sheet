# Known problems and ideas

Not part of release 1 unless the owner asks. Players' own suggestions come through **Suggest something** in the app.

## Known problems

- **Advice for Mac Safari is wrong.** "Install the app" tells people on other browsers that a bookmark works the same. In Safari it doesn't: a website's data can be cleared after a week without a visit. iPhones already get the right warning (`Pwa.how` and `Pwa.show` in `src/pwa.js`).
- **Two very fast taps on a spell slot, a limited use or ammunition can count once.** They read the number, add to it and write it back outside the engine, as damage did before 1.4. People rarely tap that fast. If live changes ever touch them, use one step in the engine, as `hpStep` does.
- **A redraw can swallow a tap.** Rare today, because the sheet only redraws after the player's own change. The live part makes it common, so it is fixed there.
- **iPhone's engine is untested.** Every check runs in Chromium. On a Mac, `npx playwright install webkit`, then `ENGINE=webkit npm test`. Expect some checks to need changes.
- **Building on Windows is untested.** The tools are written to work there.

## Ideas offered, not asked for

- A note in the single offline file when a newer version exists.
- Sync between a player's own devices. Once it exists, the Claude version can go.
- A TV view of the turn order.
