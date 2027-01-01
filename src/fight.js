/* fight.js: only on the DM's page. The rules of a fight: who acts when, what damage does to a monster, what is hidden, and what players may know. No screen, no network, no clock and no dice: whoever calls it hands over ids and rolls.
   Every action takes a fight and gives back the next one, or null if there is nothing to do. The one it was given is never changed.
   A fight, f:  {id, camp, name, t: when it was made, st: "set" (being set up), "on" or "over", round, turn: the id of whoever is acting, how: how monsters roll, later: it is kept for another night, and kept: it was once, list: everyone, in order, nos, lets: the numbers and letters given out, blocks: the stat blocks of the monsters in it, by name, so it needs no other file, checks: the martial checks that wait for the DM: [{id: the message, seat, on: the monster, m: its name as the player saw it, d: the die, pb}], rolls: the checks and saves the DM asked for, and acts: what players say they did: see below, n: how many steps, past: the last ones, for Undo: {n, w: what it did, in words, s: the fight before it, to: what it sent to players' sheets, seat → {id: the change, w: in words}}}
   Everyone in it, x:  {id, k: "p" a player with a sheet, "s" a simple entry, "m" a monster, "a" an ally; name, no: its number, let: its letter while it is hidden, hid, ini, bon, dex, acted: the last round it had a turn in, late: the round it came in the middle of, until it has a number, ask: the question for a player's initiative}
     players: seat, and nothing else, because their numbers live on their sheet. The others: hp, max, temp, ac, cond, note, def: {r, i, v} (resists, immune, vulnerable), b: which stat block, out: players know it is down, word: the DM's own word for an ally, of: the seat of the player it stands in for */
"use strict";
const Fight = {
  PAST: 100, MOST: 60, ROLLS: 8, DEEDS: 8, CORE: ["st", "round", "turn", "list", "nos", "lets"],
  fresh: (o) => ({ id: o.id, camp: o.camp, name: o.name || "Fight", t: o.t, st: "set", round: 0, turn: "", how: o.how || "type", list: [], nos: {}, lets: {}, blocks: {}, n: 0, past: [] }),
  sound: (f) => !!f && typeof f === "object" && typeof f.id === "string" && ["set", "on", "over"].includes(f.st) && Number.isInteger(f.round) && typeof f.turn === "string" && Array.isArray(f.list) && f.list.every((x) => x && typeof x.id === "string" && typeof x.name === "string" && ["p", "s", "m", "a"].includes(x.k)) && (f.checks === undefined || (Array.isArray(f.checks) && f.checks.every((c) => c && typeof c.id === "string" && typeof c.on === "string"))) && (f.rolls === undefined || (Array.isArray(f.rolls) && f.rolls.every((r) => r && typeof r.id === "string" && typeof r.k === "string" && Array.isArray(r.l) && r.l.every((e) => e && typeof e.seat === "string")))) && (f.acts === undefined || (Array.isArray(f.acts) && f.acts.every((a) => a && typeof a.id === "string" && typeof a.seat === "string" && Array.isArray(a.on) && Array.isArray(a.m) && (a.k === "hit" ? Array.isArray(a.parts) && (!a.full || Array.isArray(a.full)) : Number.isInteger(a.n))))) && !!f.nos && !!f.lets && !!f.blocks && Array.isArray(f.past) && f.past.every((p) => p && typeof p.s === "string"),
  core(f) { return Object.fromEntries(this.CORE.map((k) => [k, f[k]])); },
  now: (f) => (f && f.list.find((x) => x.id === f.turn)) || null, party: (x) => x.k === "p" || x.k === "s",

  // ---------- names ----------
  // A monster gets its number when it is first shown, so players never see a gap, and both screens say the same. Until then the DM sees a letter. The first of its kind has no number until there is a second
  label(f, x) { return this.party(x) ? x.name : x.no ? x.name + ((f.nos[x.name] || 0) > 1 ? " " + x.no : "") : x.name + " (hidden" + ((f.lets[x.name] || 0) > 1 ? " " + String.fromCharCode(96 + ((x.let - 1) % 26) + 1) : "") + ")"; },
  give(f, x) { if (this.party(x)) return; if (x.hid) { if (!x.no && !x.let) x.let = f.lets[x.name] = (f.lets[x.name] || 0) + 1; } else if (!x.no) x.no = f.nos[x.name] = (f.nos[x.name] || 0) + 1; },

  // while a fight is being set up nobody has seen anything, so everyone is counted afresh: one that was taken out again leaves no gap
  count(f) { f.nos = {}; f.lets = {}; for (const x of f.list) { delete x.no; delete x.let; this.give(f, x); } },

  // ---------- set up ahead ----------
  // Kept for another night: the monsters and simple entries, without the party, without whoever stands in for one of them, and without numbers for initiative. null if there is nobody to keep
  keeps: (x) => x.k !== "p" && !x.of, keep(f) { const list = f.list.filter(this.keeps).map(({ ini, ask, late, ...x }) => ({ ...x, acted: 0 })); if (f.st !== "set" || !list.length) return null; const g = { ...f, n: f.n + 1, later: true, kept: true, list, past: [] }; this.count(g); return g; },
  // and opened again, with whoever is in the party by then. The party comes first, so that nobody is left out of a very big fight
  open(f, party, t) { const { later, ...g } = structuredClone(f), l = g.list; g.list = []; g.t = t; const p = party.length ? this.act(g, { t: "add", list: party }) : g; return this.act(p, { t: "add", list: l }) || p; },
  // what is in it, in words
  who(f) { const n = {}; for (const x of f.list) if (x.k !== "p") n[x.name] = (n[x.name] || 0) + 1; return Object.entries(n).map(([k, c]) => (c > 1 ? c + " × " : "") + k).join(", "); },

  // ---------- the order ----------
  // highest initiative first, then the higher Dexterity, then as they came. Someone without a number yet waits at the end
  before: (x, y) => (x.ini === undefined ? false : y.ini === undefined || x.ini > y.ini || (x.ini === y.ini && (x.dex || 0) > (y.dex || 0))),
  place(f, x) { const l = f.list.filter((y) => y !== x), i = l.findIndex((y) => this.before(x, y)); l.splice(i < 0 ? l.length : i, 0, x); f.list = l; },
  // is x's place in this round behind the one who is acting?
  passed(f, x) { const i = f.list.findIndex((y) => y.id === f.turn); return i >= 0 && f.list.indexOf(x) < i; },
  start(f, x) { f.turn = x ? x.id : ""; if (x) x.acted = f.round; return !!x; },
  // The next turn goes to the next one down the list who hasn't acted in this round. After the last comes anyone who was moved up past the turn without having had theirs. Then a new round starts. So nobody is skipped, and nobody acts twice
  pass(f, not) { const can = (x) => !x.out && x.id !== not, l = f.list, i = l.findIndex((x) => x.id === f.turn), due = (x) => can(x) && x.acted < f.round, x = l.find((x, j) => j > i && due(x)) || l.find(due); if (x) return this.start(f, x); const y = l.find(can); if (!y) return false; f.round++; return this.start(f, y); },

  // ---------- damage ----------
  // What a hit comes to for x. Half is taken from the whole amount first, rounded down; then what it is immune to, resists and is vulnerable to, for each part. raw: none of that counts
  sum(x, parts, o = {}) {
    const d = x.def || {}, has = (k, t) => !!t && (d[k] || []).includes(t), stone = (x.cond || []).includes("Petrified"), why = []; let all = 0, given = 0, took = 0;
    for (const p of parts) { all += p.n; let n = o.half ? Math.floor(all / 2) - given : p.n; given += n; if (!o.raw) { if (has("i", p.type)) { n = 0; why.push("immune to " + p.type); } else { if (has("r", p.type) || stone) { n = Math.floor(n / 2); why.push(has("r", p.type) ? "resists " + p.type : "petrified"); } if (has("v", p.type)) { n *= 2; why.push("vulnerable to " + p.type); } } } took += n; }
    return { took, of: all, why: [...new Set(why)] };
  },
  // healed from 0: its turns come back, from the next round if its place in this one has passed
  up(f, x) { if (!x.out || x.hp <= 0) return; delete x.out; if (f.st === "on" && this.passed(f, x)) x.acted = f.round; },

  // ---------- what can happen ----------
  // Each changes the copy it is given and says in words what it did, or gives back "" if it did nothing
  DO: {
    add(f, a) { let w = []; for (const y of a.list.slice(0, Fight.MOST - f.list.length)) { const x = { ...structuredClone(y), acted: 0 }; if (x.k !== "p") { x.cond = x.cond || []; x.temp = x.temp || 0; } if (x.ini === undefined) delete x.ini; Fight.give(f, x); if (a.blocks) Object.assign(f.blocks, a.blocks); if (f.st === "on") { Fight.place(f, x); if (x.ini === undefined) x.late = f.round; else if (Fight.passed(f, x)) x.acted = f.round; } else f.list.push(x); w.push(x); } return w.length ? w.map((x) => Fight.label(f, x)).join(", ") + (w.length > 1 ? " join" : " joins") : ""; },
    del(f, a) { const x = f.list.find((y) => y.id === a.id); if (!x) return ""; const w = Fight.label(f, x) + " taken out"; if (f.turn === x.id && !Fight.pass(f, x.id)) f.turn = ""; f.list = f.list.filter((y) => y !== x); return w; },
    // someone else in the same place, with the same turn: a simple entry for a player whose sheet isn't here
    swap(f, a) { const i = f.list.findIndex((y) => y.id === a.id); if (i < 0) return ""; const x = f.list[i], y = { ...structuredClone(a.x), acted: x.acted }; y.cond = y.cond || []; y.temp = y.temp || 0; for (const k of ["ini", "late"]) if (x[k] === undefined) delete y[k]; else y[k] = x[k]; f.list[i] = y; if (f.turn === x.id) f.turn = y.id; return Fight.label(f, y) + " plays without their sheet"; },
    go(f) { if (f.st !== "set" || !f.list.length) return ""; const l = f.list; f.list = []; for (const x of l) { x.acted = 0; Fight.place(f, x); } f.st = "on"; f.round = 1; return Fight.start(f, f.list.find((x) => !x.out)) ? "The fight starts" : ""; },
    // of: whose turn is meant to end. If it has ended already, nothing happens
    next(f, a) { const x = Fight.now(f); return f.st === "on" && (a.of === undefined || a.of === f.turn) && Fight.pass(f) ? a.w || (x ? Fight.label(f, x) + "'s turn ended" : "Next turn") : ""; },
    ini(f, a) { const x = f.list.find((y) => y.id === a.id); if (!x || !Number.isInteger(a.n) || (x.ini === a.n && !x.ask)) return ""; x.ini = a.n; delete x.ask; if (f.st === "on") { Fight.place(f, x); if (x.late === f.round && Fight.passed(f, x)) x.acted = f.round; } delete x.late; return "Initiative " + a.n + " for " + Fight.label(f, x); },
    // everything's initiative at once, while the fight is set up. l: id → number
    rolls(f, a) { let k = 0; for (const x of f.list) if (Number.isInteger(a.l[x.id])) { x.ini = a.l[x.id]; delete x.ask; k++; } return k ? "Initiative rolled" : ""; },
    move(f, a) { const i = f.list.findIndex((y) => y.id === a.id), j = i + a.d; if (i < 0 || j < 0 || j >= f.list.length) return ""; const [x] = f.list.splice(i, 1); f.list.splice(j, 0, x); return Fight.label(f, x) + " moved " + (a.d < 0 ? "up" : "down"); },
    // each: id → {parts, half}, when it isn't the same for everyone
    hurt(f, a) { const w = []; for (const x of f.list) { if (x.k === "p" || !a.ids.includes(x.id)) continue; const e = (a.each && a.each[x.id]) || a, { took } = Fight.sum(x, e.parts || a.parts, { half: e.half, raw: a.raw }), t = Math.min(x.temp || 0, took); if (!took) continue; x.temp = (x.temp || 0) - t; x.hp = Math.max(0, x.hp - (took - t)); w.push(took + " to " + Fight.label(f, x)); } return w.join(", "); },
    heal(f, a) { const w = []; for (const x of f.list) { if (x.k === "p" || !a.ids.includes(x.id)) continue; const h = Math.min(x.max, x.hp + a.n) - x.hp; if (h <= 0) continue; x.hp += h; Fight.up(f, x); w.push(h + " healed for " + Fight.label(f, x)); } return w.join(", "); },
    temp(f, a) { const w = []; for (const x of f.list) { if (x.k === "p" || !a.ids.includes(x.id) || a.n <= (x.temp || 0)) continue; x.temp = a.n; w.push(Fight.label(f, x)); } return w.length ? a.n + " temporary for " + w.join(", ") : ""; },
    cond(f, a) { const w = []; for (const x of f.list) { if (x.k === "p" || !a.ids.includes(x.id) || x.cond.includes(a.c) === !!a.on) continue; x.cond = a.on ? x.cond.concat(a.c) : x.cond.filter((c) => c !== a.c); w.push(Fight.label(f, x)); } return w.length ? a.c + (a.on ? " on " : " off ") + w.join(", ") : ""; },
    hide(f, a) { const x = f.list.find((y) => y.id === a.id); if (!x || Fight.party(x) || !!x.hid === !!a.on) return ""; const w = Fight.label(f, x); x.hid = !!a.on; Fight.give(f, x); return a.on ? w + " hidden" : Fight.label(f, x) + " shown"; },
    out(f, a) { const x = f.list.find((y) => y.id === a.id); if (!x || x.k === "p" || !!x.out === !!a.on) return ""; if (a.on) x.out = true; else { delete x.out; if (f.st === "on" && Fight.passed(f, x)) x.acted = f.round; } return Fight.label(f, x) + (a.on ? " is down" : " is back up"); },
    // the DM's own corrections: a name, hit points, armour class, a note, a word
    edit(f, a) {
      const x = f.list.find((y) => y.id === a.id); if (!x) return ""; const was = JSON.stringify(x), w = Fight.label(f, x); if (a.name && a.name !== x.name) { x.name = a.name; if (!Fight.party(x)) { delete x.no; delete x.let; Fight.give(f, x); } } if (x.k !== "p") { if (Number.isInteger(a.max) && a.max > 0) x.max = a.max; if (Number.isInteger(a.hp)) x.hp = Math.max(0, a.hp); x.hp = Math.min(x.hp, x.max); if (Number.isInteger(a.temp)) x.temp = Math.max(0, a.temp); if (a.ac !== undefined) x.ac = a.ac; Fight.up(f, x); }
      for (const k of ["note", "word"]) if (a[k] !== undefined) { if (a[k]) x[k] = a[k]; else delete x[k]; } return JSON.stringify(x) === was ? "" : w + " changed"; },
    name(f, a) { if (!a.name || a.name === f.name) return ""; f.name = a.name; return "Name changed"; },
    over(f) { if (f.st === "over") return ""; f.st = "over"; delete f.checks; delete f.rolls; delete f.acts; for (const x of f.list) delete x.ask; return "The fight is over"; }, again(f) { if (f.st !== "over") return ""; f.st = f.round ? "on" : "set"; return "The fight goes on"; }
  },
  // While a fight is being set up there is nothing to undo: everything can simply be changed. From the start on, each step keeps the fight as it was before it
  act(f, a) {
    if (!f || !Object.prototype.hasOwnProperty.call(this.DO, a.t)) return null; const { past, ...rest } = f, g = structuredClone(rest); g.past = past; if (f.st === "set" && a.t === "go") this.count(g); const w = this.DO[a.t](g, a); if (!w) return null; g.n++; if (g.st === "set") this.count(g);
    if (f.st === "on" && a.t !== "name" && a.t !== "over") g.past = past.concat({ n: g.n, w, s: JSON.stringify(this.core(f)) }).slice(-this.PAST); return g;
  },
  last: (f) => (f && f.past.length ? f.past[f.past.length - 1] : null), said: (p) => [...Object.values(p.to || {}).map((x) => x.w), p.w].filter(Boolean).join(", "),
  // Something went to players' sheets, to: seat → {id, w}. It belongs to the step that was just made (made), or is a step of its own
  sent(f, to, made) { if (f.st !== "on" || !Object.keys(to).length) return f; const p = this.last(f); if (made && p && p.n === f.n) return { ...f, past: f.past.slice(0, -1).concat({ ...p, to }) }; const n = f.n + 1; return { ...f, n, past: f.past.concat({ n, w: "", s: JSON.stringify(this.core(f)), to }).slice(-this.PAST) }; },
  // Those changes were undone another way, so Undo has nothing more to do with them. A step that did nothing else goes. now: the change that was sent in place of the first. null if no step has them
  taken(f, ids, now) { let hit = false; const past = f.past.map((p) => { if (!p.to || !Object.values(p.to).some((x) => ids.includes(x.id))) return p; hit = true; const to = {}; for (const [s, x] of Object.entries(p.to)) if (!ids.includes(x.id)) to[s] = x; else if (now) to[s] = { ...x, id: now }; const { to: _, ...q } = p; return Object.keys(to).length ? { ...q, to } : q; }).filter((p) => p.w || p.to); return hit ? { ...f, past } : null; },
  // n: the step that was on the button. If something else has happened since, nothing is undone
  undo(f, n) { const p = this.last(f); if (!p || p.n !== n) return null; return { ...f, ...JSON.parse(p.s), n: f.n + 1, past: f.past.slice(0, -1) }; },

  // ---------- what comes from players ----------
  // The question for a player's initiative went out. l: id → the name of that change
  // Someone who has a number already can be asked for a new one. Then the question is in every copy too, so that going back doesn't take it away from them
  asked(f, l) { const has = new Set(f.list.filter((x) => x.ini !== undefined).map((x) => x.id)), put = (c) => ({ ...c, list: c.list.map((x) => (l[x.id] && (x.ini === undefined || c === f || has.has(x.id)) ? { ...x, ask: l[x.id] } : x)) }); return { ...put(f), past: f.past.map((p) => ({ ...p, s: JSON.stringify(put(JSON.parse(p.s))) })) }; },
  // The questions that are open: name of the change → who was asked
  asks: (f) => new Map((f ? f.list.concat((f.rolls || []).flatMap((r) => r.l)) : []).filter((x) => x.ask).map((x) => [x.ask, x])),
  // an older copy came back with a question that has been taken back since. It isn't open any more
  shut(f, open) { return { ...f, list: f.list.map((x) => { if (!x.ask || open.has(x.ask)) return x; const { ask, ...y } = x; return y; }) }; },
  // The answer. It isn't a step: it goes into every copy that Undo keeps, so taking back an earlier hit doesn't lose it. The question does too
  rolled(f, seat, ask, n) {
    const x = f && f.list.find((y) => y.k === "p" && y.seat === seat && !!ask && y.ask === ask); if (!x || !Number.isInteger(n)) return null; const put = (c) => { const g = structuredClone(c), y = g.list.find((y) => y.id === x.id); if (y && (y.ini === undefined || y.ask === ask)) this.DO.ini(g, { id: y.id, n }); return g; }; const g = { ...f, ...put(this.core(f)), n: f.n + 1 };
    g.past = f.past.map((p) => ({ ...p, s: JSON.stringify(put(JSON.parse(p.s))) })); return g;
  },
  // A player ends their turn. It says which fight and round it means, so one that comes late or twice does nothing
  endturn(f, seat, b) { const x = this.now(f); return x && f.st === "on" && x.k === "p" && x.seat === seat && f.id === b.f && f.round === b.r ? this.act(f, { t: "next", w: x.name + " ended their turn" }) : null; },

  // ---------- martial checks ----------
  // A player sizes up a monster they can see: a free d20 and their proficiency bonus, at any time. It waits beside the fight, where Undo doesn't reach. A new one from the same player takes the place of the last. null: there is no such monster for them to see
  check(f, seat, b, id) { const x = f && f.st === "on" && f.id === b.f && f.list.find((y) => y.id === b.on); return !x || x.k !== "m" || x.hid || x.out ? null : { ...f, n: f.n + 1, checks: this.swap(f.checks || [], { id, seat, on: x.id, m: this.label(f, x), d: b.d, pb: b.pb }) }; },
  // in the same place in the list, so nothing moves on the DM's screen
  swap(l, c) { const i = l.findIndex((x) => x.seat === c.seat); return i < 0 ? l.concat(c) : l.map((x, j) => (j === i ? c : x)); },
  answered(f, id) { const l = f.checks || []; return l.some((c) => c.id === id) ? { ...f, n: f.n + 1, checks: l.filter((c) => c.id !== id) } : null; },

  // ---------- checks and saves the DM asks for ----------
  // r: {id, k: what to roll, as in Live.ROLLS, dc: what it has to beat, which stays on this page, l: [{seat, and one of: ask, the question while it is open; n, their total; fail, it fails without a roll}]}. Kept beside the fight, where Undo doesn't reach. The oldest goes when there are too many
  want(f, r) { return f && f.st === "on" && r.l.length ? { ...f, n: f.n + 1, rolls: (f.rolls || []).concat(r).slice(-this.ROLLS) } : null; },
  // got: seat → the name of the question that went out
  wanted(f, id, got) { return { ...f, rolls: (f.rolls || []).map((r) => (r.id !== id ? r : { ...r, l: r.l.map((e) => (got[e.seat] ? { seat: e.seat, ask: got[e.seat] } : e)) })) }; },
  // those people are to be asked once more, and what they had doesn't count
  anew(f, id, seats) { return f && (f.rolls || []).some((r) => r.id === id && r.l.some((e) => seats.includes(e.seat))) ? { ...f, n: f.n + 1, rolls: f.rolls.map((r) => (r.id !== id ? r : { ...r, l: r.l.map((e) => (seats.includes(e.seat) ? { seat: e.seat } : e)) })) } : null; },
  unwant(f, id) { return f && (f.rolls || []).some((r) => r.id === id) ? { ...f, n: f.n + 1, rolls: f.rolls.filter((r) => r.id !== id) } : null; },
  // the answer, once, and only from the one who was asked
  made(f, seat, b) { const is = (e) => e.seat === seat && !!e.ask && e.ask === b.re; if (!f || (b.fail !== true && !Number.isInteger(b.n)) || !(f.rolls || []).some((r) => r.l.some(is))) return null; return { ...f, n: f.n + 1, rolls: f.rolls.map((r) => ({ ...r, l: r.l.map((e) => (is(e) ? { seat, ...(b.fail ? { fail: true } : { n: b.n }) } : e)) })) }; },

  // ---------- what players did ----------
  // A player says what they did to others: a: {id: the message, seat, k: "hit", "heal" or "temp", on: to whom, m: their names then, parts or n, and whatever else Live.TOLD lists for it}. It changes nothing until the DM agrees, and waits beside the fight like a martial check.
  // Damage goes to monsters and allies, healing to the party and allies. null: nobody they could mean is there, whether it is gone, hidden or was never there, or too much of theirs is waiting
  deed(f, seat, b, id) {
    if (!f || f.st !== "on" || f.id !== b.f || !f.list.some((x) => x.k === "p" && x.seat === seat) || !(b.k === "hit" ? b.parts : b.n) || (f.acts || []).filter((a) => a.seat === seat).length >= this.DEEDS) return null;
    const on = [...new Set(b.on)].map((i) => f.list.find((x) => x.id === i)).filter((x) => x && !x.hid && (b.k === "hit" ? !this.party(x) && !x.out : x.k !== "m")); if (!on.length) return null;
    return { ...f, n: f.n + 1, acts: (f.acts || []).concat({ id, seat, k: b.k, on: on.map((x) => x.id), m: on.map((x) => this.label(f, x)), ...(b.k === "hit" ? { parts: b.parts, ...(b.full ? { full: b.full } : {}) } : { n: b.n }), ...Object.fromEntries(["w", "h", "crit", "sv", "half"].filter((k) => b[k] !== undefined && b[k] !== "").map((k) => [k, b[k]])) }) };
  },
  // dealt with. same: it goes with the step that was just made
  settled(f, id, same) { return f && (f.acts || []).some((a) => a.id === id) ? { ...f, n: same ? f.n : f.n + 1, acts: f.acts.filter((a) => a.id !== id) } : null; },

  // ---------- what players may know ----------
  // This is the only place that makes the players' copy, and it is made from what is allowed, not by taking secrets out. who(seat): a player's live numbers.
  //   {id, r: round, t: whose turn (a player's id, or "dm" for every monster, hidden or not), nx: who is next (hidden ones are passed over), l: [{id, k, n: name, s: seat, hp, c: conditions, w: an ally's word, dn: down}]}
  seen(f, who = () => null) {
    if (!f || f.st !== "on") return null; const x = this.now(f), as = (y) => (!y ? "" : this.party(y) ? y.id : "dm"); let nx = null; { const g = { ...f, list: f.list.map((y) => ({ ...y })) }; for (let i = 0; i <= f.list.length * 2 && !nx && this.pass(g); i++) { const y = this.now(g); if (!y.hid) nx = y; } }
    return { id: f.id, r: f.round, t: as(x), nx: as(nx), l: f.list.filter((y) => !y.hid).map((y) => this.one(f, y, who)) };
  },
  one(f, x, who) {
    if (x.k === "m") return { id: x.id, k: "m", n: this.label(f, x), ...(x.out ? { dn: true } : {}) }; if (x.k === "a") return { id: x.id, k: "a", n: this.label(f, x), c: x.cond.slice(), w: x.word || this.word(x), ...(x.out ? { dn: true } : {}) };
    const c = x.k === "p" ? who(x.seat) : { name: x.name, hp: { c: x.hp, m: x.max, t: x.temp || 0 }, cond: x.cond }, h = c && c.hp; return { id: x.id, k: "p", n: (c && c.name) || x.name, ...(x.k === "p" ? { s: x.seat } : {}), ...(h ? { hp: { ...h }, c: (c.cond || []).concat(c.exh ? "Exhaustion " + c.exh : []) } : {}), ...((h && h.m > 0 && h.c <= 0) || x.out ? { dn: true } : {}) };
  },
  word: (x) => (x.hp <= 0 ? "Down" : x.hp >= x.max ? "Unhurt" : x.hp <= x.max / 4 ? "Nearly down" : x.hp <= x.max / 2 ? "Bloodied" : "Hurt"),
  // What a player has once everything they were sent is answered, as far as it can be known from here: resistances and halves are up to them. l: what is still open, oldest first
  after(hp, l) { let { c, m, t } = { t: 0, ...hp }; for (const b of l) { if (b.t === "hit") { const n = b.parts.reduce((a, p) => a + p.n, 0), k = Math.min(t, n); t -= k; c = Math.max(0, c - (n - k)); } else if (b.t === "heal") c = m > 0 ? Math.min(m, c + b.n) : c + b.n; else if (b.t === "temp") t = Math.max(t, b.n); } return { c, m, t }; },

  // ---------- as text ----------
  // to paste into notes, or to type into something else if this app is what broke
  text(f, who = () => null) {
    const line = (x) => { const c = x.k === "p" ? who(x.seat) || {} : { hp: { c: x.hp, m: x.max, t: x.temp || 0 }, ac: x.ac, cond: x.cond }, h = c.hp, l = [h ? h.c + (h.m ? " of " + h.m : "") + " HP" : "", h && h.t ? h.t + " temporary" : "", c.ac !== undefined && c.ac !== "" ? "AC " + c.ac : "", ...(c.cond || []), c.exh ? "Exhaustion " + c.exh : "", c.conc ? "concentrating on " + c.conc : "", x.k === "a" ? "ally" : "", x.out ? "down" : ""].filter(Boolean); return (x.id === f.turn ? "> " : "  ") + String(x.ini === undefined ? "–" : x.ini).padStart(2) + "  " + [(c.name && x.k === "p" ? c.name : this.label(f, x)) + (x.hid && x.no ? " (hidden)" : ""), ...l].join(", ") + (x.note ? " (" + x.note + ")" : ""); };
    return [f.name + (f.round ? ". Round " + f.round : ". Not started"), "", ...f.list.map(line)].join("\n");
  }
};
