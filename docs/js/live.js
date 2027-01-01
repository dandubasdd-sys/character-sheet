/* live.js: only in the party version, and used by both sides of a live game: the player's page and the DM's (dm.html). It loads before everything but log.js and needs nothing else.
   Where the relay is, whether the live part is switched on, what this device keeps for it, the connection, and the lists of what may be sent. The relay's own messages are described at the top of relay/relay.js. */
"use strict";
const Live = {
  V: 1, // the version of the messages
  FIGHTS: true, // false hides New fight on the DM's page, if fights aren't ready for a release
  dm: document.documentElement.dataset.side === "dm", // which page this is
  test: false, relay: "",
  // The party's address has its own relay. The test address, and the simulator on a computer, have theirs at the same address. Anywhere else there is none
  place(l) {
    const own = l.origin.replace(/^http/, "ws"), here = /^(localhost|127\.0\.0\.1)$/.test(l.hostname);
    if (l.hostname === "dandubasdd-sys.github.io") this.relay = "wss://union-relay.character-union.workers.dev"; else if (l.hostname === "union-test.character-union.workers.dev" || (here && /^\/[^/]*$/.test(l.pathname))) { this.relay = own; this.test = true; }
  },
  get(k, d) { try { const v = localStorage.getItem("st-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("st-" + k, JSON.stringify(v)); } catch (e) {} },
  // On for everyone since 1.5, wherever there is a relay. Five taps on the version line in Settings hide it on this device, and five more show it again, except at the test address
  on() { return this.test || this.get("live", !!this.relay) === true; },
  taps: [], tap() { const t = Date.now(); this.taps = this.taps.filter((x) => t - x < 4000).concat(t); if (this.test || this.taps.length < 5) return false; this.taps = []; this.set("live", !this.on()); if (!this.on()) this.set("side", "p"); return true; },
  // one app, which opens on the side used last
  go(side) { this.set("side", side); location.href = side === "dm" ? "dm.html" : "./"; },

  // ---------- keys and names ----------
  hex: (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), key() { return this.hex(crypto.getRandomValues(new Uint8Array(16))); },
  room() { return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  async sha(s) { return this.hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); },
  code(s) { s = String(s).toUpperCase().replace(/[^A-Z0-9]/g, ""); return /^[A-HJ-NP-Z2-9]{6}$/.test(s) ? s : ""; },
  device() { const u = navigator.userAgent, d = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(u) ? (/Mobile/.test(u) ? "Android phone" : "Android tablet") : /CrOS/.test(u) ? "Chromebook" : /Windows/.test(u) ? "Windows computer" : /Macintosh/.test(u) ? "Mac" : "Computer", b = /Edg/.test(u) ? "Edge" : /OPR|Opera/.test(u) ? "Opera" : /Firefox|FxiOS/.test(u) ? "Firefox" : /SamsungBrowser/.test(u) ? "Samsung Internet" : /Chrome|CriOS/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : ""; return d + (b ? ", " + b : ""); },

  // ---------- what may be sent ----------
  // Built from a list of allowed fields, both before it is sent and when it arrives. Anything not listed is dropped, and anything too long is cut, so neither side can be handed something it doesn't expect
  text: (max) => (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim().slice(0, max) : undefined), whole: (lo, hi) => (v) => (Number.isInteger(v) && v >= lo && v <= hi ? v : undefined), yes: (v) => (typeof v === "boolean" ? v : undefined),
  list: (f, max) => (v) => (Array.isArray(v) ? v.slice(0, max).map(f).filter((x) => x !== undefined) : undefined), row: (...f) => (v) => { if (!Array.isArray(v)) return undefined; const r = f.map((g, i) => g(v[i])); return r.includes(undefined) ? undefined : r; },
  part: (shape) => (v) => { if (!v || typeof v !== "object" || Array.isArray(v)) return undefined; const o = {}; for (const k in shape) { const x = Object.prototype.hasOwnProperty.call(v, k) ? shape[k](v[k]) : undefined; if (x !== undefined) o[k] = x; } return o; }
};
{ const { text: T, whole: N, yes: Y, list: L, row: R, part: P } = Live, H = N(-999, 9999), M = T(12), ID = (v) => (typeof v === "string" && /^[0-9a-f]{8}-[1-9]\d{0,14}$/.test(v) ? v : undefined), SIX = ["Str", "Dex", "Con", "Int", "Wis", "Cha"], SKL = ["Acr", "Ani", "Arc", "Ath", "Dec", "His", "Ins", "Inti", "Inv", "Med", "Nat", "Perc", "Perf", "Pers", "Rel", "Sle", "Ste", "Sur"], all = (keys, f) => P(Object.fromEntries(keys.map((k) => [k, f])));
  // a player's live numbers. Never notes, inventory, gold or the sheet itself
  Live.CARD = P({ name: T(60), cls: T(120), lv: N(0, 99), hp: P({ c: H, m: H, t: H }), ac: M, spd: T(60), cond: L(T(24), 20), exh: N(0, 6), conc: T(60), fx: L(T(60), 24), pp: M, dc: L(M, 2), slots: L(R(N(1, 9), N(0, 99), N(0, 99)), 9), lim: L(R(T(80), N(0, 999), N(0, 999), T(30)), 16), hd: L(R(M, N(0, 99), N(0, 99)), 3), ds: R(N(0, 3), N(0, 3)), insp: Y, init: M, initm: T(80), pb: M, res: L(T(80), 32), sv: all([...SIX, "HoS"], M), sk: all(SKL, M), miss: L((v) => (["hp", "ac", "init", "cls", "lv"].includes(v) ? v : undefined), 5), did: L(ID, 8), atk: L(R(T(40), T(16), T(30), (v) => (v === "" || Live.TYPES.includes(v) ? v : undefined)), 6) }); // did: the last changes this sheet has taken, so the DM never sees one as both taken and waiting. atk: their attacks: name, to hit, damage, its type
  // what the players' devices hear about the game: the campaign's name, and whether a session is on. Nothing else, whatever the DM side knows
  Live.VIEW = P({ name: T(60), on: Y, s: T(16), e: (v) => (typeof v === "string" && /^[0-9a-f]{8}$/.test(v) ? v : undefined) }); // s: which session this is. e: the name of what the DM's side has written down about this player
  // The fight, as players may know it: names in their order, whose turn it is, the party's hit points and conditions, a word for an ally. For a monster only its name, and that it is down once the DM has said so. It is made in fight.js, and anything else that gets into it is dropped here, on both sides
  { const F = (v) => (typeof v === "string" && /^[0-9a-f]{8}$/.test(v) ? v : undefined), W = (v) => (v === "dm" || v === "" ? v : F(v)), C = L(T(24), 20), who = { p: P({ id: F, k: T(1), n: T(60), s: (v) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : undefined), hp: P({ c: H, m: H, t: H }), c: C, dn: Y }), a: P({ id: F, k: T(1), n: T(60), c: C, w: T(40), dn: Y }), m: P({ id: F, k: T(1), n: T(60), dn: Y }) };
    Live.FIGHT = P({ id: F, r: N(1, 9999), t: W, nx: W, l: L((v) => { const o = v && ["p", "a", "m"].includes(v.k) ? who[v.k](v) : undefined; return o && o.id && o.n ? o : undefined; }, 60) }); Live.fight = (v) => { const o = v && Live.FIGHT(v); return o && ["id", "r", "t", "nx", "l"].every((k) => o[k] !== undefined) ? o : null; }; }
  // Changes, which are counted and confirmed (courier.js). A list for each kind, with what it can't do without: anything that lacks that is refused as a whole, never half read. A change is named by the courier's name and count, as in "9f2c11ab-41"
  const FT = (v) => (typeof v === "string" && /^[0-9a-f]{8}$/.test(v) ? v : undefined), must = (need, shape) => { const f = P(shape); return (v) => { const o = f(v); return o && need.every((k) => o[k] !== undefined) ? o : null; }; }, one = (...l) => (v) => (l.includes(v) ? v : undefined), A = N(1, 9999), read = (l) => (v) => { const t = v && typeof v === "object" && typeof v.t === "string" && Object.prototype.hasOwnProperty.call(l, v.t) ? v.t : "", o = t && l[t](v); return o ? { t, ...o } : null; };
  Live.TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]; Live.CONDS = ["Blinded", "Charmed", "Deafened", "Frightened", "Grappled", "Incapacitated", "Invisible", "Paralyzed", "Petrified", "Poisoned", "Prone", "Restrained", "Stunned", "Unconscious"];
  Live.ROLLS = [...SKL.map((k) => "sk:" + k), ...SIX.map((k) => "sv:" + k), ...SIX.map((k) => "ab:" + k)]; // what a DM can ask a player to roll: a skill, a save or an ability check
  const hurts = must(["n", "type"], { n: A, type: one("", ...Live.TYPES) }), parts = (v) => { const l = Array.isArray(v) && v.length && v.length <= 4 ? v.map(hurts) : [null]; return l.includes(null) ? undefined : l; };
  // what a DM may send to a player. by: who or what it comes from, as the DM typed it
  Live.DO = { hit: must(["parts"], { by: T(60), parts, crit: Y }), heal: must(["n"], { by: T(60), n: A }), temp: must(["n"], { by: T(60), n: A }), cond: must(["c"], { by: T(60), c: one(...Live.CONDS) }), uncond: must(["c"], { by: T(60), c: one(...Live.CONDS) }), push: must(["re"], { re: ID }), undo: must(["re"], { re: ID }), init: must(["f"], { f: FT }), roll: must(["k"], { k: one(...Live.ROLLS) }), say: must(["re"], { re: ID, m: T(60), w: T(120), no: Y, a: Y }) }; // roll: the DM asks for a check or a save. What it has to beat is never sent. a: it is about something the player did in the fight, and not a martial check. init: the question for initiative, in fight f. say: what a martial check on m tells this one player, or no if there is no answer. push: put it through without waiting. undo: take it back, or drop it if it is still waiting
  // what a player's device answers. how: what they chose (keep: they turned it down), or push if the DM put it through. Then what became of it: back (the DM took it back), own (they undid it), drop (taken back before it was answered), gone (it isn't in the sheet), cant (this app doesn't know that kind). hp, temp: what it did, in amounts. took: after resistances, of: before
  Live.TOLD = { took: must(["re", "how"], { re: ID, how: one("take", "half", "change", "keep", "push", "back", "own", "drop", "gone", "cant"), hp: N(-9999, 9999), temp: N(-9999, 9999), took: N(0, 99999), of: N(0, 99999), why: L(T(80), 6), fail: N(0, 3), dies: Y, dead: Y, none: Y, ended: T(60) }), please: must(["re"], { re: ID }), rolled: must(["re", "n"], { re: ID, n: N(-20, 99) }), endturn: must(["f", "r"], { f: FT, r: N(1, 9999) }), check: must(["f", "on", "d", "pb"], { f: FT, on: FT, d: N(1, 20), pb: N(-20, 40) }), made: must(["re"], { re: ID, n: N(-20, 99), fail: Y }), deed: must(["f", "k", "on"], { f: FT, k: one("hit", "heal", "temp"), on: L(FT, 12), parts, full: parts, n: A, w: T(60), h: N(-20, 99), crit: Y, sv: R(one(...SIX), N(1, 60)), half: Y }) }; // made: the roll the DM asked for, as a total, or that it fails without one. deed: what the player did to others in fight f: damage in parts, or an amount; w: with what, h: their total to hit, crit: the die showed 20, full: what someone who has lost no hit points takes instead, as with Toll the Dead, sv: the save against it and its DC, half: a save halves it. It waits for the DM. check: a martial check on a monster they can see: the die, and their proficiency bonus. please: they ask the DM to undo it. rolled: their initiative, as a total. endturn: they end their turn in round r of fight f
  Live.order = read(Live.DO); Live.answer = read(Live.TOLD);
  Live.card = (v) => { const c = Live.CARD(v); return c && c.hp ? c : null; }; Live.view = (v) => { const w = Live.VIEW(v); return w && w.on !== undefined ? w : null; }; }

// ---------- what this device keeps for live games ----------
// Its own database, so an older version of the app can still open the characters. Every store is made at the start: raising the version number would lock older versions out.
//   campaigns  DM: id → {id, name, ed, room, key, made, on, t, own}        seats     DM: "campaign/seat" → {id, camp, name, dev, hash, card, seen, t}
//   post       DM: "campaign/seat" → what was sent to that player and what they answered: see post.js. A campaign's own names the window that runs it, and only that one may change these
//   link       player: character id → {room, seat, key, name, on, t, s, p, own, at, q, told, by}. s: the session that is on, p: the one that has its "Before the session" copy. own, at: the window that holds this character's place, and since when. q, told, by: changes on their way in and out: see post.js
//   fights     DM: "campaign/fight" → a fight, with its last 100 steps for Undo: see fight.js. The same rule: only the window that runs the campaign may change it
//   monsters   DM: id → a monster of the DM's own, in the shape of monsters-2024.json (tools/monsters.mjs), and id
// The keys are what lets a device into its campaign. They stay here: never in the character, the PDF, a report or the log.
const Union = {
  db: null, STORES: ["campaigns", "seats", "fights", "monsters", "link", "post"],
  open() { return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open("union", 1); r.onupgradeneeded = () => this.STORES.forEach((s) => r.result.createObjectStore(s)); r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); this.db = null; }; d.onclose = () => { this.db = null; }; ok(d); }; r.onerror = () => no(r.error); setTimeout(() => no(new Error("This browser is not letting the app save.")), 5000); }).catch((e) => { this.db = null; throw e; })); },
  async tx(st, mode, fn) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction(st, mode), r = fn(...[].concat(st).map((s) => t.objectStore(s))); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error("not saved")); }); },
  get(st, k) { return this.tx(st, "readonly", (o) => o.get(k)); }, put(st, k, v) { return this.tx(st, "readwrite", (o) => o.put(v, k)); }, del(st, k) { return this.tx(st, "readwrite", (o) => o.delete(k)); },
  under: (p) => IDBKeyRange.bound(p + "/", p + "0", false, true), // "/" comes just before "0", so this is every key that starts with "p/"
  // reads one record, changes it and writes it in one go, so two windows can't undo each other's work. f changes the record it is given; if it returns false nothing is written, and if it returns null the record is not this window's to use. Gives back the record, or null
  edit(st, k, f) { let out = null; return this.tx(st, "readwrite", (o) => { const r = o.get(k); r.onsuccess = () => { const v = r.result, y = f(v); if (y === null) return; out = v; if (y !== false) o.put(v, k); }; }).then(() => out); },
  all(st, p) { return this.tx(st, "readonly", (o) => o.getAll(p === undefined ? undefined : this.under(p))); }
};

// ---------- the screen ----------
// A locked phone hears nothing, so during a fight the device is asked to keep its screen on. It lets go by itself whenever the page is hidden, and some devices only agree right after a tap, so it is asked again then.
// can: false if this device has no such thing, or said no even after a tap, as when its battery is nearly empty. used: when somebody last touched it
const Awake = {
  on: false, lock: null, busy: false, no: false, used: Date.now(), get can() { return !!navigator.wakeLock && !this.no; },
  want(v) { if (this.on !== !!v) { this.on = !!v; this.look(); } },
  async look(tap) {
    if (!this.on) { const l = this.lock; this.lock = null; if (l) l.release().catch(() => {}); return; } if (this.lock || this.busy || document.hidden || !navigator.wakeLock) return; this.busy = true;
    try { const l = await navigator.wakeLock.request("screen"); this.no = false; if (!this.on) l.release().catch(() => {}); else { this.lock = l; l.addEventListener("release", () => { if (this.lock === l) this.lock = null; }); } } catch (e) { if (tap && !document.hidden) this.no = true; } finally { this.busy = false; }
  }
};
document.addEventListener("visibilitychange", () => Awake.look()); for (const k of ["pointerup", "keyup"]) addEventListener(k, () => { Awake.used = Date.now(); Awake.look(true); }, true);

// ---------- the connection ----------
// One place in a room, or at a join code. It gets itself back after anything: a locked phone, a change of network, a relay that starts again. An old connection may take a minute to admit it is dead, so nobody waits for it: a new one is quicker.
//   o.url, o.hello() → the first message, o.heard(m) → every message, o.told(state, code, why)
//   states: "up", "off" (trying again; said only after a moment, so a quick change doesn't flicker), "over" (it will not try again by itself: see STOP)
class Line {
  constructor(o) {
    Object.assign(this, { ws: null, up: false, upAt: 0, over: false, rx: 0, began: 0, tries: 0, due: 0, timer: 0, soft: 0, hid: document.hidden ? Date.now() : 0, said: "" }, o); this.beat = setInterval(() => this.look(), 1000);
    this.ears = [[document, "visibilitychange", () => { if (document.hidden) this.hid = this.hid || Date.now(); else this.wake(); }], [window, "pagehide", () => { this.hid = this.hid || Date.now(); }], [window, "pageshow", () => this.wake()], [document, "resume", () => this.wake()], [window, "online", () => this.wake(true)], [window, "offline", () => this.ask(2000)]]; const n = navigator.connection; let by = n && n.type; if (n && n.addEventListener) this.ears.push([n, "change", () => { if (n.type !== by) { by = n.type; this.wake(true); } }]); // it also speaks up when only its guess at the speed changes
    this.ears.forEach(([t, k, f]) => t.addEventListener(k, f)); this.go();
  }
  go() {
    this.drop(); this.over = false; this.began = Date.now(); this.tries++; let w; try { w = this.ws = new WebSocket(this.url); } catch (e) { return this.later(); } const mine = () => w === this.ws; this.softly();
    w.onopen = () => { if (mine()) try { w.send(JSON.stringify(this.hello())); } catch (e) {} };
    w.onmessage = (e) => {
      if (!mine()) return; this.rx = Date.now(); if (e.data === "q") { this.due = 0; return; } let m; try { m = typeof e.data === "string" && e.data.length <= 70000 ? JSON.parse(e.data) : null; } catch (x) { return; } if (!m || typeof m !== "object" || typeof m.k !== "string") return;
      if (!this.up && (m.k === "in" || m.k === "wait")) { this.up = true; this.upAt = Date.now(); this.quiet(); this.tell("up"); } try { this.heard(m); } catch (x) { console.error(x); }
    };
    w.onclose = (e) => { if (!mine()) return; Log.add("live", "closed " + e.code); if (Line.STOP.includes(e.code)) { this.drop(); this.quiet(); this.over = true; return this.tell("over", e.code, e.reason); } this.later([1003, 1008, 1009].includes(e.code) ? 30000 : 0); }; // those three mean that this side broke a rule, so trying again at once won't help
  }
  quiet() { clearTimeout(this.soft); this.soft = 0; }
  drop() { clearTimeout(this.timer); this.timer = 0; const w = this.ws; this.ws = null; this.up = false; this.due = 0; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch (e) {} } }
  softly() { if (!this.soft && this.said !== "off") this.soft = setTimeout(() => { this.soft = 0; if (!this.up && !this.over) this.tell("off"); }, 1200); }
  later(ms) { const n = Math.max(0, this.tries - 1); this.drop(); if (this.shutUp) return; this.softly(); this.timer = setTimeout(() => this.go(), ms || Math.min(8000, 500 * 2 ** Math.min(n, 4)) * (0.7 + Math.random() * 0.6)); }
  tell(s, code, why) { this.said = s; if (s !== "over") Log.add("live", s === "up" ? "connected" : "connection lost"); this.told(s, code || 0, String(why || "")); }
  // is anyone there? If no answer comes in time, a new connection is made
  ask(ms) { if (!this.ws || this.ws.readyState !== 1) return; const t = Date.now() + ms; this.due = this.due ? Math.min(this.due, t) : t; try { this.ws.send("p"); } catch (e) {} }
  send(m) { if (!this.up || !this.ws || this.ws.readyState !== 1) return false; try { this.ws.send(JSON.stringify(m)); } catch (e) { return false; } if (!this.due) this.ask(5000); return true; }
  look() {
    const t = Date.now(); if (this.over || !this.ws) return; if (this.up && this.tries && t - this.upAt > 10000) this.tries = 0;
    if ((!this.up && t - this.began > 10000) || (this.due && t > this.due)) { Log.add("live", "no answer"); return this.go(); } if (this.up && !this.due && t - this.rx > 20000) this.ask(10000);
  }
  // back on screen, or on another network. A short look at another app only needs a quick question; after anything longer a new connection comes at once
  wake(net) {
    if (this.over || document.hidden) return; const t = Date.now(), away = this.hid ? t - this.hid : 0; this.hid = 0; if (!net && !away) return;
    if (this.up && t - this.rx < 2500) return this.ask(2000); if (!net && this.up && away < 5000) return this.ask(2000); if (!this.up && this.ws && t - this.began < 2500) return; this.tries = 0; this.go();
  }
  end() { this.shutUp = true; clearInterval(this.beat); this.ears.forEach(([t, k, f]) => t.removeEventListener(k, f)); this.over = true; this.drop(); this.quiet(); }
}
// what the relay means by closing: 1000 done, 4001 opened somewhere else, 4002 the app is too old, 4003 needs the host password, 4004 that code means nothing, 4005 not in this party, 4007 the DM said no, 4008 too many wrong passwords, 4009 ask for another code
Line.STOP = [1000, 4001, 4002, 4003, 4004, 4005, 4007, 4008, 4009];

Live.place(location);
if (!Live.dm && /\/dm\.html$/.test(location.pathname)) { Live.lost = true; Live.set("side", "p"); history.replaceState(null, "", "./"); } // the DM's page isn't on this device yet and couldn't be fetched
else if (!Live.dm && Live.on() && Live.get("side", "p") === "dm") location.replace("dm.html");
