# Character Union Manager: technical design

Written 29 December 2026. This is the working copy: change it here when a decision changes. The steps, with the details left open here, are in the [build plan](build-plan.md). "You" is the owner of the app, who also runs a campaign. "I" and "me" are Claude.

## In short

The app stays a free, static site on GitHub. A small new service, the **relay**, passes messages between your laptop and the players’ devices during a session. It runs free on Cloudflare, in an account you own.

This answers the four questions the [design brief](brief.md) left for this document:

| Question | Answer |
| --- | --- |
| Which free service carries the live changes, and is it big enough? | Cloudflare Durable Objects. A four-hour session with eight devices should use about 15% of the free daily running time at most, and far less of the other limits |
| Which monster books can go in a public app? | The 2024 and 2014 free rules now. Tome of Beasts and Creature Codex later, under the licence they were released with |
| What if a sheet is busy recalculating when your change arrives? | The prompt shows at once. The sum is then done inside the sheet’s engine, which only does one thing at a time |
| How does everyone recover after the wifi drops? | Each device keeps what it sent until the other end has saved it. Changes are counted, so none is lost, repeated or done out of order |

Three rules hold the design together:

1. **Each thing has one owner.** The player’s device owns the character. Your laptop owns the fight. The relay passes messages on and keeps none of them.
2. **Changes are sent as amounts.** “Minus 12” can’t overwrite a potion the player drank a second earlier.
3. **The PDF’s own code is not touched.** A change from you goes through the same engine as one the player makes, so export to the original PDF keeps working.

I tested the riskiest part with a working trial: one simulated DM and eight players, with about 800 crashes and lost connections forced on them. All 6,400 changes ended up right on every sheet.

## What the review changed

On 29 December I checked every decision here against the app’s real code, small experiments and the official documentation. The overall shape holds. Ten things changed, and the QR code moved to release 2.

| Decision | First version | Now | Why |
| --- | --- | --- | --- |
| Who keeps unsent changes | The relay stores them | The two ends keep them; the relay stores nothing about the game | Simpler, more private, and nothing to clean up |
| Order of changes | Not covered | Each change is counted and done in order | Without it, changes arrived out of order in all five test runs |
| Working out damage | In the app, one at a time in a queue | Inside the sheet’s engine, in one step | Before version 1.4, two hits at once lost one: 5 and 7 from 20 HP left 13, not 8 |
| One damage type per hit | Yes | Several parts per hit | 147 of the 423 monster attacks in the 2024 rules roll two or more kinds |
| Damage at 0 HP | Not covered | Adds a failed death save | The sheet didn’t do this before version 1.4 |
| Undo in a fight | Each action knows how to reverse itself | A copy of the fight before each action | One undo that works for everything; a copy of a 30-creature fight is 10 KB |
| Drawing the DM screen | Same way as the sheet | A small drawing library, 5 KB | Redrawing under your finger loses taps: 0 of 60 counted in a stress test, against 60 of 60 |
| The DM side’s own icon | A second app inside the first | One app that opens on the side you last used | Browsers handle an app inside an app badly |
| Two tabs, or a second device | Not covered | The newest one takes over and the other says so | Two copies would both apply each change |
| Reading monster attacks | From their text | From the data’s own attack fields, checked against the text | 390 of 423 attacks have them, and all but one match |

**Kept after checking:** Cloudflare, the DM’s laptop as the owner of the fight, amounts instead of totals, live numbers worked out on each player’s device, an allowed list for what players see, and staying on GitHub Pages. Moving the site would leave behind every character already saved on people’s devices.

## How the parts fit together

Today the app is only files from GitHub and a character on each device. Three things are new: a live part in the player’s app, the DM side, and the relay between them.

![Sheets and fights stay on people’s own devices; the relay only passes messages](img/parts.png)

- **The DM side never runs the rules engine for players.** Each player’s device works out its own numbers and sends the results, so the DM screen stays light and always agrees with the sheet.
- **Players’ devices never talk to each other.** The relay only accepts messages between a player and the DM. What players see of each other comes from the DM’s laptop.
- **Without the relay, everything still works alone.** The sheet and the fight each run on their own device, as now.

## The live connection

I recommend Cloudflare. We can write the exact rules for who sees what, it waits idle at no cost, and it deploys straight from your GitHub repository. None of the other three does all of that.

| Option | Free limits | Good | Bad |
| --- | --- | --- | --- |
| **Cloudflare Durable Objects** (recommended) | [100,000 requests and 100,000 saved rows a day](https://developers.cloudflare.com/durable-objects/platform/pricing/) | We write the rules, so a player’s device can never ask for monster HP. Nothing about the game has to be stored | A small service of our own to look after. The trial is 28 lines |
| Firebase Realtime Database | [100 devices at once](https://firebase.google.com/docs/database/usage/limits) | Little to build | Needs Google’s library in the app, stores the game’s messages, and its access rules are harder to check |
| Supabase Realtime | [200 devices at once, 2 million messages](https://supabase.com/docs/guides/realtime/pricing) | Little to build | [Free projects pause after a week without use](https://supabase.com/pricing), which could catch you on game night |
| Direct between devices (WebRTC) | None needed | Nothing passes through a service | Still needs a service to introduce the devices, and seven direct links to keep alive |
| Your laptop as the server | None needed | No service at all | Browsers won’t let a secure web page connect to a plain address on your home network |

### How much of the free limit a session uses

This assumes four hours, eight devices and ten messages a minute from each, counting confirmations. That is about 19,000 messages.

| Daily limit | Estimate for one session | Share |
| --- | --- | --- |
| 100,000 requests (20 messages count as one) | About 1,100, including reconnections | 1% |
| 100,000 saved rows | Fewer than 50, only when a device first joins | Almost none |
| 13,000 GB-seconds of running time | About 1,800 if it never sleeps | 14% |

If a limit is ever reached, live updates stop until it resets at 10:30 am Adelaide time (9:30 am in winter). Sheets and the fight carry on without them.

### What the trial showed

There have been two trials, both running on my side rather than on Cloudflare’s network. The first proved the idea but only tested tidy drop-outs. The second tried to break it.

One simulated DM sent hits, healing and temporary HP to eight players. Meanwhile devices dropped out, connections went dead without saying so, and every device crashed at random, including halfway through a save.

- **Ten runs, 6,400 changes, about 800 faults.** Every sheet ended on exactly the right HP, and the DM’s record added up to the same number.
- **Catching up took 0.4 to 2.1 seconds** once the faults stopped.
- **The relay saved 19 rows per run,** all of them for letting devices in. None were about the game.
- **Two mistakes showed up and were fixed.** Without counting, changes arrived out of order. And sending everything again too eagerly swamped the relay, so a device now repeats itself only when nothing has been confirmed for a moment.
- From the first trial: a stranger could not pose as the DM or as someone’s device, and a player could not reach another player.

It has not been tried over a real phone connection yet. That is the first thing to test once your Cloudflare account exists.

## How a change travels

There are two kinds of message, and they are treated differently.

- **Changes** must arrive exactly once and in order: damage, healing, conditions, answers, checks, and End turn. Each device counts what it sends to each other device, and keeps it until the other end has saved it.
- **Pictures of now** only matter if they are the newest: a player’s live numbers, and the turn order. A new one replaces the old one, so a missed one does no harm.

![Each end keeps a change until the other end has saved it](img/change.png)

The step in blue is what makes this safe. If the phone dies just before that save, the prompt is still waiting on the phone. If it dies just after, the sheet itself remembers that 41 took 12, so it can’t be applied again and the answer still goes out.

| If this happens | Then |
| --- | --- |
| Change 41 arrives twice | The count says 41 is done. The phone only repeats “got 41” |
| Change 42 arrives before 41 | The phone waits for 41, so an undo can never overtake the hit it undoes |
| You push it through as the player taps **Take 12** | Both are about change 41, so whichever comes first counts and the other is ignored |
| The player changes their own HP at the same moment | The sheet’s engine does one after the other |
| The player chooses **Half** or **Change** | The answer says what was really taken, and that is what your fight records |
| You undo a hit the player hasn’t answered yet | The prompt closes, and nothing is taken |

A change looks like this on the wire:

```json
{ "k": "do", "to": "d7Qk", "e": "9f2c11ab", "n": 41, "o": 41,
  "b": { "t": "hit", "by": "Giant Spider", "parts": [ { "n": 7, "type": "piercing" }, { "n": 7, "type": "poison" } ] } }
{ "k": "ok", "to": "dm", "e": "9f2c11ab", "n": 41 }
{ "k": "do", "to": "dm", "e": "c7b004e2", "n": 18, "o": 18,
  "b": { "t": "took", "re": "9f2c11ab-41", "hp": -9, "temp": -5, "ended": "Bless" } }
```

- `n` is the count, and `o` is the oldest one not confirmed yet, which tells the other end where to carry on after a gap.
- `e` changes if a device’s records are ever restored from a backup, so old counts can’t be mistaken for new ones.
- A hit can have several parts. Resistance is worked out for each, and the total asks for one concentration save.

The answer lists what changed, in amounts, and undo gives those amounts back. Temporary HP is the exception, because it doesn’t add up: if the player has gained a new pool since, they keep whichever is larger.

## What is stored where

| Where | What | How long |
| --- | --- | --- |
| Player’s device, in the sheet | The sheet, as now. New: what each of the last 40 live changes did, in amounts and without names. It is left out of the exported PDF and of problem reports | Until 40 newer ones have come |
| Player’s device, kept separately | Which campaign each character belongs to, this device’s own key, and messages waiting to go out or be answered | Until they leave the campaign |
| DM’s laptop | Campaigns, the party list, encounters, your own monsters, the current fight and its last 100 steps, each player’s last known numbers, and messages waiting to go out | Until you delete them |
| A backup file on the DM’s laptop | The party’s names and last numbers, every fight, and your own monsters. No keys, no unanswered changes and no steps for Undo. Offered at the start and end of each session | Until you delete it |
| Relay | The list of approved devices: a scrambled copy of each key, and no names | Until you remove the device or delete the campaign |
| GitHub | The app’s files and the free monster data | Public |

Everything new goes in its own database in the browser, apart from the one that holds characters. Work on campaigns can’t damage a character, even on a laptop that holds both.

**Don’t DM from a Safari tab.** Safari [deletes what a website has saved after seven days of Safari use without a visit](https://webkit.org/tracking-prevention/), and that would include your campaigns. Use Chrome or Edge on your Mac, installed or in a tab. The app will warn you if you open the DM side in Safari, and the backup file covers the rest.

### The player’s live numbers

This is the only part of the sheet that leaves the player’s device in release 1. It is about 1 KB, sent when something changes and at most once a second.

| Group | Contents |
| --- | --- |
| Who | Name, class and level, colour |
| Always on your screen | HP, maximum and temporary HP; AC with effects; conditions and exhaustion; concentration; passive Perception; spell save DC |
| One tap away | Spell slots, limited uses, hit dice, death saves, inspiration, saves, skills, speed |
| For working things out | Initiative bonus and advantage, proficiency bonus, Dexterity for ties, resistances and immunities |

Inventory, gold and the read-only whole sheet follow in later releases. Session notes are never sent.

### The fight

| Part | Holds |
| --- | --- |
| Fight | Name, round, and whose turn |
| Combatant | Name, kind (player, monster, ally or simple entry), side, initiative, tie-breaker, hidden or shown |
| Monster in a fight | Which stat block, HP, maximum and temporary HP, conditions, spent uses, your private note |
| Effect | Name, who it is on, who caused it, and when it ends |
| Earlier steps | A copy of the fight before each of the last 100 actions, for undo |
| Log | What happened and when, in plain words |

Players’ live numbers are kept beside the fight, not in it. An undo can’t wind back something a player did in the meantime.

Turns point at a combatant’s id, not at a row number. Adding, hiding or moving someone in the middle of a round can’t skip a turn or repeat one.

## The player side

The sheet already knows how to take damage, heal, and add conditions and effects. The live part uses the same code, so a hit from you behaves exactly like one the player types in.

Version 1.4 split that code in two: one part works out what a hit comes to, and one applies it. A question on the player’s screen can’t hold up a change you push through.

| You send | What runs on their device | New work |
| --- | --- | --- |
| Damage | Resistances for each part, then temporary HP, then HP, then one concentration save | Send the exact amounts back. The split and several damage types in one hit are done |
| Half damage | Halves the original roll first, then applies resistance, as the rules order it | Works from your number, not from the reduced one on the button |
| Damage at 0 HP | One failed death save, or two from a critical hit. Death if the damage is as high as their maximum HP | Done in version 1.4 |
| Healing | Up to the maximum, and clears death saves | Temporary HP from you |
| Condition or effect | The conditions list and the effects that exist now | Who caused it, and when it ends |
| Roll initiative, a check or a save | A prompt for the die, or for the total; the app adds the bonus from the sheet. A save that fails by itself, as when Paralyzed, says why | The prompt |
| Undo | Gives the amounts back | Done in version 1.4 |

### When the sheet is busy

The sheet’s engine does one thing at a time, and that is useful. Since version 1.4 the sum is done inside it, so two changes that overlap both count. For a change from you:

1. The prompt appears straight away, even while the sheet is working.
2. **Take 12** asks the engine to take 12 from whatever the HP is when its turn comes.
3. The new HP and the record that this change is done are saved together.
4. The answer goes out.

Before that, 5 and 7 damage at the same moment from 20 HP left 13. Now it leaves 8, even with someone typing in the HP box. A hit takes about 10 milliseconds on my machine.

Prompts come one at a time, oldest first, and wait while the player is in the middle of a level up.

Version 1.4 also changed saving. Saves run strictly one after another, and each takes the HP and the record at the same instant. When I slowed the old way down on purpose, 51 of 130 saves held one without the other. Now none do.

### The session bar

While a session is running, one bar sits under the character’s numbers. It shows whose turn it is, and opens the **Fight** screen, the turn order, **Martial check** and **End turn**. Outside a session it isn’t there, and the app is the same as today.

The bar stays at the top when the page is scrolled, under the hit points where those stay too, so **End turn** is always in reach. On a phone held sideways the hit points scroll away to make room.

The bar is drawn separately from the sheet. The sheet also waits to redraw while a finger is down, so a live update can’t swallow a tap.

If an app update arrives during a session, it waits until the session ends. Today the app can reload by itself when another window takes an update.

### The Fight screen

Added on 1 January 2027, at the owner’s request. One screen with everything a player needs on their turn: who it is for, attacks, spells, bonus actions, reactions, features with limited uses, hit points, and **End turn** always in reach. It shows the sheet’s own cards, so a roll there is the same roll as anywhere else. Nobody has to use it: saying it aloud still works, and the DM can enter it (see “What players do”).

1. Tap who it is for. That stays for the next attack. If only one enemy is left, no tap is needed.
2. Roll in the app, or roll real dice and use **Type in what you rolled**.
3. **Send to DM.** It waits for the DM, and the screen says whether it was used.

- **On a phone,** the players’ own side is folded away behind **Your side**, so that the enemies and the first attack fit on one screen. It opens by itself for healing, and names whoever is ticked while it is folded.
- **On a phone, Actions reads Fight** during a fight and leads here, because a roll on the Actions screen never reaches the DM. Whoever is on Actions when a fight is on is brought here, unless they are typing or have something open. While the sheet is being edited it stays Actions.
- **On a phone, several of a kind share their name:** Goblin 1 2 3, in the order of their numbers. With nine enemies that keeps the first attack on the screen. Once something is sent, the dice result makes room for the next attack.
- Healing or temporary HP for yourself goes straight onto your own sheet. For anyone else it goes to the DM first.
- Questions from the DM open over this screen, and never on top of an amount that is being typed.
- **Spells with two amounts.** Toll the Dead does a d8 to someone unhurt and a d12 to someone who has lost hit points. The player can’t know which, so both are rolled and sent, and the DM’s page picks the right one for each target. The sheets write it as “(d8 if at full HP)”; the number of dice is the same for both. Other wordings are not recognised yet, and are rolled as they always were.
- The record of recent taps, which goes into a problem report, says only “in the fight” here, so no name gets into it.

### Keeping the screen on

During a fight the app asks the device to keep its screen on. On iPhones, home screen apps can do this [from iOS 18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes.md). On older ones, the app suggests a longer Auto-Lock time for the evening. A browser lets go of the screen whenever the page is hidden, so the app asks again each time it is back. If the laptop is gone, or nobody has touched the DM’s page for an hour, the screen may go off again.

“You’re next” changes the bar’s colour and wording, and vibrates on Android. So do “Your turn” and anything that needs an answer. iPhones don’t let web apps vibrate.

## The DM side

The fight is one small record. Every action takes the current fight and returns the next one, and the screen is drawn from the result.

### One place for the rules of a fight

Turn order, damage and timers live in one file that has no screen code in it. Tests can then play thousands of made-up fights through it in seconds, and the DM screen only has to show the outcome.

**Undo is a copy, not a calculation.** The fight as it was before each action is kept for 100 steps, about 1 MB for a big fight. Undo puts the last copy back. The first version had every action work out its own reverse, which is a new chance for a mistake with every feature added.

Players’ sheets are the exception, because they aren’t part of that record. So each step also remembers which changes it sent to whom. Undo puts the copy back and sends an undo for each of those, saved together, and the button says all of it first: “Undo: 12 to Wren, 6 to Goblin 2”. Something sent to players alone is a step too. A change that was already taken back another way comes off its step, so nothing is given back twice. If a player joined again before answering, nobody can know whether the old device took the hit, so the page asks you to look at their hit points instead of telling you to correct them. If a step had reached a sheet and no session is running, nothing is undone and the page says so.

| Action | What it does |
| --- | --- |
| Next turn | Moves to the next combatant, adds a round at the end, ends timers that are due |
| Damage or heal a monster | Applies its resistances and immunities to each part, temporary HP first |
| Damage or heal a player | Sends a change, shows it as waiting, and records the player’s answer |
| Add, remove, hide or move someone | Changes the order; the turn stays with whoever has it |
| Martial check | Shows you the total beside the real HP; your wording goes to that player only |
| Ask for a check or a save | Asks one player, several or everyone; shows who passed |
| What a player did | Waits for you, then hurts or heals whoever it was for, in one step |

The fight is saved to your laptop after every action. If the page reloads or the laptop sleeps, it opens on the same turn.

### Drawing the screen

The sheet redraws a whole view at a time. That is fine for one person, but your screen gets updates from seven others while you click. In a stress test with ten updates a second, that way lost all 60 of 60 taps, because the button was replaced between press and release.

So the DM screens use [Preact](https://preactjs.com) with a small add-on called htm. Together they are 5 KB compressed, free to use, need no build step, and only change what is different. The same test counted 60 of 60. The player side keeps its current drawing code.

**What arrives must not catch a click or a key that was meant for something else.** A martial check pushes the fight down when it appears, and lets it move up again when it is answered. So a click in the first half second after one appears doesn’t count, and neither does the second half of a double click on an answer. If a field goes away while you type in it, the rest of the word doesn’t run the shortcut keys.

### One DM screen at a time

If the DM side is opened in a second tab, the new one takes over and the old one shows “Opened somewhere else”. Two running at once would each think they own the fight.

### Turn order

- Highest initiative first, then the higher Dexterity, then the order you put them in with the arrows. A player's device sends only the initiative bonus, so theirs is worked out from that.
- Late arrivals slot in by their number and act this round only if their place hasn’t passed.
- When a turn starts, the player after it gets **You’re next**. Hidden monsters are skipped when working out who that is, so nobody is told a hidden one exists.

### Attacks on the DM’s page

- **Whoever an attack misses is sent nothing.** The page compares the roll with each target’s Armor Class. The DM can tick **It hits them anyway**, for that one roll. Without a roll in the app, or without a known Armor Class, everyone ticked is hit, because the DM’s own dice decided.
- **The panel stays open** after an attack, with the same targets and without the numbers, so a second press sends nothing by mistake. It says what was sent. A breath or another saving throw closes it, and always starts with nobody ticked.
- What a monster may do in one turn (its Multiattack) is written above its attacks.
- On a wide screen the turn order stays in view and scrolls by itself to whoever’s turn it is, once for each turn. **Start the fight** stays in view under a long list.
- The keys **N**, **U**, **D** and **/** are shown beside what they do, on a computer with a mouse.
- The edge of every box to type in has a contrast of at least 3 to 1 with what is around it.

### What players are sent

The laptop builds a separate, smaller copy of the fight for players. It is made from a short list of allowed fields, rather than by removing secret ones.

| Field | Players | Monsters | Allies |
| --- | --- | --- | --- |
| Name and place in the order | Yes | Yes, unless hidden | Yes |
| HP and conditions | Exact | Never, only “Down” once you say so | A rough word for HP; conditions by name |
| Initiative number, AC, stat block, notes | No | Never | Never |

At 0 HP other players see **Down**, not the death save count.

An ally’s word is worked out on your laptop: Unhurt, Hurt, Bloodied at half HP or less, Nearly down, or Down. You can type your own instead. Only the word is sent, never the number behind it.

**Hidden monsters can give themselves away** in ways a list of fields doesn’t catch. These are handled too:

- Numbering: players would notice Goblin 1, 2 and 4. So a monster gets its number when it is first shown, on both screens, and until then yours says “hidden”.
- Turns: players read “The DM is up” on every monster’s turn, hidden or not (decided 30 December). The names are still in the turn order. **This isn’t airtight:** when a hidden monster acts between two players and no monster they can see stands there, “The DM is up” appears where the order shows nobody. The DM can be up for other reasons, but a sharp player may guess.
- Falling: a monster at 0 HP looks the same to players, and keeps its place, until you press **Tell the players it’s down** (decided 30 December).
- Timing: players’ copy goes out only when something in it has changed, so damage to a monster sends nothing.
- Damage: a hit from someone hidden arrives as “Something hits you”.

### Martial check

1. The player presses **Check** beside a monster in the turn order, and types what the d20 shows or rolls in the app. Their device sends the die and the proficiency bonus.
2. Your screen shows the total, the monster’s HP, and buttons for Unhurt, Hurt, Bloodied, Nearly down and your own words. Bloodied is marked for you at half HP or less.
3. At exactly 1 HP the answer is already filled in as **“One rat”**.
4. Your answer goes to that one device, and the relay keeps no copy.

A check never touches a sheet. Like the question for initiative, it is in no list and not in “While you were away”. Each player can have one open. Asking again replaces it in the same place, and what you had started to type stays. If you have scrolled down, the bar at the top says that a check waits. The answer never pushes aside a hit the player is working out. A check on something hidden, gone or in another fight gets the same “no answer” as one on nothing at all, so it can’t be used to look for hidden monsters. Checks are kept beside the fight and not in the copies for Undo, so an answered one doesn’t come back.

### Asking players to roll

- **Initiative, at any time.** Someone who joins late has a button in the turn order: **Add Wren to the fight**. It puts them in and asks for their initiative in one press. Someone who closed the question, or has a number already, can be asked again. The old number counts until the new one comes.
- **Ask for a check** covers the 18 skills, the six saves and the six plain ability checks, for one player, several or everyone. A DC is optional. It never leaves the DM’s page, so the player only hears what to roll.
- Answers arrive as totals, and the page marks who passes. Anyone can be asked again, and an open question can be taken back. It is there again after a reload on either side.
- These questions are kept beside the fight, like martial checks. Undo neither loses an answer nor brings a question back.

### What players do

A player’s message says who, how much, and with what. It changes nothing by itself. The DM’s page shows it against the real numbers: whether the roll beats the Armor Class, what resistances leave, and which of two amounts applies. Each target gets **All**, **Half** or **None**, and for a save the page can roll for the monsters. **Deal it** is one step, so one Undo takes all of it back.

- A player can only mean someone they can see. Something hidden gets the same answer as something that isn’t there.
- A player can have a handful waiting. More than that is refused, so a broken device can’t fill the screen. A refusal is sent by itself. Until 1 January 2027 each one sent everything that device hadn’t confirmed all over again, and a device that confirmed nothing could get the DM’s page closed by the relay for half a minute.
- Healing another player still ends as a question on that player’s own sheet.

**When they say it aloud instead,** the panel **What Wren does** is at the top on that player’s turn: tick who it is for, type the amount, press Enter. Their attacks are buttons that fill in the damage type. What was ticked stays for the next attack. The same panel is there, folded, for anyone out of turn.

### Where damage comes from

Whoever’s turn it is stands first and is chosen already. Beside it are buttons for everyone else (someone hidden is only ever **Something**), **A spell effect**, **The environment**, and whatever was typed earlier in this fight. A choice counts for one hit and then goes back, so a reaction or a wall of fire in the middle of a monster’s turn doesn’t stay on the next hit.

### Fights set up ahead

**Keep it for later** puts a fight away with its monsters and without the party. The party is added when it is opened, so it matches who is there that night. A fight holds 60. If a very big one doesn’t fit together with the party, the page says who was left out.

### The backup file

A text file with one campaign: its name, the party’s names and last numbers, every fight, and your own monsters. It holds no keys, so whoever finds it can’t get into the game. Players who have left the campaign aren’t in it. Unanswered changes, open questions and the steps for Undo are left out, because a player may have answered after the file was saved, and sending again would count a hit twice.

Opening one always makes a new campaign and changes nothing that is there. The file is treated like a message from a stranger: every part is checked for its kind, shape and size, and what can’t be read is left out and counted. Each player then leaves the old campaign on their device, joins with a code, and you let them in to their old place.

## Joining, trust and privacy

### Joining, once per device

1. You press **Start session**, then **Let people join**. Your laptop shows a six-character code.
2. The player opens the app, picks their character, taps **Join** and types the code.
3. Their device makes its own secret key and knocks. You see the character and device, and choose which seat it takes: a new party member, or someone already in the party who has changed device.
4. From then on the device reconnects by itself with its key. The code is not needed again.

The code is the name of a temporary waiting room that only exists while your join panel is open. When you close the panel the code means nothing, so there is no list of codes to store or clean up. It leaves out letters that look alike, such as O and 0.

**One seat, one device.** If someone opens the same character on a second device or in a second tab, the newest takes over. The other shows “Opened somewhere else” and stops applying changes.

**The QR code moves to release 2.** On an iPhone, the camera opens a link in Safari, which can’t see the character saved in the home screen app. So the typed code has to work well first, and on the night a QR code would send some people to the wrong place.

### Who can do what

| Someone tries to | What stops them |
| --- | --- |
| Join with a code they overheard | You approve each device, and the code stops working when you close the panel |
| Peek at monster HP from a player’s device | It is never sent, so there is nothing to find |
| Pretend to be you or another player | Each device has a random 128-bit key. The relay stores only a scrambled copy, and stamps the sender on every message itself |
| Fake a message from the relay, such as “everyone left” | The relay passes on only three kinds of message between devices, and writes the rest itself |
| Flood the relay, or send it rubbish | That one connection is closed and nobody else notices. At most ten strangers fit at once, the one who has been there longest makes way, and nothing about them is saved |
| Change another player’s sheet | The relay only delivers a player’s messages to the DM |
| Run their own campaigns on your relay | Starting one needs a host password, which you set once in Cloudflare and share with any other DM. After ten wrong tries a guesser is slowed to about one a second, which is hopeless against 20 random characters |
| Use up your free limits | Nothing completely. Someone who finds the relay’s address could knock often enough to use up a day’s allowance. Sheets and fights then carry on without live updates |
| Put code in a character’s name | Names are always shown as plain text, and the page blocks scripts that aren’t part of the app |

### Privacy

- Names, numbers, conditions and the wording of prompts pass through the relay while a session is on. It doesn’t save or log any of them. Its log holds only counts and reasons, such as “closed, too fast”.
- As the owner of the Cloudflare account you could change the relay to read what passes through. So the app tells players that the DM can see their numbers while they are connected.
- Connections are encrypted between each device and Cloudflare.
- A player can leave a campaign at any time, and you can remove a device at any time. Both take effect at once.
- Your players’ names, monsters and notes never go into the GitHub repository, which is public. The repository already leaves out PDFs, and I’ll add campaign files to that list.

## Dropped connections

Phones drop out all the time: every time one locks, its connection closes. The design treats that as normal, not as an error.

### Noticing and coming back

- Each device checks its connection every 20 seconds. Without a reply in 10 seconds, it reconnects.
- It tries again after half a second, then 1, 2, 4 and at most 8 seconds. Unlocking the phone or getting signal back tries at once.
- When a device appears, everyone who has something unconfirmed for it sends it again, in order. It also gets the newest turn order.
- After that, a device repeats itself only if nothing has been confirmed for a few seconds. Repeating more eagerly swamped the relay in the trial.
- Each player’s device also tells yours that it is still there. A locked phone can leave a dead connection that still looks open, and this is how you see how long someone has really been gone.

### What happens in each case

| Case | During | Afterwards |
| --- | --- | --- |
| A phone locks or loses signal | Their sheet works. Your changes wait on your laptop | They get one list of what happened, with **Accept all** |
| A phone dies | You carry on with their real entry. Each change waits for their sheet, and your screen shows what they would have once it is in | When they return, the same list appears on their sheet |
| Your laptop sleeps or reloads | Players keep their sheets and see that you’re away. What they do waits on their devices | The fight opens on the same turn, and their answers arrive |
| The wifi fails for everyone | Each device carries on alone. You mark people’s changes yourself | Everything unsent goes out by itself when the wifi is back |
| The relay is down or over its limit | Same as the wifi failing | Same, with a message saying it isn’t your wifi |
| The session ends before a player returns | Your laptop keeps their unanswered changes | They are offered at the next session |
| Your laptop breaks | The fight stops, because it lives there. You carry on from Improved Initiative or paper, and players use their own sheets | You open the backup file from the start of the session on another laptop. The fight itself is lost, unless you had copied it as text |
| The app itself breaks | **Copy the fight as text** gives you the order, HP, conditions and round to carry on with elsewhere | The problem is found from the reports |

If a player changed their HP while they were away, both changes count. Being hit for 12 and drinking a potion for 7 ends 5 lower, in either order.

Order does matter at the two ends of the scale: at 0 HP, and at the maximum. From 10 HP, hit then potion ends on 7, but potion then hit ends on 5. The app can’t know which came first at the table, so the list always shows the final HP for the player to check and correct.

## Monsters

The app takes the monsters straight from the official rules document, and compares them with [Open5e](https://github.com/open5e/open5e-api), a free community project. It was planned the other way round, but Open5e's copy misses resistances and has mistakes in its texts.

| Source | Monsters | Licence | When |
| --- | --- | --- | --- |
| 2024 free rules (SRD 5.2) | 331 | Creative Commons, [free to use with a credit](https://www.dndbeyond.com/creator-faq) | Release 1 |
| 2014 free rules (SRD 5.1) | 325 | Creative Commons, with a credit | Release 2, for campaigns that mix editions |
| Creature Codex | 356 | Open Game License 1.0a | Release 2 |
| Tome of Beasts 1, 2 and 3 | 391, 383 and 397 | Open Game License 1.0a | Release 2 |
| Monsters you type in | Any | Stay on your laptop | Release 1 |
| Improved Initiative export | Whatever is in your file | Stay on your laptop | Release 1 |

As I read them, both licences allow a free public app. The Open Game License asks for more: its full text, and each book’s own credits page, must be included. That is why those books wait for release 2. I’m not a lawyer, and nothing from a book without an open licence goes in.

**Monsters from those books won’t be built in for release 1.** They can be typed in once and reused, or imported from Improved Initiative.

### How the library works

- All 331 monsters of the 2024 rules come to about 520 KB, or 72 KB compressed.
- They download the first time you open the DM side, and then work offline. Players’ devices don’t download them.
- Attack bonuses and damage dice come from the data’s own attack fields. I compared those with each action’s text: 389 of 390 agree, and the odd one out is an octopus that does a flat 1 damage. The other 33 attacks have no fields and are read from their text.
- The full text is always shown beside the numbers, so a mistake in the data can’t mislead you.
- Every monster’s HP matches its hit dice. XP is missing for all but one, so it is looked up from the challenge rating.
- Your own monsters use the same shape, with a short form: name, AC and HP are enough to start a fight.
- **Import monsters** is beside **Make your own monster**. It takes either the file Improved Initiative exports, or the text of one monster from its editor. Both the newer exports and the older ones work, including monsters that are only in a saved encounter. Players are left out, and a repeat comes in once.
- Attacks are read from their text, in the older wording and the 2024 one. What can’t be read for certain isn’t guessed: the page names those actions, and their text is there to read. “Slashing from nonmagical attacks” is written down and not counted, because it isn’t always so.
- Encounters themselves, with who is in them, don’t come across. An imported monster never replaces one of the same name without a tick.
- The 2024 encounter budgets come from the official rules document, for the difficulty estimate in release 2.

## Files, hosting and updates

Everything stays in the one GitHub repository you already have.

| File | Job | Used by |
| --- | --- | --- |
| `courier.js` | Counting, keeping and confirming changes. No screen or network code. It came from the trial, which passed the tests above, and now also checks everything it is given | Both sides and tests |
| `post.js` | What a change means on each side: waiting, answered, pushed through, taken back, undone. No screen or network code either | Both sides and tests |
| `live.js` | The connection: keys, joining, reconnecting. Also keeping the screen on | Both sides |
| `party.js` | The session bar, prompts, and working out the live numbers | Player side |
| `fight.js` | The rules of a fight, with no screen code | DM side and tests |
| `turns.js` | Whose turn it is, the turn order, End turn, the question for initiative, martial checks, and vibrating | Player side |
| `dm.html`, `dm.js`, `dm.css` | The DM's page: the campaign, the party, and sending changes | DM side |
| `battle.js`, `monsters-2024.json` | The fight on screen: setting up, attacks, stat blocks, your own monsters, martial checks | DM side |
| `backup.js` | Making a backup file, and reading one | DM side and tests |
| `relay/` | The Cloudflare service | Cloudflare only |

Version 1.4 already changed damage, healing and saving in the existing files. Two small changes came with the live part: during a session the sheet holds its redraw while a finger is down, and the page’s security rule has the relay’s address. The PDF’s own code does not change.

### One app, one icon

The first version gave the DM side its own icon, as a second app inside the first. Browser makers [advise against nesting apps like that](https://web.dev/articles/building-multiple-pwas-on-the-same-domain): once the outer app is installed, the browser stops offering the inner one, and links can open in the wrong app.

Instead there is one app with **Run a game** in its menu. Each device opens on the side it last used, so your Mac opens straight to your campaign and your phone opens to your own character. Where the system supports it, a long press or right click on the icon also offers **Run a game**.

### Updates

- **The app** updates as it does now: I push to GitHub, and devices show “Update ready”. During a session that waits until the session ends.
- **The relay** updates from the same push. Cloudflare can [deploy one folder of a GitHub repository by itself](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), so you never handle keys or commands, and neither do I.
- **Versions.** Each device says which message version it speaks when it connects. If it is too old, the player gets **Update and join** instead of a broken session.
- **Game nights.** Nothing goes out on the day of a session, for the app or the relay, because a relay update cuts every connection. They would come back within seconds, and nothing would be lost.
- **Going back.** A bad app version is undone by releasing the older one as an update. The relay has a rollback button in Cloudflare, which keeps the list of devices.

**Trying unfinished work on real phones.** New work goes to a separate test address first, with its own relay and its own storage, on the same free Cloudflare plan. Your players’ app and characters aren’t touched. Work moves to the party’s app only after you’ve tried it.

Live games show on every device from version 1.5. Tapping the version line in Settings five times hides them on that device, and five more taps bring them back. Until someone joins a game or runs one, nothing is sent and the DM’s files are not downloaded. At an address without a relay they don’t show at all.

### The new name and the address

The app takes the name **Character Union Manager** around release 1. The web address stays `…github.io/character-sheet`, because the apps already on people’s devices open that address.

- Android and computers pick up the new name with the update.
- iPhones keep the old icon label until the app is added again. Players shouldn’t remove it to get the new name, because that can delete the characters saved in it.

### The other two versions

The Claude version and the single offline file leave out the live part, because neither can connect to the relay. The offline file keeps getting every sheet improvement. The Claude version stays at 1.4 until after 8 January, except for anything that could lose data, and then catches up.

## Testing

There is no practice fight with your friends (30 December), so the tests below carry more weight. What takes its place is in step 3 of the [build plan](build-plan.md).

| Test | What it proves | Who |
| --- | --- | --- |
| Made-up fights through `fight.js` | Thousands of random turns, damage and undos always end with the right numbers | Me |
| The fault test, on the real relay code | Changes land once and in order while devices crash and drop out | Me; passes, with the relay restarted halfway |
| Overlapping changes on one sheet | Two hits, a heal and a typed number at once all count | Me |
| A whole session with eight browsers | One DM and seven players on copies of the two sample sheets: join, fight, drop out, reload in the middle of a prompt, push through, undo, open a second tab | Me |
| Secrets | Everything sent to player devices is searched for monster HP, AC, hidden names and gaps in numbering | Me |
| The attack test, on the real relay code | Strangers, fakes and floods get nowhere, and the party stays connected | Me; passes |
| Taps during updates | No tap is lost on either side while numbers keep changing | Me |
| The checks that exist today | Sheets, notes, effects and export to the original PDF still work | Me |
| iPhone and Android engines | Prompts, the join screen and the session bar at phone sizes | Me |
| Your laptop and phone over mobile data | The real relay, a real network, a locked phone | You, about 10 minutes |
| One fight at the test address with your Mac, a phone and a PC, one of them locked in the middle | Release 1 is ready | You, alone, about 30 minutes |
| Everyone joins once from home, and gets 1 damage that you take back | That player’s device works | You and each player |

Campaign tests use invented names, so nothing about your story ends up in the public repository.

## Build order

Steps, scope and dates are in the [build plan](build-plan.md) and nowhere else. In short: the relay, then real phones, then the live party, then one change sent all the way to a real sheet and back. Turns, monsters and martial checks come after that. Each step is usable at the table by itself, so the first session gets whatever is solid by then, with Improved Initiative doing the rest.

## Decisions and what you need to do

### Decisions

| Question | Decision | What it means |
| --- | --- | --- |
| Use Cloudflare, in an account you own? | Yes | You make the account, and the relay deploys to it from GitHub |
| Bring the Improved Initiative import into release 1? | Yes, you asked for it on 1 January 2027 | Your monsters come across in one go. Your encounters are built again here |
| Let a second DM run a campaign on the same relay? | Yes | They get the host password from you. Their sessions share your free limits, which hold about six sessions a day |
| Keep the current web address? | Yes, unless you say otherwise | Installed apps open that address |
| One icon instead of two? | Yes | No separate DM icon. The brief now says the same |
| QR code in release 2? | Yes | Players type a six-character code |

You also went through the nine assumptions in the brief on 29 December. Eight stand as written. Players now see a rough word for how hurt an ally is, instead of the name alone.

### What only you can do

1. **Make a free Cloudflare account.** The free plan is enough. If it ever asks for a payment card, stop and tell me.
2. **Connect it to GitHub.** In Cloudflare, create an application from GitHub and give it access to the `character-sheet` repository only. You do this twice, once for the party and once for the test address. The clicks are in step 1b of the [build plan](build-plan.md).
3. **Set the host password** in Cloudflare’s settings for the relay. Let a password manager make it, 20 characters or more. Don’t send it to me; you type it on your laptop when you start a campaign or change laptops, and the app doesn’t keep it.
4. **Try one fight alone** at the test address on 2 January, then have each player join once from home before the session.
5. **Ask your players** which device they’ll use, and whether their sheet opens in the app with HP and AC filled in.
6. **Use Chrome or Edge on your Mac** for the DM side, not a Safari tab.

### Risks

| Risk | What reduces it |
| --- | --- |
| Ten days is short, with New Year in the middle | The date is fixed and the amount isn’t: each step works alone, and Improved Initiative does the rest |
| Real phones behave differently from my tests | You try real devices alone before the release, and lock one on purpose. Every player’s device is tried from home before the session |
| Changing how damage works breaks today’s sheet | Done and released as version 1.4, before anything live. 33 new checks pass on two real sheets, on desktop and phone |
| Damage lands wrongly on someone’s sheet | The player sees every change, undo works in amounts, and the sheet keeps its own history |
| Players find the prompts annoying | Watch for it in the first session. Prompts can be made shorter, or switched to apply by themselves with a notice |
| Your laptop is the only home of the fight | A backup file before and after each session, the fight as plain text at any time, and a warning against Safari |
| A live change damages a real character | A restore point is saved on the player’s device when the session starts |
| The night starts with installing and joining | Players join from home once the release is out. Each sheet is checked for missing numbers as it joins |
| Cloudflare changes its free plan | The relay only passes messages and stores nothing about the game, so it can move to another service |

## Sources

Checked on 28 and 29 December 2026.

- [Cloudflare: Durable Objects pricing and free limits](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Cloudflare: WebSockets, sleeping and updates](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [Cloudflare: deploying from GitHub](https://developers.cloudflare.com/workers/ci-cd/builds/) and [choosing a folder](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
- [Firebase: Realtime Database limits](https://firebase.google.com/docs/database/usage/limits)
- [Supabase: Realtime pricing](https://supabase.com/docs/guides/realtime/pricing) and [plans](https://supabase.com/pricing)
- [D&D Beyond: Creator FAQ on the free rules](https://www.dndbeyond.com/creator-faq)
- [Open5e: monster data and each book’s licence](https://github.com/open5e/open5e-api)
- [Apple: Safari 18.4 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes.md)

Added by the review:

- [WebKit: tracking prevention and the seven-day limit](https://webkit.org/tracking-prevention/)
- [web.dev: several web apps on one address](https://web.dev/articles/building-multiple-pwas-on-the-same-domain)

The monster counts, file sizes and trial results are my own measurements on 29 December. The session estimate is arithmetic from the stated assumptions.
