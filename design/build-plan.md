# Build plan for release 1

How to get from version 1.4 to the first live session, **on Sunday 3 January 2027 at noon**. Until 1 January the plan said around 8 January. **Scope, order, dates and progress live only here.** The other documents point to this one. The [brief](brief.md) says what it should feel like, and the [technical design](technical-design.md) says why it is built this way. Where they are silent, this plan fills the gap. Those parts are marked **(proposal)**: they are engineering choices the owner has not been asked about. Change them if you find something better, and tell him if it changes what he sees.

| Step | State |
| --- | --- |
| Damage, undo and saving in today's sheet | Done, version 1.4 |
| Trial of the relay and of counting changes | Done. The relay and its checks have moved to `relay/` and `test/` |
| 1a. The relay | Done, and running on Cloudflare |
| 1b. Cloudflare and real phones | Both relays are running, and an Android phone passed. **An iPad and an iPhone have not been tried**; the owner put that off on 30 December. Do it in his try on 2 January, or when those players join from home |
| 1c. Live party | **Done.** The owner tried it at the test address on 30 December, with an Android phone and a Windows PC as players and his Mac as the DM, and every step worked. Not yet released |
| 1d. One change, all the way there and back | Built on 30 December, and all 39 checks pass, including the fault test with the real `hpRun` on both sample sheets. A second look found ten faults; all are fixed and have a check. It also held at the test address (17 of 17). **The owner has not tried it yet, and no real phone has.** On 30 December he chose to go on with step 2 first. It is part of his try alone, on 2 January. Not yet released |
| 2. Turns and monsters | Built on 30 December, and all 46 checks pass. One DM and seven players got through three rounds with every sheet right. A second look found eleven things: ten are fixed and have a check, and one stays as the owner chose it (see "The DM is up" under "What the owner decided on 30 December"). It also held at the test address, including a campaign made in the version before. **The owner has not tried it yet, and no real phone has.** It is part of his try alone, on 2 January. Not yet released |
| 3. Checks, undo, fights ahead and backup | Built on 31 December. A second look found 14 faults and four smaller ones; all are fixed and have a check. **The owner has not tried it yet, and no real phone has** |
| 4. Asked for by the owner on 1 January | Built that day: the Improved Initiative import, the Fight screen for players, the DM asking for any roll, and the screens after a comparison with published design rules. **Not tried by the owner yet** |
| 5. Release 1, version 1.5 | Built on `next` with live games switched on, and the phone screens looked at once more. All 58 checks pass. It goes to `main` only after his try, with his OK |

## What has to be ready for 3 January

The date is fixed, so the amount is not. Each step works at the table by itself, with Improved Initiative doing the rest.

| Held in his try on 2 January | On the day |
| --- | --- |
| Step 1 | **Enough to use.** The app shows the party and sends damage, healing and conditions. Improved Initiative runs turns and monsters |
| Steps 1 and 2 | The app runs the whole fight. Improved Initiative stays open as the backup |
| All three | Release 1 as planned |

Never start a step to save the date while the one before it still has a known fault.

## What is in release 1

| In | Not yet |
| --- | --- |
| Joining with a typed code, approving devices, reconnecting | QR code (release 2) |
| Live party view, with a tap for more on each player | Read-only whole sheet, inventory and gold (2) |
| Simple entries for players without a sheet or who are absent, filled from their last numbers if there are any | Companions (2) |
| Monsters from the 2024 free rules; your own with name, AC and HP, the rest optional | Other books, the full monster form, 2014 rules (2) |
| Setting up a fight ahead of time and starting it later (agreed 30 December) | Waves, difficulty, loot, copying fights (2) |
| Initiative: players type their die; monsters once per type, once each, or fixed | |
| Turn order, End turn, You're next, hidden monsters, allies | What you have left this turn, timers and the other reminders (2) |
| Damage, healing, temporary HP and conditions to players, confirmed or pushed through | Saves against several targets: until then, ask aloud and send damage; players have **Half** (2) |
| Damage, healing and conditions on monsters | Legendary actions and recharge as dots; their text is in the stat block (2) |
| Martial check and "one rat" | Shared roll log and secret rolls (2) |
| Undo, reconnecting, the list of what happened while away | Players healing or buffing each other from their device: until then the DM sends it (2, agreed 30 December) |
| A backup file at the start and end of a session, and **Copy the fight as text** at any time | A backup file that keeps itself up to date (2). Session log, fun stats, loot, XP, handouts, NPCs, secrets (3) |

The Improved Initiative import is in: step 3 was finished in time.

## How each step is worked

1. **A new session for each step** (1a, 1c, 1d, 2, 3), started in Plan mode. Agree the plan with the owner before writing code.
2. **Work on the branch `next`,** in small commits that each pass their checks.
3. **Risky things first.** Write the check for a rule before the code that has to meet it.
4. **A second look before he sees it.** Have a fresh subagent compare the diff with this plan: is every point built, does each have a check, and does anything break correctness or privacy? Skip style. Then run the app and look at it.
5. **Show evidence:** the commands and their results, and anything that was skipped.
6. **He tries it at the test address.** Only after he agrees does `next` merge into `main`.

## Two addresses: one for testing, one for the party

A phone can't open a page on the Mac's own `localhost`, and installing needs a secure address. Without a test address, every try on a real phone would mean a release to the whole party.

| | Test | Party |
| --- | --- | --- |
| Branch | `next` | `main` |
| App | `union-test.SOMETHING.workers.dev` | The GitHub Pages address, as now |
| Relay | The same address | `union-relay.SOMETHING.workers.dev` |
| Characters | Its own storage, so nothing real is at risk | The players' real ones |

- The app picks its relay by the address it was opened from. On the test address it shows a **Test copy** label all the time, so nobody keeps a real character there.
- Both addresses go into `connect-src` in `tools/build.mjs`, for the party version only. The built files stay the same for both.
- **Live games are switched on for everyone from version 1.5,** wherever the app has a relay. Five taps on the version line under "This app" in Settings hide them on that device, and five more bring them back (agreed 30 December, then the other way round). It is kept in `localStorage`. On the test address they are always on.

## Step 1: join, live party and the first changes

### 1a. The relay, in `relay/`

Built on 29 December from the trial, and agreed with the owner first. The messages and the reasons for closing a connection are listed at the top of `relay/relay.js`; the app has to speak exactly those.

1. **A host password.** Creating a room, or taking one over with a new DM key, needs `env.HOST_PASSWORD`. Without that secret, or with one shorter than 20 characters, everything is refused. The app asks for it only when a campaign is started or moved to another laptop, and doesn't keep it.
2. **Wrong passwords are counted by the relay itself,** for each internet address and across all rooms: ten at once, then one every six seconds. The count is kept in memory only and is forgotten after about ten quiet seconds, so a patient guesser gets about one try a second. What stops one is the length of the password. Cloudflare's own rate limit is only approximate, and its page doesn't say whether it is free.
3. **A waiting room for the join code.** While the join panel is open, the DM side also connects to `/c/CODE`. The room makes the code (six characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) and a signed pass that opens its waiting room for 12 hours, so the password isn't needed again. A joining device sends its name, the kind of device and the hash of its new key. To let it in, the DM side first sends `seat` to the campaign's room, waits for its answer, then sends `let`. When the DM leaves, the code means nothing. If a code is taken (4009), ask for another. A device that knocks again replaces its first knock.
4. **Seats.** Rows are seats (party members), each with its current device key and no name. Letting a new device into a seat replaces the old key and closes the old device. A campaign holds 40.
5. **Leaving, removing and deleting.** A player can leave, the DM can remove a device or delete the whole campaign. Each closes the connections at once, and deleting leaves nothing behind.
6. **Strangers leave nothing behind.** In the trial, 50 made-up rooms left 50 small databases. Now a room saves nothing until the host password is accepted, and a waiting room never does.
7. **Reconnecting always works.** Ten connections that haven't said hello yet fit in a room. When it is full, the oldest of them makes way, so silent strangers can't keep the party out. Of two connections for the same seat, the newer one stays.
8. **A version number in `hello`,** and a clear refusal when it is too old. The relay goes out before the app, so it must understand both the app players have now and the next one.
9. **Allowed addresses** come from `ALLOW` in the settings file. `localhost` is allowed only by the checks.

Its settings, in `relay/wrangler.jsonc` and `relay/wrangler.test.jsonc`:

- Names `union-relay` and `union-test`. The project in Cloudflare must have the same name.
- `exports` for the classes `Room`, `Door` and `Tries`. It replaces the older `migrations`, and a deployed Worker can't go back. Don't rename a class later: that needs a planned change, and rolling back past it is blocked.
- **Logs: only lines the relay writes itself,** with counts and reasons. Keep `invocation_logs` off: those lines hold web addresses, and the address names the room. Never log names, keys, room addresses or messages.
- `relay/package.json` with its own lock file and an exact `wrangler` version. Cloudflare uses that version to deploy.
- The test one also serves the app. With the default `html_handling` the app doesn't open offline, because `/index.html` is redirected. This was tried on 29 December.
- **Not yet:** `"secrets": { "required": ["HOST_PASSWORD"] }`. It stops a deploy when the secret is missing, so it would also stop the very first one. Add it in 1b, step 7.

**Done when** `npm test` runs the fault and attack tests against `relay/` itself, with new attack checks for the host password, the join code, seats and removal, and all pass. **Passed on 29 December** on a simulator of Cloudflare: `relay-attack` (strangers, fakes, floods, everything above), `relay-faults` (crashes, lost connections, and the relay killed halfway) and `relay-settings`.

**One limit stays.** Whoever finds the relay's address could use up the day's free allowance, and the password can't stop that. Someone who also knows the room's address, such as a removed player, could make reconnecting harder with dozens of connections a second. Sheets and fights then carry on without live updates.

### 1b. Cloudflare, then real phones, before any screens

**Where it stands (30 December).** Steps 1 to 8 are done, through the owner's Cloudflare connector and with his OK. The addresses are `union-relay.character-union.workers.dev` and `union-test.character-union.workers.dev`. On the real test relay, from a server:

- `test/relay-live.mjs` (joining, a wrong password, removing, deleting, waking after 20 and 70 quiet seconds) held every time. A message took about 40 to 55 ms, and coming back after a drop 0.2 to 0.5 s.
- `test/relay-faults.mjs` ended 8 of 8 three times, 640 changes each.
- 283 of the relay's own log lines, after joins, drop-outs, a wrong password and a wrong code, held no room, code or name.

From an Android phone, in Chrome, with the counter running on a server (each time includes up to a second of waiting for the next number):

| What happened | Back after |
| --- | --- |
| Locked 6 min 49 s, on wifi | 3.7 s |
| Locked 3 min 46 s, on mobile data (the owner agreed this was long enough) | 1.8 s |
| In the background for 52 s, on wifi | 1.3 s |
| Wifi to mobile data, with the page open | under 3.5 s, the least the page writes down |
| A new relay version deployed while it was connected | it never dropped |

The phone's connection ended in both long locks, so expect that and make coming back quick. A message took about 0.4 s there and back; that should be less with the DM's laptop in the same city, which is untested. iPads and iPhones run Safari's engine whichever browser they use, so this says nothing about them.

The owner sets the party's password himself, and nobody else sees it. The test relay's was made by Claude, with his OK, and is in `private/`. To do it all again by hand, signed in to the account (check the names on the page as you go, because they change):

1. Push `relay/` to `main` and `next`. It doesn't change the app.
2. **Workers & Pages**, then **Create application**, then GitHub. Give access to the `character-sheet` repository only, and pick it.
3. **The party's relay.** Project name `union-relay`, root directory `relay`, deploy command as it is.
4. **Save and Deploy.** It ends with an address like `union-relay.SOMETHING.workers.dev`. That address is public and not a secret.
5. In its **Settings**, under **Build**: production branch `main`, preview builds **off** (they aren't needed, and the older kind can't deploy this kind of Worker), watch paths include `relay/*`. A push with 20 or more commits can start a build anyway, which is one more reason to push nothing on a game day.
6. **Settings**, **Variables and Secrets**, **Add**. Type **Secret**, name `HOST_PASSWORD`, and a password made by his password manager, 20 characters or more. **Deploy**. He gives it to nobody but the other DM.
7. Now add the `secrets` line from 1a. Never list `HOST_PASSWORD` under `vars` as well: that replaces the secret.
8. **The test address.** The same again from the same repository: name `union-test`, root directory `relay`, production branch `next`, deploy command `npx wrangler deploy -c wrangler.test.jsonc`, watch paths `relay/*` and `docs/*`, and a different `HOST_PASSWORD`.
9. **Try real phones now.** Put one bare page on the test address that joins and shows a counter from the Mac. This is the biggest unknown left, so it comes before any screens. The page is `/phones` on the test address, from `trial/phones/`: `dm.mjs` is the other end and writes down what each phone reports, and `check.mjs` tries the page in a browser on this computer. A phone that has already opened the app there may show the app first, and gets to the page by itself. Keep the page until an iPad and an iPhone have been tried. Then put `relay/wrangler.test.jsonc` back the way its comment says.

**Done when** an Android phone, an iPad and any iPhone he can borrow each keep up with the counter over mobile data, after five minutes locked, after switching from wifi to mobile, and after a new relay version is deployed while they are connected. Write down how long each took to come back. Also look at the relay's own log lines in Cloudflare after a join, a wrong code and a drop-out: none may show a room or a code.

### 1c. Live party

**Where it stands (30 December).** Built on `next`, hidden unless unlocked. Everything below passes on this computer, in a simulator of Cloudflare. **Two real devices, one of them on mobile data, are the owner's to try.** Coming back took, on the Mac, with both sample sheets:

| What happened | Back after, in Chrome's engine | In WebKit, the engine of iPads and iPhones |
| --- | --- | --- |
| A phone locked, its connection lost | 0.2 s | not possible to imitate |
| Wifi off and on | 1.3 s | 0.6 s |
| The app closed and opened again, once the sheet was ready | 0.2 s | 1.0 s |
| The relay started again | 0.9 s | 2.2 s |
| The DM's page closed and opened again | 0.2 s | 0.2 s |
| The DM's connection dead without a word | up to 30 s, when it next asks | the same |

WebKit on a Mac is not an iPad: it can't be locked or put on mobile data here. It was tried once by hand, with Playwright 1.55 outside the project, because the project's own Playwright can't open a WebKit page on macOS 14. `ENGINE=webkit` picks it.

At the real test address on 30 December, with the DM and both players in browsers on the Mac: joining, both tiles, wifi off and on, a reload of the DM's page and deleting all held (12 of 12). A knock showed after 0.3 s and a change on a sheet after 0.15 to 0.2 s. `test/relay-live.mjs` held 10 of 10, with a middle time of 24 ms for a message there and back.

The owner's own try, the same day: joining with the code, damage showing on the Mac over wifi and over mobile data, five minutes locked, closing and reopening the app, and wifi off and on. He reported that all of it worked. Nobody timed it, and no iPad or iPhone took part.

- `src/courier.js`: the counting and confirming of changes, from the trial, with checks on everything it is given. No network, no screen. It is wired to real changes in 1d.
- `src/live.js`: connect, prove who you are, reconnect, send and receive. Used by both sides.
- `src/party.js`: Join, the session bar, and the live numbers.
- `src/dm.html`, `src/dm.js`, `src/dm.css`: campaigns, the join panel, the party view. Preact with htm from the start: `htm/preact/standalone.umd.js` goes in `vendor/`, and both licences in `THIRD-PARTY.txt`.
- **Is this sheet ready?** When a player joins, check for a maximum HP, AC, initiative bonus, class and level. If something is missing, tell the player what to fill in and mark their tile. One of the two sample sheets has no maximum HP, so this will happen.

**Storage:** a new database `union`, version 1. Make every store below from the start: once a version number goes up, an older app can no longer open the database, so a release that raises it can't be undone. Stores: `campaigns` (DM), `seats` (DM: party members and their last numbers), `fights` (DM), `monsters` (DM's own), `link` (player: character id, campaign, device key, courier state), `post` (DM: courier state for each seat). A fight and the messages it causes are written in one transaction.

**The live numbers.** Rebuild after `UI.changed`, send at most once a second and only if different:

| Sent | From |
| --- | --- |
| Name, class and level | `txt("PC Name")`, `txt("Class and Levels")` |
| HP | `val("HP Current")` (blank means full), `hpMax()`, `num("HP Temp")` |
| AC, speed | `acNow()`, `speedNow()` |
| Conditions, exhaustion, concentration | `S.x.cond`, `S.x.exh`, `S.x.conc` |
| Passive Perception, spell save DC | `passive("Perc")`, the fields `Spell save DC 1` and `2` |
| Slots, limited uses, hit dice, death saves, inspiration | `slots()`, and the fields the Play view uses |
| Initiative and proficiency | field `Initiative bonus`, `mods("init", "")`, field `Proficiency Bonus` |
| Saves, skills | the fields the Play view uses |
| Effects | `fxOn()`, without the one being concentrated on |
| Resistances and immunities | the same sources as `defenses()` |
| What the sheet is missing | maximum HP, AC, initiative bonus, class or level |
| The last changes it has applied (from 1d) | so a tile never shows a hit as both taken and waiting |

**Decided while building it**

- **A session that nobody ended ends by itself.** On the DM's side after 12 hours. On a player's device, when it is connected but the DM's screen has been gone for half an hour. If the DM ends a session without a connection, the app says so.
- **"Here" means heard from in the last 75 seconds.** A device says every 30 seconds that it is still there, while it is on screen. A locked phone therefore reads "Last seen 3 min ago" and keeps its numbers, which are still right.
- **If the relay has forgotten a campaign,** the DM's side asks for the host password once more and gives the relay the whole party again. Players keep their link and press **Try again**.
- **"Run a game" on a long press of the app's icon** waits for release 1, because it would show on every player's phone.

**Done when**

- Two sample sheets on two real devices show live on a third, over mobile data as well as wifi.
- Locking a phone, closing the app, and turning wifi off and on all recover without anyone doing anything.
- A second tab with the same character takes over, and the first says so.
- A sheet with no maximum HP says so on both screens.
- `npm test` passes, including the fault and attack tests against `relay/`.
- With the live part locked, the app looks and behaves exactly as version 1.4.

**The owner can try:** open the DM side on the Mac, join with his own phone, take damage on the phone and watch it on the Mac.

### 1d. One change, all the way there and back

This is where a mistake would hurt most, because it writes to real characters. So it comes before turns and monsters, not after them. Start with a single hit: typed on the Mac, answered on a phone, taken by a real sheet, shown on the Mac. Add the rest only when that survives the faults.

- Damage, healing, temporary HP and conditions, sent from a player's tile. One amount can go to several players at once **(agreed 30 December)**: each gets their own prompt. Built last, once single changes have passed their checks.
- Prompts on the player's side, one at a time, oldest first: **Take**, **Half**, **Change**.
- Applying a change: `weigh(parts)`, then `hpRun`, then store the result in the sheet in the same moment `hpRun` returns, before anything else is awaited. The part of `hurt()` that ends concentration and offers the save has to be shared, not copied.
- Push a waiting change through. Take back one that was sent. A change nobody has answered waits until the DM pushes it through **(agreed 30 December)**. It never goes through by itself.
- "While you were away": one list, the final HP shown, **Accept all**.
- **A way back for the player (agreed 30 December).** When a session starts, save a restore point named "Before the session", using the history the app already keeps. The last three are never trimmed. Nothing live is applied before it is saved. It has to put back `S.x` as well as the sheet.
- The messages are in the table under step 2.

**Decided while building it**

- **The rules for a change are in `src/post.js`,** for both sides, without a screen or a network. Storage and the sheet are handed to it. So the same code runs against thousands of made-up changes in Node and against the real `hpRun` in a browser.
- **The order that keeps a sheet right:** the sheet and the note about the change, saved together; then, in one write, the answer queued and the change taken off the waiting list; then the answer sent. A crash anywhere either asks again or finds the note.
- **Pushes and take-backs go through the same queue as answers.** Whichever is first counts. A push for something already answered does nothing.
- **Half** is half of the whole amount, rounded down, before resistances. **Change** is the final number and skips them.
- **Temporary HP:** pushing them through keeps whichever is larger. The player may take fewer, as the rules allow.
- **A change nobody answered on an old device** isn't asked again on a new one by itself, because the old one may have been handled at the table. The DM sees it marked, with **Send again**.
- **The DM's list shows the last 30 changes for each player,** and the sheet keeps the last 40, so whatever the list shows can be taken back. One that is still open never drops off. With 30 open, nothing more can be sent to that player until some are answered.
- **The list promises no total when one change alters another,** such as Petrified before a hit, and then it has no **Accept all** either.
- **A request to undo can be turned down** with **Leave it**. The player isn't told.
- **A character that is in no game saves as in version 1.4:** with two windows open, the last one to save wins. The rule below is only for characters in a game.
- **Two windows with one character:** the newest holds its place in `link.own`, and only that one may save the character. An older window reads the character again before it takes over. Outside a session, the window being used takes over by itself. During one, the player presses **Use it here**.
- **Who a change is from** is kept in `union`, never in the sheet.
- **The critical hit tick** shows only when a player is at 0 HP, because that is the only time it changes anything for them.

**Done when**

- The fault test runs against the real `hpRun` on both sample sheets, not only made-up numbers, and every sheet ends right.
- Locking the phone in the middle of a prompt, closing the app, and answering just as the DM pushes it through each end with the right HP on both screens.
- "Before the session" puts a sheet back exactly, and the exported PDF opens.

At the real test address on 30 December, with the DM and both players in browsers on the Mac: a hit, half, two hits while locked, push, take back, one amount to two players and the copy before the session all held (17 of 17), also with the records step 1c had left. A hit showed on the other device after about 0.3 s, and the answer came back after 0.1 to 0.2 s.

**The owner can try:** a pretend fight with his phone and tablet as two players, and Improved Initiative for the monsters. This is what 8 January looks like if nothing else is finished.

## Step 2: turns and monsters

- `src/fight.js`: takes a fight and an action, returns the next fight. No screen, no network, no clock. Turns point at a combatant's id.
- The players' copy of the fight is built from a list of allowed fields in one function. Test that function hardest.
- `src/monsters-2024.json`, made by `tools/monsters.mjs` from the official PDF. Until 30 December the plan was to take it from Open5e, but its files miss the resistances and vulnerabilities of 22 and 14 monsters and the condition immunities of 22, and about 25 texts are wrong. It is now only the second opinion: the script lists every difference, and each was looked at. Open5e is at [Open5e](https://github.com/open5e/open5e-api), folder `data/v2/wizards-of-the-coast/srd-2024`, files `Creature`, `CreatureAction`, `CreatureActionAttack` and `CreatureTrait`. The counts in the technical design come from commit `50dbe59`. XP comes from the challenge rating. All 423 attacks are read from their text, and damage that only counts sometimes ("if the attack roll had Advantage") is kept apart.
- **The credit the free rules require.** Add the exact statement from the legal page of SRD 5.2.1 to `THIRD-PARTY.txt` and to an About line in the app, and no other credit to Wizards. Copy it from the document itself, linked from [dndbeyond.com/srd](https://www.dndbeyond.com/srd).
- **Simple entries** for players without a sheet or who are absent: a name, AC, HP and initiative, filled from their last numbers if there are any. They come with the turn order, because they are only needed in a fight.
- The initiative prompt, and the session bar with whose turn it is, "You're next" and **End turn**.
- **Undo inside the fight** comes here, because a mistyped amount on a monster needs it: monsters, turns, conditions and the order, back by copies. In step 3 it also reaches players' sheets. Until then **Take it back** does that.
- **A fight doesn't need a session or the internet.** Without them, players' entries show their last numbers.
- **Copy the fight as text:** one button, always there. Everyone in order with HP, conditions and the round, ready to paste into notes or type into Improved Initiative. If the app itself is what broke, a backup file that only the app can open is no help.

**Messages.** Everything in the left column travels through the courier, so it arrives once and in order.

| Kind | From | Means |
| --- | --- | --- |
| `hit`, `heal`, `temp`, `cond`, `uncond` | DM | A change that waits for the player |
| `init` | DM | Initiative is wanted, for the fight it names. An `undo` takes the question back |
| `push` | DM | Apply that waiting change now, without asking |
| `undo` | DM | Take that change back, or drop it if it is still waiting |
| `say` | DM | Words for one player: the answer to a martial check |
| `took` | Player | What a change did, in amounts |
| `rolled` | Player | Their initiative, as a total: the app has added the bonus |
| `check` | Player | A martial check on a named monster |
| `endturn` | Player | Which fight and which round it was, so a late one ends nobody else's turn |
| `please` | Player | Asks the DM to undo something |

Two more are not kept, because only the newest matters: `card` (a player's live numbers) and `fight` (what players see of the fight, or `false` when there is none). A change is named by its `e` and `n` together, as in `"9f2c11ab-41"`.

**Done when**

- Thousands of made-up fights end with the right numbers, in any order of actions and undos.
- A search of everything sent to player devices finds no monster HP, AC, hidden name or gap in numbering.
- One DM and seven players in eight browsers get through a three-round fight.
- Players' devices don't download the DM files or the monsters.

**The owner can try:** replay a fight he has already run, alone, with simple entries for the players. Time a round. If it is slower than Improved Initiative, find out why before adding anything.

**Decided while building it**

- **Arrows move people in the turn order.** Dragging can come later: on a touch screen it gets in the way of scrolling.
- **The question for initiative is not a change to a sheet.** It is in no list, not in "While you were away", and nothing about it is saved with the character. It goes away when the DM types the number, takes that person out, or ends the fight.
- **A roll goes into the fight and into every copy that Undo keeps.** So going back past it doesn't lose it.
- **End turn that crosses with an undo** shows its button again after 8 seconds. The DM's page sends the fight at most once a second, so a turn taken back within that second never looks different to the player.
- **Whatever a player sends about the fight is saved in the same step as the courier's note that it arrived.** A page closed in between can't count it twice or lose it.
- **A stand-in for someone whose device is missing never touches their real sheet.** For a phone that dies in the middle of a fight, keep sending to the real entry: the DM's screen shows what they would have once everything is answered.
- **Monster initiative** is rolled once per kind by default, and someone added later joins its kind.
- **Damage that depends on something** ("if the attack roll had Advantage") is a tick beside the attack, and is ticked with advantage.
- `Live.FIGHTS` in `src/live.js` hides **New fight**, if fights turn out not to be ready for the release.
- **Next turn ends the turn that was on the DM's screen when it was pressed,** and does nothing for 0.9 seconds after a player ended their own. Without this, both ending the same turn skipped whoever came next.
- **A question for initiative that the player closed** stays as a line in their bar, and no longer holds up the hits behind it. An open turn order closes by itself when something has to be answered.
- **Ask for initiative** appears in the order when a player has no number and hasn't been asked, as in a fight set up before the session began.
- **New fight in an older window** opens the fight that is already going on, instead of replacing it.

## Step 3: checks, undo, fights ahead and backup

- Martial check, with "One rat" filled in at exactly 1 HP.
- Undo: put back the fight as it was before the last action, and send `undo` to any player whose sheet it had changed. Live numbers are not part of what is put back. In a fight, whatever is sent to a player is a step of its own or part of one. What was already taken back another way is not undone twice.
- Setting up a fight ahead of time and starting it later. The party is added when it is opened, so it matches who is there that night.
- Backup file: offered at the start of a session as well as the end, because the fight lives on one laptop. Save it, and open it on another laptop. It holds the party's names and last numbers, every fight and the owner's own monsters, and **no keys**. Opening it always makes a new campaign: players join again with a code and take their old places. Until 30 December the plan was to keep unanswered changes in it too. They are left out, and so are the steps for Undo, because a player may have taken a change after the file was saved, and sending it again would count it twice.
- Keep the screen on during a fight. Vibrate where the device can.
- **The new name:** Character Union Manager, short label **Union**, in the manifest, the page title and the start page. The address stays. Release it by itself a week after the first session **(agreed 30 December)**: a renamed icon on game night looks like a missing app.

**Done when** the whole-session test passes, including a reload in the middle of a prompt.

**There is no practice night.** The owner said on 30 December that he can't do one. It was the only time several real phones would have tried this together before the session, so two things take its place **(agreed 30 December)**:

1. **The owner alone,** on 2 January, at the test address: one fight with his Mac, an Android phone and a Windows PC, about 40 minutes. An iPad and an iPhone if he can borrow them.
2. **Everyone from home,** after the release and before the session: each player joins once, and the owner sends them 1 damage and takes it back.

What neither can show is seven real phones at once in one room. Until 3 January that has only been tested with browsers on one computer, so Improved Initiative stays open as the backup.

## Getting the party ready

Seven people installing, opening a sheet and joining for the first time at the table would cost the start of the session. Do it before.

| By | Who | What |
| --- | --- | --- |
| 2 January | Owner | Ask each player: which device, is the app installed, does their own sheet open in it with HP and AC filled in? Anyone who can't gets a simple entry |
| Saturday 2 January, 3 pm | Owner, alone | One fight at the test address with three devices, about 40 minutes |
| That evening, by 8 pm, once it has held | Claude Code | Release 1.5, with his OK |
| With that release | Claude Code | **A step-by-step guide with pictures,** asked for by the owner on 30 December: starting a game from beginning to end, once as the DM and once as a player. Make it when the build is final, so the pictures match what people see. Invented names only |
| Between that release and the session | Everyone | **Join from home.** The owner opens the join panel for half an hour, and each player joins once. He sends each of them 1 damage and takes it back. A tile that shows the right numbers afterwards means that player is ready. Anyone who can't join gets a simple entry. Each exports their PDF as a backup |
| Sunday 3 January, noon | Everyone | Open the app. It reconnects by itself |

## Dates that decide

| When | Decide |
| --- | --- |
| The owner's try, Saturday 2 January | **Go** if every sheet was right at the end, a locked phone came back by itself, and nothing was lost. Otherwise fix and repeat it, or fall back one row in the first table. **If it hasn't held by 8 pm, Sunday runs on Improved Initiative** and the release comes later |
| After that try | Fixes only, each with a check that failed before the fix |
| 3 January, and any game day | Push nothing to `main`: a relay update cuts every connection, and an app update asks players to restart |
| The week after | Ten minutes on what slowed the table down, and the problem reports. Then choose what comes next |

**Releases 2 and 3 are a list of wishes, not a plan.** They were chosen before anyone had played with this. After each session, pick the two or three things that would have helped most that night, and release those.

## If a release goes wrong

- **App:** revert the commit, give it a new version number, build, test, push `main`. Devices take it as an update.
- **Relay:** in Cloudflare, the Worker's **Deployments**, the three dots on the last good version, **Rollback**. It keeps the list of devices.
- **On the night:** press **Copy the fight as text**, carry on in Improved Initiative or on paper, and players use their own sheets. Look into it afterwards.
- **A sheet went wrong:** "Before the session" puts it back.

## Guidance checked, and where this plan differs

Checked on 29 December 2026 against Cloudflare's [rules for Durable Objects](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/), OWASP's [WebSocket security cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet) and Anthropic's [Claude Code best practices](https://code.claude.com/docs/en/best-practices). Different on purpose:

| Usual advice | Here | Why |
| --- | --- | --- |
| Turn on all logs and traces | Only the relay's own lines | The automatic ones record addresses that name the room |
| About 100 messages a minute for each connection | Bursts of 1,000, then 60 a second, once let in | A returning device is sent everything it missed at once |
| Check a login again every 30 minutes | At every connection, and removal is instant | A check in the middle of a fight could drop a player |
| Close silent strangers on a timer | Close them when their place is needed | A timer would wake the relay. They receive nothing, and only ten fit |
| Cloudflare's own test plugin, TypeScript | Our own checks with real connections, plain JavaScript | They test the whole path, and the project has no TypeScript |
| Checks run by GitHub | `tools/guard.mjs` before every commit and push | The full checks need private character sheets |

## What the owner decided on 30 December

| Question | Decision |
| --- | --- |
| A player hasn't answered a hit by the end of the next turn | It waits until the DM pushes it through |
| The new name | A week after the first session |
| The Claude version during these ten days | Stays at 1.4 until after 8 January, except for anything that could lose data |
| "Before the session" | Yes, for the last three sessions |
| One amount to several players at once | Yes, in step 1d, built last |
| A monster at 0 HP | Players see nothing until the DM presses a button. Until then its turn still comes round, because a skipped turn would give it away. After that it reads "Down" and is skipped |
| Whose turn it is, for monsters | Players always read "The DM is up", whichever monster acts, so a hidden one doesn't stand out. The names stay in the turn order. It isn't airtight: the technical design says when a player could guess |
| The practice night | He can't do one. He tries a fight alone on 2 January, and every player joins once from home before the session. Improved Initiative stays ready |

Nothing is waiting for him.

## Easy to get wrong

- **`sw.js` downloads every file in `docs/` to every device,** except those named in `DMF` in `tools/build.mjs`. They are fetched when the DM side is first opened. Add `fight.js` and the monsters to that list.
- **`vendor/` is copied into all three versions,** except the DM library, which `common()` in the build leaves out of the other two.
- **`dm.html` shares files with the player side.** Those files expect the player's page. Check what each one touches when it loads before adding it.
- **An update must not reload the page during a session.** `Pwa.hold()` on the player's side and `G.live` on the DM's stop it. `test/live-update.mjs` checks both.
- **A message can go into a dead connection without an error.** So each time the relay says who is here, the DM's screen greets everyone with `view`, and that makes each device resend its `card`. Three faults like this turned up in 1c. The courier does the same job for changes.
- **Results of live changes are the one exception to keeping live data out of `S.x`.** They have to be saved in the same write as the HP. The last 40 stay in `S.x.live`, amounts only and no names, even after the DM has confirmed them: if a player goes back to an older copy, they are how the sheet knows whether a hit is still in it, and so whether an undo has anything to give back. Leave them out of the exported PDF (`makePdf` in `core.js`) and of problem reports.
- **Anything that writes a character must wait for `Party.keepSheet`.** It is wrapped around `Store.put` for `chars`. Two faults were found there: a window that had just lost its place took it back with a late automatic save, and a save slipped in while the sheet was still being opened again.
- **A save that didn't happen must say so.** `Store.put` throws if the character was opened again in the meantime. When it returned quietly instead, a hit was reported as taken and was on nobody's sheet.
- **A character that leaves a game and comes back** still has notes of what it took. `view` carries the name of the DM's record (`e`), and the device answers once more for that record only. What another DM's game did is never sent.
- **A tap must act on what was on the screen,** not on what is waiting by the time it is handled. `Party.at` is what was drawn last.
- **Wake lock and vibration need a tap first** on some devices.
- **Names come from other people's devices.** Always put them through `esc()`, or let Preact do it.
