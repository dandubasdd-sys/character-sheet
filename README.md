# Character Sheet

Play from an MPMB character sheet PDF on a phone or computer: hit points, spells, features, gear, session notes and dice. Export the same kind of PDF again at any time.

It runs in the browser, installs like an app, works offline and updates itself from this repository. Characters are saved only on the device they were opened on. Nothing is uploaded.

## For players

1. Open the app's link.
2. Install it.
   - **Android:** tap **Install the app** on the start page.
   - **iPhone or iPad:** in Safari, tap Share, then **Add to Home Screen**. Do this before you open your sheet, because the installed app keeps its own characters.
   - **Computer:** use Chrome or Edge and choose **Install the app**. Other browsers can use the page without installing it.
3. Open your fillable MPMB character sheet PDF. Flattened or printed copies do not work.

Export the PDF now and then as a backup, and to move a character to another device. Clearing the browser's data for this site deletes the characters saved there.

## Updates

The app looks for a new version when it opens and while it is in use. It downloads the changes in the background, checks every file, then shows **Update ready**. Choosing **Later** is safe: the update is used the next time the app is fully closed and opened. Characters are kept.

## Problem reports and suggestions

**Report a problem** and **Suggest something** are on the start page, in Settings and, on phones, under More. The app sends nothing by itself. It makes a text file, or a message to copy, and the player passes it on.

- The top of a report is for reading: what went wrong, the device, the version, errors and the last steps.
- The block at the end holds what is on the sheet and the app's own record, zipped. Session notes are left out.
- To look at a report, choose **Open a report someone sent you** in the same form, or drop the file on the app. **Open their character** puts their changes on top of the PDF they started from, as a separate copy. If you do not have that PDF, ask for a report with the PDF attached.

The record of recent steps (`src/log.js`) stays on the player's device until they make a report. It holds button names, field names and error messages, not what was typed.

## Setting up GitHub Pages (once)

1. Put these files in a public repository named `character-sheet`, on the `main` branch.
2. Open **Settings**, then **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/docs`, and save.
4. After a minute or two the app is at `https://YOUR-NAME.github.io/character-sheet/`.

Keep the repository name. Browsers tie saved characters to the address, so a new address starts empty. All Pages sites under one GitHub account also share browser storage, so clearing data for one clears it for the others.

## Releasing a new version

1. Change the files in `src/`.
2. Add an entry at the top of `src/changes.json`. Players see its text in the update message.
3. Run `npm ci` once, then `npm run build`. This rebuilds `docs/`. It needs Node 22.19 or newer.
4. Run `npm test`. It needs sample sheets, which are not included.
5. Commit and push to `main`. A check before each push stops a release that isn't built, tested or newer.

To undo a release, revert its commit, give it a new version number and release that. Players get it as an update.

## What is in here

- `docs/`: the finished app that GitHub Pages serves
- `src/`: the app's source
- `vendor/`: pdf-lib, pdf.js, and Preact with htm for the DM's side
- `tools/`: building the app, serving it on your own computer, and the checks before each commit and push
- `test/`: checks that run the app in a real browser, and the relay in a simulator. The app's checks need sample sheets, which are not included
- `design/`: what is planned next, and how it will be built
- `relay/`: the small service that will pass messages between devices during a live game. Live games are still being built, and are hidden in the released app
- `trial/`: trials for the live connection between devices
- `CLAUDE.md`: how the project works, for Claude Code
- `THIRD-PARTY.txt`: licences of the libraries and typefaces

No character sheet is included. The app reads the rules from the PDF each player opens. MPMB's Character Record Sheet is by Joost Wijnen: [flapkan.com](https://www.flapkan.com/).
