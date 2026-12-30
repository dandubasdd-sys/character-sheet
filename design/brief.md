# Character Union Manager: design brief

Written 29 December 2026. This is the working copy: change it here when a decision changes. "You" is the owner of the app, who also runs a campaign.

## In short

DM mode turns Character Sheet into the Character Union Manager, a shared table for the whole party. You run the game from your Mac, and each player’s sheet updates live on their own phone, tablet or laptop.

- **For:** you running a campaign (7 players, in person, 2024 rules), and a second DM running their own.
- **The problem:** HP, AC, conditions, stat blocks and turn order live in different places. You ask for numbers, look things up and copy them across. Improved Initiative tracks a fight but knows nothing about your players’ real sheets.
- **The answer:** one combat screen that already knows every character, and sends results back to their sheets.
- **First release:** live party view, initiative and turns, monsters with stat blocks and HP, and damage and conditions sent to players. The next session is around 8 January 2027. It gets whatever is solid by then, and Improved Initiative does the rest.
- **Limits you set:** free to run, no accounts, and characters stay on each player’s own device.

This brief covers what it does and how it feels to use. How it is built is in the [technical design](technical-design.md), and what comes in which order is in the [build plan](build-plan.md).

## Goals and limits

**It should**

- Show every player’s HP, AC, conditions and concentration without you asking
- Keep turns moving: everyone knows whose turn it is and who is next
- Put a monster’s stat block, HP and reminders on one screen
- Write results into the real sheets, with the player’s OK
- Keep real dice in people’s hands; players type what they rolled
- Keep your table’s habits: martial checks, “one rat”, and you describing how hurt a monster looks

**It won’t**

- Have a battle map, tokens, ranges or fog of war
- Decide hits for you; you compare the total to AC and enter the damage
- Replace your Obsidian vault; it saves a session log you can add to it
- Have chat, voice or video, because you play in person
- Sync with D&D Beyond

**It works when**

1. You run a whole fight for 7 players without asking anyone for HP or AC.
2. Nobody has to correct their sheet after the fight.
3. A round takes no longer than it does with Improved Initiative.
4. A phone can drop out for a minute and nothing is lost.
5. You have one app open during combat, not three.

## People, devices and where things live

Each sheet stays on its player’s device and each fight stays on yours. The live session in the middle only carries changes.

*Diagram: Sheets stay with players, monsters stay with you, the session only passes changes (Where everything lives during a session)*

Each player's device · Their full character sheet · Their session notes · Turn order and party HP · Never receives monster HP, · AC or stat blocks · Keeps working if the · connection drops\
Live session · Passes changes along · while you play · Keeps nothing\
Your Mac, the DM side · Monsters and their real HP · Encounters, NPCs, secrets · The fight, saved as you go · Keeps a copy of each sheet · as it was at the session's end · Can run the fight alone if · the internet fails\
Your Obsidian vault · Session log as a Markdown file

| Who | Uses | Can do |
| --- | --- | --- |
| DM (you, or another DM in their campaign) | A laptop | Run everything |
| Player with a sheet | Phone, tablet or laptop | Use their own sheet, answer prompts, end their turn |
| Player without a sheet | Nothing | You add a simple entry: name, AC, HP, initiative bonus, passive Perception |
| Absent player, or a dead phone | Nothing | You run a simple version, filled from their last known sheet |

### One app with two sides

There is one app with one icon. Run a game in its menu opens the DM side, and each device opens on the side it last used.

- You need both sides: you DM one campaign and play a character in another.
- There is one link to share and one update to install.
- Players can’t peek, because monster details are never sent to their devices.
- Your Mac opens straight to your campaign, and your phone opens to your own character.

### Campaigns

- A campaign holds its party, encounters, NPCs, secrets and logs. You can have several.
- A device can hold several characters, each linked to one campaign. One player can have a character in each campaign.
- The rules edition is set per campaign: 2024 for one, mixed for another.

### The Claude version

Live sessions will only work in the GitHub version, and you want to drop the Claude version later. It does one job the GitHub version can’t do yet: it keeps your character and session notes in step across your PC, Mac and phone. Sync between your own devices will be added to the GitHub version later, and the Claude version stays until then.

## A session from start to finish

1. **Prepare.** You open the DM side on your Mac and set up fights, NPCs and secrets. No players or internet needed.
2. **Start the session.** You press Start. A six-character join code appears. A QR code follows in release 2.
3. **Join, once.** Each player types the code into their app, picks their character and taps Share. You approve each new device. From then on, their app reconnects by itself whenever your session is running.
4. **Check the party.** Everyone appears on your screen with live numbers. Anyone missing is greyed out, with a button to run them as a simple version.
5. **Play.** You ask for group checks, hand out loot, send a secret note or call a rest from the same screen.
6. **Start a fight.** You open a prepared encounter and press Roll initiative. Players roll a real d20 and type the number.
7. **Run the turns.** The next player gets a “You’re next” alert. Damage and conditions go from you to their sheet, and they confirm.
8. **End the fight.** You see a short summary, then share out XP and loot.
9. **End the session.** Your Mac keeps a copy of each sheet as it ended and makes the log for Obsidian. The live session closes.

## Live character sheets

You can see everything and change nothing without the player knowing. Every change arrives as a prompt they confirm, and you can push it through if they don’t.

### What you see

| Where | What |
| --- | --- |
| Always on screen, for each player | Current, maximum and temporary HP; AC with active effects; conditions; concentration; passive Perception; spell save DC |
| One tap away | Spell slots, limited uses, hit dice, death saves, inspiration, saves and skills, speed, inventory, gold |
| Two taps away | Their whole sheet, read only |

Session notes stay private to each player.

### What players see of each other

Names, exact HP, conditions and the turn order. They don’t see each other’s slots, inventory, gold or notes.

### What you can send

| You send | The player sees | On their sheet |
| --- | --- | --- |
| Damage | “12 slashing from Skeleton 3”, with **Take 12**, **Half** and **Change** | Temporary HP first, then HP. Known resistances are already worked out |
| Healing or temporary HP | The amount and who it came from | HP goes up, never past the maximum |
| A condition or effect | What it does and how long it lasts | It changes their rolls, AC and speed, as effects do now |
| A save | Which save to roll, with their bonus shown | They type the die; the app adds the bonus and tells you |
| Items or gold | A list, with **Take it** | Added to their inventory |
| XP, a level up or inspiration | What they gained | XP and inspiration are added; a level up opens Build |
| A handout or secret note | Text or a picture, to one player or everyone | Saved with that session’s notes |
| A short or long rest | **Start the rest** | They run the rest on their own sheet; you see who is done |

**Take 12, Half, Change** leaves room for Shield, Uncanny Dodge or anything the app doesn’t know about.

### If a player doesn’t answer

Your screen shows who you’re waiting for. You can push any change through at any time. The player then sees what changed and can ask you to undo it.

### Players affecting each other

Healing, Bless and similar go through you by default: the player picks a target and you approve. A campaign setting changes this to direct, or turns it off.

### Dice and the roll log

- Players type the number on the die. The app adds their bonus and any effect dice they roll, and tells them when to roll twice.
- They can type a final total instead.
- Everyone sees a shared roll log: who, what for, and the total.
- Your own rolls can be secret. A player can also send a roll to you alone.
- The app’s own dice stay available, mostly for you and your monsters.

## Combat

The app keeps score and reminds people. You still decide what hits, what works and what the players learn.

### Rolling initiative

- Players get a prompt, roll a d20 and type the number. The app adds their bonus and shows advantage or disadvantage if they have it.
- For each fight you choose how monsters roll: once per type, once each, or fixed scores.
- The list sorts itself. You settle ties by dragging, and the higher Dexterity is suggested first.
- You can add, remove, hide or move anyone at any time, including late arrivals.

### A player’s turn

1. When the turn before theirs starts, their device says **You’re next**.
2. On their turn, it shows what they still have: action, bonus action, reaction, movement, spell slots and limited uses.
3. They tell you what they do, as now. For an attack they say the total, and you say if it hits.
4. You type the damage on the monster. Its resistances and immunities are applied for you.
5. They tap **End turn**. You can end it for them too.

### Martial checks and “one rat”

A martial check is your house rule for sizing up an enemy.

- A player taps **Martial check** and picks a monster. It is free and doesn’t use an action.
- They roll a d20 and type it. The app adds their proficiency bonus.
- You see the result beside the monster’s real HP, and choose what they learn: Unhurt, Hurt, Bloodied, Nearly down, or your own words.
- If the monster has exactly 1 HP, the answer is already filled in as **“One rat”**.
- Only that player sees the answer. Otherwise players see monster names and nothing else.

### A monster’s turn

Its stat block opens by itself, with reminders for anything that needs attention. For an attack, you pick a target, see their AC beside the name, roll, and type the damage.

*Diagram: A sheet changes when the player agrees, or when you push it through (Sending damage to a player)*

You pick targets · and type the damage\
Their device shows it, · resistance included\
Answers?\
Their sheet updates · and so does your screen\
You push it through · they can ask to undo\
If concentrating, · roll the save\
yes\
no

### Saves against several targets

For something like Fireball:

1. You choose the targets, the save, the DC, the damage, and whether a success halves it.
2. Each player is asked to roll that save with a real die. The DC is hidden from them.
3. You roll for monsters in the area, as a group or one by one.
4. You see who passed and failed as the numbers arrive, then press **Apply**. Everyone gets the right amount to confirm.

### What the app remembers

| Reminder | How it works |
| --- | --- |
| Condition and spell timers | You set when they end: the start or end of someone’s turn, after a number of rounds, or on a save. They end on both screens |
| Saves at the end of a turn | The player is asked before their turn can end. For monsters, you are |
| Concentration | After damage, the player is asked for the save with the right DC. If it fails, the spell ends for everyone it was on |
| Death saves | At 0 HP, the player is asked at the start of each turn. You see the count |
| Legendary actions and resistances | Shown as dots you spend. Actions come back on its turn. A resistance is offered when it fails a save |
| Recharge and limited uses | You are asked to roll for recharge at the start of its turn. Spent uses are crossed off |
| Lair actions and round events | They sit in the turn order at the count or round you set |
| Reactions | Marked as used, and back at the start of that creature’s turn |

### Companions and allies

- Players run their own familiars, summons and mounts from their device. These act right after their owner unless you give them their own place.
- You run friendly NPCs, such as hired guards. They are marked as allies in the turn order, and players see a rough word for how hurt they are.

### Undo

Every change in a fight can be undone, newest first. An undo that touches a player’s sheet tells them.

## Monsters and prep

You can build a whole session’s fights on your Mac beforehand, with nobody connected.

### Where monsters come from

- **Built in:** the free 2024 and 2014 rules, plus open third-party books such as Tome of Beasts and Creature Codex where their licences allow it. All of it works offline.
- **From Improved Initiative:** import the file you export from it, with its stat blocks and encounters.
- **Your own:** a form for name, AC, HP, speed, abilities, saves, skills, resistances, senses, traits, actions, legendary actions and reactions. Monsters from your own story are made here.

Monsters you type in from a book you own stay on your Mac. They never go into the shared app.

### Building an encounter

- Add monsters with a count. They number themselves, and you can rename any of them.
- Choose average or rolled HP.
- Mark monsters as hidden, or put them in a wave that arrives on a set round or when you press a button.
- Add friendly NPCs who fight on the party’s side.
- Attach loot and a private note.
- Save it, copy it, and start it with one press.

### Is it too hard?

The encounter shows two estimates as you build it:

- The 2024 rules’ low, moderate and high XP budgets for your party’s size and level.
- The Lazy DM benchmark from your session template. Seven level 6 characters are 42 levels, so a fight may be deadly above a total CR of 21.

## Other DM tools and records

These come after combat works well.

### At the table

- **Group checks.** Choose a skill or save and who rolls. Results arrive in a list, with pass or fail if you set a DC, and whether at least half the group passed.
- **Loot and gold.** Enter what they found, split the gold evenly, and give items to people. Anything left over is shown.
- **Quick NPCs.** A name, one line about them, a private note, and a stat block if you want one. You can drop an NPC straight into a fight.
- **Secrets and clues.** A checklist you tick as they come out. You can paste the list from your session note.

### After a fight

- **Combat log:** who did what, round by round.
- **Fun stats:** most damage, most healing, natural 20s and 1s, and most time on the floor.

### After a session

- **A copy of each sheet as it ended**, kept on your Mac. You prepare the next session from these, because sheets are only live while players are connected.
- **A session log for Obsidian:** a Markdown file with the fights, loot, XP, ticked secrets and your notes. It uses the headings from your own “After the session” section, so you can paste it straight in.

## Screens

The look stays the same as the sheet: ink-framed panels, crimson only for what is selected or urgent. The names and numbers in these sketches are samples.

### DM: combat

Turn order on the left, whoever is acting in the middle, the party on the right. Everything you need for a turn fits on a Mac laptop without scrolling.

![Sketch of the DM combat screen: turn order, the acting monster's stat block and targets, and the party with HP, AC and conditions](img/dm-combat.png)

### DM: party

Where you are between fights. The other tabs hold fights, monsters, NPCs and secrets, and the session log.

![Sketch of the DM party screen: a card for each character, a group Stealth check, and buttons to send things to the party](img/dm-party.png)

### Player: waiting and taking a turn

Players keep the sheet they already know. While a session is running, one bar appears under their numbers and opens the turn order.

![Two phone sketches: You're next with the turn order, and Your turn with what the player has left](img/player-turns.png)

### Player: prompts

Anything that needs an answer slides up over the sheet, one at a time.

![Two phone sketches: a damage prompt with Take 12, Half and Change, and a martial check answered with One rat](img/player-prompts.png)

### Rules for every screen

- On the Mac, the common actions have keys: next turn, damage, undo, search.
- Buttons on phones are at least 44 pixels tall.
- Colour never carries meaning alone; there is always a word or number too.
- Light and dark both work, for dim rooms.
- Alerts change colour, and vibrate on phones that allow it. There are no sounds unless a player turns them on. The screen stays on during a fight, because the app can’t alert a locked phone.

## When things go wrong

The game never stops because of the app. Every device can carry on alone and catch up later.

| What happens | What the app does |
| --- | --- |
| A player loses signal or locks their phone | Their sheet keeps working. Changes from both sides are delivered when they return. You see how long they’ve been gone |
| A phone dies | You run a simple version from its last known numbers. When the player returns, they are shown what changed and accept it |
| Your Mac sleeps or the page reloads | The fight is saved after every change, so it opens where you left it. Players see that you’re away |
| The wifi fails for everyone | You keep running the fight on your Mac. Players keep using their sheets and say numbers out loud |
| You and a player change HP at the same moment | Both changes count, because the app sends “minus 12”, not “HP is now 18” |
| The wrong person has the code | You approve each new device, and can remove one at any time |
| You hit the wrong target | Undo it. The player is told |
| Someone has an old version of the app | They are asked to update before they join |
| Something breaks | **Report a problem** includes what the session was doing |

### Privacy

- No accounts, emails or passwords.
- Only numbers and names needed for the game pass through the online service. It keeps none of them, only the list of devices you let in.
- Your notes, monsters and secrets never leave your Mac unless you send them.

## Releases

The first release holds only your four must-haves, plus what they need to be safe at the table. It is built in steps that each work alone; the [build plan](build-plan.md) has the order and dates. Releases 2 and 3 are a list of wishes. After each session, the two or three that would have helped most come next.

*Diagram: Three releases, each used at the table before the next one starts (Releases and the test each must pass)*

1\. First night · for the session around 8 January · Join with a typed code · Live view of the party · Initiative, turns, end turn · Free 2024 monsters, or your · own typed in quickly · Send damage, conditions · Simple entries, no sheet · Martial check and one rat · Undo and reconnect\
2\. The full fight · once release 1 has been played · Saves against many targets · Timers and all reminders · What you have left this turn · Waves, allies, difficulty · Improved Initiative import · Monster form, more books · Companions · Roll log, whole sheet view\
3\. The DM toolkit · once fights feel easy · Group checks · Loot, gold, XP and rests · Handouts and secret notes · Quick NPCs · Secrets and clues · Session log for Obsidian · Combat log and fun stats\
A fight alone passes\
you and spare devices, then each player joins from home\
A saved fight replayed\
from Improved Initiative\
One whole session\
log lands in your vault

| Release | Ready when |
| --- | --- |
| 1 | You run a fight alone with three devices. One drops out and comes back, and every sheet ends with the right numbers. Then each player joins once from home |
| 2 | A saved Improved Initiative fight imports and runs to the end: seven characters against eight monsters, with a Fireball, a lost concentration and a death save |
| 3 | You run a full session without opening Improved Initiative, and the log pastes into your session note |

**Later:** sync between your own devices, then retiring the Claude version, and a TV view of the turn order.

Keep Improved Initiative ready as a backup on the first night.

## Details you confirmed

### Nine rules for the table

You went through these on 29 December. Only the one for friendly NPCs changed.

| Topic | Decision |
| --- | --- |
| Martial check roll | d20 plus proficiency bonus, no ability modifier |
| How often | Any time, no limit |
| One rat | Any martial check on a monster with 1 HP says it, whatever the roll |
| Save DCs | Hidden from players |
| Death saves | Only that player and you see the count; others see “Down” |
| Player heals player | Your approval is enough; the target doesn’t confirm again |
| Friendly NPCs | **Changed:** players see the name and a rough word, such as Hurt or Bloodied. They don’t see the HP number |
| Monster HP | Average, unless you choose to roll |
| Between sessions | You see a copy of each sheet from the last session |

### The name

The app becomes **Character Union Manager** around release 1. The build plan suggests a week after the first session, so nobody hunts for a renamed icon on the night. Phone icons only have room for about 12 letters, so the icon needs a shorter label. **Union** is the suggestion, because the initials spell something rude.

### For the technical design

The four questions this brief left open are answered at the top of the [technical design](technical-design.md).

## Your answers

What you told me on 29 December 2026, which this brief is built on.

| Topic | Your answer |
| --- | --- |
| What slows you down now | All of it; you want one clean, synced tool |
| Who runs games | You and one other DM |
| Devices | A laptop for each DM; phones, tablets or laptops for players |
| Where you play | In person, reliable wifi |
| Players without a sheet | You add a simple entry |
| TV screen | Nice to have later |
| What you see | Essentials, resources, whole sheet read only, inventory and gold |
| Damage and conditions on players | They confirm first; you can push it through |
| What you can send | Items, gold, XP, level ups, inspiration, handouts, secret notes, rests |
| What players see of each other | Exact HP and conditions |
| Players affecting each other | Through you, with a setting to change it |
| Dice | Physical, results typed in |
| Roll log | Shared, with secret rolls for you and secret rolls to you |
| Absent player | You run a simple version |
| Initiative | Players type their roll; you choose how monsters roll for each fight |
| Player attacks | You enter the damage yourself |
| Monster attacks | You pick targets and type damage; players get a prompt and roll real dice for saves |
| What players see of monsters | Names only, unless they make a martial check |
| Martial check | A flat d20 plus proficiency, a free roll. You tell them the result, and 1 HP reads “one rat” |
| Reminders | All eight offered |
| Keeping pace | “You’re next” alert, players end their own turn, show what they can still do |
| Monster sources | Built-in free library, Improved Initiative import, your own form |
| Prep | Saved encounters, difficulty, hidden monsters and waves, friendly NPCs |
| Obsidian | Save a session log you can add to it |
| Other tools | Group checks, loot and gold, quick NPCs, secrets and clues |
| Companions | The player runs them |
| Records | Combat log, fun stats, each sheet as it ended |
| Cost | Free |
| Joining | A code or link once, then remembered |
| Where characters live | Only on each player’s device |
| Claude version | Drop it later |
| First use | The next session, about a week and a half away (around 8 January 2027) |
