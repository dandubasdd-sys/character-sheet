# Character Sheet, soon Character Union Manager

A web app that plays a D&D character from the player's own MPMB character sheet PDF. The next step turns it into a shared table: a DM runs fights from a laptop, and players' sheets update live.

- Live app: https://dandubasdd-sys.github.io/character-sheet/ (GitHub Pages serves `docs/` from `main`)
- Current version: the top entry of `src/changes.json`
- What to build and why: `design/brief.md`. How: `design/technical-design.md`. In what order, with scope, dates and progress: `design/build-plan.md`. Keep each fact in one of them only; if two disagree, the build plan wins. Read all three before working on the live part.
- Known problems and ideas: `design/backlog.md`
- Private notes, names and sample sheets: `CLAUDE.local.md` and `private/`. Neither is in git.

## Rules that always hold

1. **Leave the PDF's own code alone.** The app runs the scripts inside the player's PDF. Improve the app around them, never those scripts.
2. **Export to the original PDF must keep working.** Anything a player changes has to survive export and opening the PDF again.
3. **Characters live only on the player's device.** Never add tracking, accounts or uploads.
4. **This repository is public.** Never commit PDFs, character names, players' names, campaign names, monsters from the owner's story, problem reports, keys or passwords. Tests and pictures use invented names. `tools/guard.mjs` checks every commit against `private/never-public.txt`: add new names there as they come up.
5. **Never lose a character.** Browser storage is tied to the web address, so the address and the database names stay as they are. Don't raise the version of the `sheet-tracker` database; new data goes in a new database.
6. **Keep the look.** Ink-framed panels, crimson only for what is selected or urgent, Grenze headings, Alegreya Sans text, light and dark. Buttons on phones are at least 44 px tall. Colour never carries meaning alone.
7. **Three versions stay in step:** the party version (`docs/`), the Claude version (`out/claude/`) and the offline file (`out/Sheet-tracker.html`). The live part goes only in the party version. Until after 8 January 2027 the Claude version stays at 1.4, except for a fix that could lose data.

## Commands

```
npm ci                    once (Node 22.19 or newer), then: npx playwright install chromium. Also switches on the commit and push checks
npm run build             all three versions
npm run serve             the party version at http://localhost:8140/character-sheet/
npm test                  builds, then runs every check, up to three at a time (about 7 minutes)
npm test -- hit-points    only the checks with that name
```

Checks need `private/samples/sample-a.pdf` and `sample-b.pdf`, and are skipped without them. Say so if any were skipped. Set `CHROME_PATH` to use an installed Chrome. If a command has a time limit shorter than the full run, run it in the background or run the checks by name.

## How it works

| Part | Where |
| --- | --- |
| Shared state `S`, saving `Store` and `Save`, the link to the engine `Eng` | `src/core.js` |
| Reading and writing the PDF | `src/pdfio.js` |
| The engine: QuickJS in a worker, running the PDF's scripts | `src/engine-worker.js` |
| A stand-in for Acrobat that those scripts talk to, and `hpStep` | `src/acro.js` |
| Damage, healing, effects, numbers with effects, dice | `src/table.js`, `src/effects.js` |
| Views and buttons (`Views`, `ACT`, `UI.draw`) | `src/play.js`, `src/main.js` |
| Phone layout | `src/phone.js`, `src/phone.css` |
| Spells, features, notes, maximum HP, the sheet itself | `spellbook.js`, `features.js`, `notes.js`, `hp.js`, `sheet.js` |
| Sync in the Claude version only | `src/cloud.js` |
| Installing, updates, backups in the party version only | `src/pwa.js`, `src/sw.js` |
| Live games, in the party version only | `src/live.js` (both sides), `src/party.js` (the player's side), `src/turns.js` (the player's side of a fight), `src/dm.html`, `dm.js`, `dm.css` (the DM's page), `src/battle.js` (the fight on it), `src/fight.js` (the rules of a fight), `src/monsters-2024.json` (made by `tools/monsters.mjs`), `src/courier.js` (counting and confirming), `src/post.js` (what a change means on each side) |
| Problem reports, and the record of recent steps | `src/report.js`, `src/log.js` |

- Field values: `val(name)` raw, `txt(name)` as shown, `num(name)`, `on(name)`. Change them with `setF`, `setMany` or `exec`, which run in the engine, redraw and save.
- What the PDF has no place for lives in `S.x` (conditions, effects `S.x.fx`, concentration `S.x.conc`, own effects, dice rules). It is saved with the character and inside the exported PDF. Never put keys there, and keep live-session data out. The one exception, `S.x.live`, holds what the last 40 live changes did, in amounts and without names. The build plan explains it under "Easy to get wrong".
- Numbers with effects: `mods(kind, key)`, `acNow()`, `speedNow()`, `hpMax()`, `passive(skill)`.
- Hit points change only through `hpRun(label, {hit | heal | up | cap | fail | back})`. It works inside the engine in one step and returns what changed, in amounts. `weigh(parts)` works out a hit after resistances without asking or changing anything. `hpBack(result)` is the undo.
- Saves run one at a time through `Save.now()`. The sheet and `S.x` are taken at the same moment; keep it that way.
- All files in `src/` share one scope, so a name can be declared only once. The build checks this.
- A new file needs: a `<script>` line in `src/index.html`, and its name in `JS` in `tools/build.mjs`. A file for live games goes in `LIVE` (the player's page) or in `DM` and `DMF` (the DM's page, downloaded only when that page is opened) instead, with no line in `index.html`.
- `docs/` is built. Never edit it by hand.

## Releasing

Work on the branch `next`. A push to `main` that changes `docs/` reaches the whole party, so `next` merges into `main` only when it is finished, tested, tried by the owner, and he has agreed to the release. A push that leaves `docs/` alone does not reach players.

`tools/guard.mjs` stops a push to `main` if `docs/` isn't what `src/` builds, the version number isn't newer, or the full `npm test` hasn't passed on that exact build. A push to `main` that changes `relay/` needs that full pass too. Never go around it with `--no-verify`. Every `git push` also asks the owner first (`.claude/settings.json`): tell him in plain words whether it reaches players.

1. Add an entry at the top of `src/changes.json`. Players read its text, so write it in plain words.
2. `npm test`. Everything passes, or you say what doesn't and why.
3. Commit `src/` and `docs/` together, and push `main`. Check that `version.json` on the live site shows the new number.
4. Update the Claude version: change only the files in `out/claude/` that differ in the artifact named in `CLAUDE.local.md`. It keeps characters in a database, so keep its settings as they are (they are listed there). If this session can't do that, say so.
5. Give the owner `out/Sheet-tracker.html`.

Push nothing to `main` on the day of a session. To undo a release, see "If a release goes wrong" in the build plan.

## The live part

- Joining and the live party view are built (step 1c), and so are changes from the DM to a player's sheet (step 1d): damage, healing, temporary HP and conditions. A change is saved with the character together with a note that it is done; only then is it answered. `Party.keepSheet` stands between every save and the database, so that an older window can't save over a newer one.
- Turns and monsters are built too (step 2). `fight.js` takes a fight and an action and gives the next fight: no screen, network, clock or dice, so Node can play thousands. `Fight.seen` is the only place that makes the players' copy, and it is made from what is allowed. `B.run` in `battle.js` saves an action together with whatever it sends, or nothing. Whatever a player sends about the fight is saved inside `G.record`, in the same step as the courier's note.
- `relay/` is the Cloudflare service, and the comment at the top of `relay/relay.js` lists its messages and its reasons for closing a connection.
- `dm.html` never loads `core.js`, so it can't touch a character. `live.js` must work on both pages, so it uses nothing from the others but `Log`.
- What may be sent is listed in `Live.CARD` (a player's numbers), `Live.VIEW` and `Live.FIGHT` (what players hear), `Live.DO` (changes from the DM) and `Live.TOLD` (answers). It is applied when sending and again when receiving. A new field goes there first.
- What this device keeps for live games is in its own database, `union`. The keys in it never go into `S.x`, the PDF, a report or the log, and neither do names or codes.
- `npm test -- live` runs its checks: `live-line` (the connection), `live-party` (joining to deleting), `live-drops` (locked, closed, offline, restarted), `live-awkward` (two windows, sessions that start or end while someone is away), `live-trust` (fakes from either side, and what is sent), `live-locked` (hidden means unchanged) and `live-update` (updates and the DM's files). For changes: `live-faults` (closed at every step, and many changes while everything fails, on both sample sheets), `live-race` (locked, closed, answered as it is pushed, two windows), `live-point` ("Before the session"), `live-hit`, `live-gain`, `live-away` and `live-several` (every button and amount), `live-corners` (what a second look found: joining again, back and forward in History, old changes, two DM windows). For fights: `live-fight` (the DM alone), `live-turns` (initiative, turns, End turn), `live-fight-corners` (what a second look at fights found), `live-secrets` (everything a player's browser received or kept, searched for what they shouldn't know) and `live-table` (one DM and seven players, three rounds; it runs by itself, after the others). `test/live.mjs` sets up a whole table for them, and `test/hits.mjs` one with two players in it.
- `npm test -- post` runs `src/post.js` alone with thousands of changes and faults, once through a made-up bad network and once through the real relay.
- `node test/fight.mjs SEED FIGHTS` plays made-up fights against separate sums, and `node test/monsters.mjs` checks the monster file.
- `npm test -- relay` runs its three checks in a simulator of Cloudflare: `relay-attack` (strangers, fakes and floods), `relay-faults` (crashes, lost connections and a relay restart; "8 of 8" means every sheet ended right) and `relay-settings`. `test/relay.mjs` starts the relay for them.
- `RELAY_URL=https://union-test.character-union.workers.dev RELAY_PASSWORD=... node test/relay-live.mjs` checks the real test relay after a deploy; `relay-faults.mjs` takes the same two. Never point them at the party's relay. The password is in `private/test-relay-password.txt`.
- Cloudflare deploys `relay/` from `main` for the party and from `next` for the test address, so a push that changes it reaches a live service. For `main`, the push check wants the full `npm test` on that exact relay first. For `next` nothing stops you, so run it yourself.
- `cd trial && npm install && npm run taps` shows why the DM screen is drawn differently from the sheet.
- The steps, and what each must pass, are in `design/build-plan.md`. Work through them in order, each in a new session, the way "How each step is worked" says. Stop after each so the owner can try it, and keep its table of steps up to date.
- Live games show on every device since version 1.5, wherever there is a relay (`Live.on`). Five taps on the version line in Settings hide them on that device. `live-release` checks the update from 1.4, a first game at the party's own address, and the way back.
- The relay stores nothing about the game. Monster HP, AC and hidden names are never sent to a player's device.
- The owner sets the party relay's host password in Cloudflare himself. Never ask for it, and never ask for a key or a login. Only the test relay's password is known here.

## Lessons already paid for

- Swapping a whole view with `innerHTML` loses a tap if it happens between press and release. The DM screen therefore uses Preact with htm. The player side waits to redraw while a finger is down.
- Resending everything too eagerly swamped the relay. Resend only when nothing has been confirmed for a while.
- Some sheets have no maximum HP filled in. Damage must still offer the concentration save.
- On an iPhone, a home screen app can't see what Safari saved, and removing the app deletes its characters.
- Safari can clear a website's data after a week without a visit. The DM side warns against it.
- Take no message from another device on trust: check its kind, shape and size before using it. The first relay passed on fakes of its own messages.
- Refusing newcomers when a room is full lets anyone with the room's address keep the party out. Close the oldest silent connection instead.
- A message sent into a dead connection gives no error, and the relay may swap a returning device without anyone seeing it leave. So after every `here`, the DM's page greets everyone and each device sends its numbers again.
- Another window may have changed what is saved. The DM's page reads the party from the database again on every connection, before it removes anyone.
- Eight browsers at once are too much for the owner's Mac (8 GB). Run at most three checks side by side.
- A message at the bottom of the player's page is hidden while something is being typed into a prompt. What is wrong with a prompt's answer belongs in the prompt.
- Two people can end the same turn at the same moment. So an action says which turn, round or question it means, and a late one does nothing.
- A form that is redrawn while someone types loses the text, and the rest of the letters run the shortcut keys. Key a form on the thing it belongs to, and send only the fields that were typed in.
- Never wait inside `G.queue` for something that queues itself. The page freezes without an error.
- When a decision changes, change `design/` in the same commit.
