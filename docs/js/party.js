/* party.js: only in the party version. The player's side of a live game: joining, the bar that says how it is going, this character's live numbers for the DM, and the prompts for what the DM sends.
   A change from the DM waits until it is answered. What it then does to the sheet is done by the same code as anything the player types in; the order in which it is saved and answered is in post.js. */
"use strict";
const Party = {
  me: Live.key(), id: null, link: null, line: null, tk: null, dm: false, sent: "", t: 0, last: 0, over: null, html0: "", held: false, bye: null, kept: 0, HOURS12: 432e5, AWAY: 18e5,
  // ---------- this character's place in a campaign ----------
  async start() {
    const id = S.id; if (!Live.on() || !Live.relay || !id) return this.stop(); if (this.id === id && this.line && !this.over) { this.sent = ""; this.soon(); this.tk.back(); return this.draw(); }
    this.stop(); this.id = id; const mine = (this.begun = (async () => { const l = await Union.get("link", id).catch(() => null); if (this.id !== id || !Live.on()) return false; this.link = l || null; if (l) await this.claim(); return this.id === id && !!l && this.link === l; })()); if (await mine) { this.pile = Date.now(); this.connect(); this.tk.back(); this.fresh(); } this.draw();
  },
  stop() { if (this.line) this.line.end(); clearTimeout(this.t); Turns.f = Turns.out = null; Turns.knew = false; Deeds.reset(); Object.assign(this, { id: null, link: null, line: null, tk: null, dm: false, sent: "", t: 0, over: null, free: false }); this.draw(); },
  // The newest window with this character holds its place. Only that one may take changes and answer them, and it is checked in every write
  // since: when the connection was begun that the relay has just let in. If another window has taken the place after that, this news is old, and that window stays
  async claim(since) {
    let old = false; const id = this.id, l = await Union.edit("link", id, (v) => { if (!v) return null; if (since && v.own && v.own !== this.me && v.at > since) { old = true; return null; } if (v.own !== this.me) v.at = Date.now(); v.own = this.me; if (!Courier.sound(v.q)) v.q = Courier.fresh(); if (!Courier.thing(v.told)) v.told = {}; }).catch(() => { this.free = true; return null; }); if (this.id !== id || !this.link) return; if (old) return this.gaveWay(); if (l) this.know(l); if (!this.tk) this.tk = this.taker(id);
  },
  know(v) { const { name, on, t, s, ...o } = v; Object.assign(this.link, o); }, // those four are newer here than what was saved
  async edit(id, f) {
    let not = false; const l = await Union.edit("link", id, (v) => { if (!v || v.own !== this.me) { not = !!v; return null; } if (this.id === id && this.link) { const { name, on, t, s } = this.link; Object.assign(v, { name, on, t, s }); } return f(v); });
    if (this.id !== id || !this.link) return null; if (l) this.know(l); else if (not && !this.over) this.gaveWay(); return l;
  },
  gaveWay() { if (!this.over) this.over = [4001, ""]; if (this.line) { this.line.drop(); this.line.over = true; } this.draw(); },
  taker(id) {
    const here = () => S.ready && S.id === id && this.id === id;
    return new Taker({ link: () => (this.id === id ? this.link : null), edit: (f) => this.edit(id, f), done: () => (here() ? S.x.live || [] : null), first: () => (here() ? this.first() : false), save: async () => here() && (await Save.now()) === true, send: (m) => this.id === id && !!this.line && this.line.send(m), shown: () => { if (this.id !== id) return; this.soon(); this.draw(); }, oops: (e) => { console.error(e); Log.add("live", "a change stopped: " + String((e && e.message) || e).slice(0, 80)); }, back: (n, note) => (here() ? this.giveBack(n, note) : null), apply: (b, how, note) => (here() ? this.apply(b, how, (r) => { if (!S.x.live) S.x.live = []; return note(r); }) : null) });
  },
  // The sheet as it was before this session, kept in History, where the last three such copies stay. Until it is saved, nothing the DM sends is applied
  async first() { const id = this.id, l = this.link; if (!l) return false; const s = l.s || ""; if (!l.on || l.p === s) return true; return (await Save.point("Before the session", "s" + s)) && !!(await this.edit(id, (v) => { v.p = s; })); },

  // ---------- two windows with the same character ----------
  // Only the window that holds the character's place may save it, and only on top of what it knows to be there. was: the character as it was last read or saved by this window, or null if that isn't known, as after going back in History. begun, opening: until it is settled who has the place, and what was read, saves wait
  was: null, next: null, tied: false, begun: null, opening: null, opened: null, free: false, moving: false, reading: false, used: 0, rival: 0,
  mark: (r) => r.delta + JSON.stringify([r.x, r.notes]),
  async holds(id) { if (this.free) return true; let l; try { l = await Union.get("link", id); } catch (e) { return true; } this.tied = !!l; if (!l || !l.own || l.own === this.me) return true; this.rival = l.at || 0; if (this.id === id && this.link) { const { name, on, t, s } = l; Object.assign(this.link, { name, on, t, s }); } return false; }, // only the other window hears when a session ends. free: this browser didn't let the place be written down, so nobody is kept from saving
  async keepSheet(f, id, rec) {
    for (let b, o; b !== this.begun || o !== this.opening; ) { b = this.begun; o = this.opening; await b; await o; } if (!Live.on() || this.id !== id || !Store.db) return f(); if (rec !== S.rec) throw Object.assign(new Error("The character was opened again meanwhile."), { again: true }); // so this is the sheet from before that. Whatever counts on this save has to hear that nothing was written
    if (!(await this.holds(id))) { await this.lost(); throw new Error("This character is open in another window."); }
    let late = false; const old = this.was, game = !!this.link || this.tied; // a character that is in no game saves as it always has: the last window to save wins
    try { await Store.tx("chars", "readwrite", (o) => { const r = o.get(id); r.onsuccess = () => { if (game && r.result && this.was !== null && this.mark(r.result) !== this.was) { late = true; return; } this.was = this.mark(rec); o.put(rec, id); }; }); } catch (e) { this.was = old; throw e; }
    if (late) { this.fresh(true); throw new Error("This character was changed in another window."); }
  },
  // Something was to be saved here while another window has the place. Outside a session, the window being used takes it back: the one that was touched since the other took it. During one, the player says so, because the DM sees the other one
  async lost() {
    if (!this.link) { this.link = (await Union.get("link", this.id).catch(() => null)) || null; if (!this.link) return; this.tk = this.taker(this.id); } if (!this.session() && !document.hidden && this.used > this.rival) { setTimeout(() => this.takeOver(true)); return; }
    this.gaveWay();
  },
  async takeOver(say) { if (this.moving) return; this.moving = true; try { const id = this.id; this.over = null; await (this.begun = this.claim()); if (this.id !== id || !this.link) return; if (this.line) this.line.go(); else this.connect(); this.draw(); await this.fresh(say); if (Save.state === "failed" && S.ready && S.id === id) await Save.now(); } finally { this.moving = false; } }, // if the other window changed nothing, what was typed here still counts
  // reads the character again if another window has saved it since this one did. say: something typed here is lost by that
  async fresh(say) {
    const id = this.id; if (this.reading || !this.link || this.was === null || S.id !== id || !S.ready) return; const r = await Store.get("chars", id).catch(() => null); if (!r || this.was === null || this.mark(r) === this.was || this.id !== id || S.id !== id || !S.ready || this.reading) return;
    this.reading = true; try { const v = S.view, y = scrollY; await openId(id); if (S.ready && S.id === id) { UI.go(v); scrollTo(0, y); toast("This character was changed in another window, so it was opened again." + (say ? " Make your last change once more." : "")); } } finally { this.reading = false; }
  },
  connect() {
    if (this.line) this.line.end(); const l = this.link; this.over = null; this.dm = false;
    this.line = new Line({ url: Live.relay + "/r/" + l.room, hello: () => ({ k: "hello", v: Live.V, role: "p", id: l.seat, key: l.key }), heard: (m) => this.heard(m), told: (s, code, why) => this.told(s, code, why) });
  },
  told(s, code, why) {
    this.dm = false; this.sent = ""; if (s === "up") { this.over = null; this.pile = Date.now(); } // after every new connection, "here" follows and the numbers go again: a change may have been sent into a dead one
    if (s === "over") { this.over = [code, why]; if (code === 1000 || (code === 4005 && why !== "not in this party")) this.forget(this.id); if (code === 1000 && this.bye) this.bye(true); } this.bar(); // "not in this party" may only mean that the relay has forgotten the campaign, so the link stays until the player says otherwise
  },
  heard(m) {
    const l0 = this.session();
    if ((m.k === "do" || m.k === "ok") && m.from === "dm") return this.tk && this.tk.arrive(m); if (m.k === "in") return (this.begun = this.claim(this.line.began)).then(() => this.fresh()).then(() => this.tk && this.tk.back()); // the relay has just given this window the place
    if (m.k === "here" && Array.isArray(m.b)) { const is = m.b.includes("dm"); if (is && !this.dm) { this.dm = true; this.sent = ""; this.soon(); } this.dm = is; if (is && this.tk) this.tk.back(); this.tick(); }
    else if (m.k === "now" && m.from === "dm" && m.b && m.b.view) { const w = Live.view(m.b.view), l = this.link; if (!w || !l) return; l.name = w.name || l.name; l.on = w.on; l.s = w.s || ""; l.t = Date.now(); this.keep(); if (!w.on) Turns.hear(false); if (w.e && l.old) this.recall(w.e); if (w.on && this.tk) this.tk.queue(() => S.ready && S.id === this.id && this.first()); this.sent = ""; this.soon(); } // the DM's screen says this when it has just connected, so it may have missed the last numbers
    else if (m.k === "now" && m.from === "dm" && m.b && m.b.fight !== undefined && l0) Turns.hear(m.b.fight); this.bar();
  },
  // This character has been in this game before, and its sheet still says what it took then. The last answers may never have reached the DM, so they go once more. e: the DM's record they belong to; what another game did stays here
  recall(e) { const tk = this.tk; if (tk) tk.queue(() => this.edit(this.id, (v) => { delete v.old; for (const k in v.told) if (k.startsWith(e + "-")) delete v.told[k]; })).then(() => tk.back()); },
  forget(id) { if (this.id === id) this.link = null; if (Live.get("linked", false) || Live.on()) return Union.del("link", id).catch(() => {}); },
  keep() { this.kept = Date.now(); return this.edit(this.id, () => true).catch(() => {}); },
  // link.t is when the DM's screen was last there. It may be away for a while without ending the session. But if it has been gone for half an hour, the session was ended while nobody here could hear it
  tick() { const l = this.link, t = Date.now(); if (!l || !this.line) return; if (this.over && this.over[0] === 4001) return this.holds(this.id).then(() => this.bar()); if (this.dm) { l.t = t; if (t - this.kept > 6e4) this.keep(); } else if (l.on && this.line.up && t - (l.t || 0) > this.AWAY) { l.on = false; this.keep(); } if (this.tk) { if (this.tk.stuck) this.tk.back(); if (this.dm) this.tk.nudge(); } this.bar(); },
  session() { const l = this.link; return !!l && !!l.on && Date.now() - (l.t || 0) < this.HOURS12; },
  busy() { return this.session() && !this.over; },

  // ---------- the live numbers ----------
  card() {
    const p = (n) => plain(txt(n)).trim(), m = Math.round(hpMax()) || 0, a = acNow(), iv = mods("init", ""), row = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)).filter(Boolean), marks = (k) => row(3, (i) => on("Death Save " + k + i)).length, s = (v) => String(v === undefined || v === null ? "" : v);
    const cur = val("HP Current") === "" ? m : Math.round(num("HP Current")), D = S.x.dmg || {}, names = (k) => DMG.filter((t) => D[t[0]] === k).map((t) => t[1].toLowerCase()).join(", "), fx = active().filter((f) => (f.res || []).length).map((f) => (f.res.includes("all") ? "all damage" : f.res.join(", ")) + " (" + f.n + ")");
    const c = {
      name: p("PC Name") || "Unnamed character", cls: p("Class and Levels"), lv: Math.round(num("Character Level")), hp: { c: cur, m, t: Math.round(num("HP Temp")) }, ac: a.n === undefined ? "" : s(a.n), spd: s(speedNow().v),
      cond: S.x.cond.slice(), exh: S.x.exh || 0, conc: s(S.x.conc), fx: fxOn().filter((f) => f.n !== S.x.conc).map((f) => f.n + (f.lab ? ", " + f.lab : "")), pp: s(passive("Perc")), dc: [...new Set([1, 2].map((i) => p("Spell save DC " + i)).filter(Boolean))],
      slots: slots().filter((x) => x.max).map((x) => [x.l, x.max, x.used]), lim: row(16, (i) => { const n = p("Limited Feature " + i); return n && [n, Math.round(num("Limited Feature Max Usages " + i)), Math.round(num("Limited Feature Used " + i)), p("Limited Feature Recovery " + i)]; }), hd: row(3, (i) => num("HD" + i + " Level") && ["d" + s(val("HD" + i + " Die")), Math.round(num("HD" + i + " Level")), Math.round(num("HD" + i + " Used"))]),
      ds: [marks("Success"), marks("Fail")], insp: on("Inspiration"), init: p("Initiative bonus"), initm: [iv.net > 0 ? "advantage" : iv.net < 0 ? "disadvantage" : ""].concat(iv.add.map(([n, v]) => dstr(String(v)) + " " + n)).filter(Boolean).join(", "), pb: p("Proficiency Bonus"),
      res: [].concat(names("i") ? "Immune: " + names("i") : [], names("v") ? "Vulnerable: " + names("v") : [], row(6, (i) => p("Resistance Damage Type " + i) && "Resists: " + p("Resistance Damage Type " + i)), fx.map((x) => "Resists: " + x)),
      sv: Object.fromEntries(abMods().map(([k]) => [k, p(k + " ST Mod")])), sk: Object.fromEntries(SK.map(([k]) => [k, p(skillField(k))])), miss: this.missing().map((x) => x[0]), did: (S.x.live || []).filter((n) => n.st && this.link && (this.link.told || {})[n.id]).slice(-8).map((n) => n.id), atk: this.hits()
    };
    return Live.card(c);
  },
  // up to six attacks: the weapons, then cantrips that deal damage. [name, to hit, damage, its type]
  hits() {
    const one = (s) => plain(String(s || "")).replace(/\s+/g, " ").trim(), l = [1, 2, 3, 4, 5].map((i) => "Attack." + i + ".").map((a) => [one(txt(a + "Weapon") || txt(a + "Weapon Selection")), one(txt(a + "To Hit")), one(txt(a + "Damage")), Deeds.type(txt(a + "Damage Type"))]).filter((x) => x[0]), has = new Set(l.map((x) => x[0].toLowerCase()));
    for (const g of spellList()) for (const s of g.sp) { const n = one(s.n.replace(/\*|\s*\(R\)/g, "")); if (s.lvl || l.length > 5 || has.has(n.toLowerCase())) continue; const r = castable(g, s).r(0), q = r.rolls.find((x) => x.t); if (!q) continue; has.add(n.toLowerCase()); l.push([n, r.atk && g.atk ? one(g.atk) : s.save && g.dc ? one(g.dc + " " + s.save) : "", q.e, Live.TYPES.includes(q.t) ? q.t : ""]); } return l.slice(0, 6).map(([a, b, c, d]) => [a.slice(0, 40), b.slice(0, 16), c.slice(0, 30), d]);
  },
  // what the DM needs and this sheet doesn't have
  missing() { return [["hp", "maximum hit points", !(hpMax() > 0)], ["ac", "Armor Class", txt("AC") === ""], ["init", "initiative bonus", txt("Initiative bonus") === ""], ["cls", "class", !plain(txt("Class and Levels")).trim()], ["lv", "level", !(num("Character Level") > 0)]].filter((x) => x[2]); },
  // at most once a second, only when something is different, and only while the DM is there
  soon() { if (!this.line || !this.dm || this.t) return; this.t = setTimeout(() => { this.t = 0; this.push(); }, Math.max(60, 1000 - (Date.now() - this.last))); },
  // what a hit did is not shown before it is saved, so the tile and its list never disagree. But the DM isn't kept waiting for long
  push() { if (!S.ready || S.id !== this.id || !this.dm || !this.line) return; if (!this.tk || !this.tk.owes().length) this.owed = 0; else if (Date.now() - (this.owed = this.owed || Date.now()) < 3000) return this.soon(); let c; try { c = this.card(); } catch (e) { console.error(e); return; } const j = JSON.stringify(c); if (!c || j === this.sent) return; if (this.line.send({ k: "now", b: { card: c } })) { this.sent = j; this.last = Date.now(); } },
  // two windows with this character and no session: the one being looked at takes the place, so the DM finds it when a session starts
  async back() { const id = this.id, o = this.over; if (document.hidden || !Live.on() || !id || this.moving || (o && o[0] !== 4001) || (!o && (await this.holds(id))) || this.id !== id) return; if (!this.session()) this.takeOver(); else if (!o) this.lost(); },
  still() { if (this.line && this.dm && !document.hidden && Date.now() - this.last > 25000 && this.line.send({ k: "now", b: { here: 1 } })) this.last = Date.now(); },

  // ---------- changes from the DM ----------
  // Does what the DM sent to the sheet, with the same code as the player's own buttons, and says in the same moment what it did. how: {k: take, half, change or push, n: the amount they typed, yes: which resistances with a condition apply}
  // A note keeps what undoing it needs: r, what the hit points did, and c, what became of concentration. c.dc: a save is still to be made. see: put through by the DM, and the player hasn't seen it yet
  async apply(b, how, note) {
    if (b.t !== "hit") return this.applyOther(b, how, note); const w = this.sum(b, how), a = { how: how.k, took: w.took, of: w.raw, why: w.why, hp: 0, temp: 0 }, mark = how.k === "push" ? { see: { t: this.what(b) } } : {}; if (!w.took) return this.said("Took no damage.", how, note({ ...mark, a }));
    const r = await hpRun("Took " + w.took + " damage", { hit: w.took, ...(b.crit ? { crit: 1 } : {}) }); if (!r) return; const c = hitConc(r, w.took);
    if (mark.see) mark.see.m = "Took " + w.took + hitText(r, b.crit) + (c.lost ? " Concentration on " + c.lost + " ends." : "");
    const n = note({ ...mark, r: { ...hpBack(r), none: r.none }, ...(c.lost || c.dc ? { c } : {}), a: { ...a, hp: r.hp, temp: r.t1 - r.t0, fail: r.on.filter((n) => /Fail/.test(n)).length, ...(r.dies ? { dies: true } : {}), ...(r.dead ? { dead: true } : {}), ...(r.none ? { none: true } : {}), ...(c.lost ? { ended: c.lost } : {}) } });
    if (c.lost) UI.draw(); this.said("Took " + w.took + " damage" + hitText(r, b.crit) + (c.lost ? " Concentration on " + c.lost + " ends." : ""), how, n);
  },
  // healing, temporary hit points and conditions. For temporary ones, a push takes the larger pool, because they don't add up
  async applyOther(b, how, note) {
    const no = how.k === "keep", n = how.k === "change" ? how.n : b.n; let m, r = null, q = null;
    if (no) m = b.t === "temp" ? "Kept what you had." : b.t === "cond" ? b.c + " left off." : "Still " + b.c + "."; else if (b.t === "cond" || b.t === "uncond") { q = condSet(b.c, b.t === "cond"); m = b.t === "cond" ? "You are " + b.c + "." + (q.lost ? " Concentration on " + q.lost + " ends." : "") : b.c + " is over."; }
    else if (b.t === "heal" && !n) m = "No healing."; else { r = await hpRun(b.t === "heal" ? "Healed " + n : "Temporary hit points", b.t === "heal" ? { heal: n } : { temp: n, ...(how.k === "push" ? { keep: 1 } : {}) }); if (!r) return; m = b.t === "heal" ? "Healed " + r.hp + "." + (!r.h0 && r.h1 ? " You are back up." : "") : r.t1 + " temporary hit points."; }
    const x = note({ ...(how.k === "push" ? { see: { t: this.what(b), m } } : {}), ...(r ? { r: hpBack(r) } : {}), ...(q ? { q } : {}), a: { how: how.k, hp: r ? r.hp : 0, temp: r ? r.t1 - r.t0 : 0, ...(b.n ? { took: !r ? 0 : b.t === "heal" ? r.hp : r.t1, of: b.n } : {}), ...(q && q.lost ? { ended: q.lost } : {}) } }); if (q) extras("Conditions"); else this.draw(); this.said(m, how, x);
  },
  // the player's own answer can be taken back for as long as the message is there
  said(m, how, n) { const tk = this.tk; if (how.k !== "push" && !how.quiet) toast(m, "Undo", () => tk.own(n.id)); },
  // A failed death save that has been wiped since, by healing or a rest, is not this change's any more: undoing it later must not take away a newer one
  wiped() { for (const n of (S.ready && S.x.live) || []) if (n.r && (n.r.on || []).some((k) => !on(k))) { n.r.wiped = (n.r.wiped || []).concat(n.r.on.filter((k) => !on(k))); n.r.on = n.r.on.filter((k) => on(k)); } },
  async giveBack(n, note) { const r = n.r ? await hpRun("Undid a change", { back: n.r }) : { hp: 0, t0: 0, t1: 0, on: [] }; if (!r) return; for (const k of r.on) { const m = (S.x.live || []).findLast((x) => x.st && x.r && (x.r.wiped || []).includes(k)); if (m) { m.r.on.push(k); m.r.wiped = m.r.wiped.filter((y) => y !== k); } } if (n.c) { concBack(n.c); delete n.c.dc; } if (n.q) condBack(n.q); delete n.see; note({ hp: r.hp, temp: r.t1 - r.t0 }); UI.draw(); toast((r.hp || r.t1 !== r.t0) && !r.none ? "Undone. You are at " + r.h1 + " hit points." : "Undone."); },
  // what a hit comes to on this sheet. Half is taken from the whole amount first, rounded down, and only then come resistances
  sum(b, how) {
    if (how.k === "change") return { took: how.n, raw: b.parts.reduce((a, p) => a + p.n, 0), why: [], ask: [] }; let a = 0, h = 0; const yes = how.yes || {};
    const w = weigh(b.parts.map((p, i) => { a += p.n; const n = how.k === "half" ? Math.floor(a / 2) - h : p.n; if (how.k === "half") h += n; return { n, type: p.type, i, ...(yes[i] === undefined ? {} : { yes: yes[i] }) }; })); w.raw = a; return w;
  },
  what: (b) => (b.t === "hit" ? (b.crit ? "Critical hit: " : "") + b.parts.map((p) => p.n + (p.type ? " " + p.type : "")).join(" and ") + " damage" : b.t === "heal" ? b.n + " healing" : b.t === "temp" ? b.n + " temporary hit points" : b.t === "cond" ? b.c : b.c + " ends"),
  waits() { return this.tk && S.ready && S.id === this.id && Live.on() && !this.over ? this.tk.waits : []; },

  // ---------- prompts ----------
  // One at a time. First what is left of a change that is in the sheet: a hit the DM put through, or a save to keep concentration. Then the oldest change that waits for an answer
  now() {
    if (!this.tk || !S.ready || S.id !== this.id || !Live.on() || this.over) return null; const D = (S.x.live || []).filter((n) => n.st), see = D.find((n) => n.see); if (see) return { k: "see", id: "see " + see.id, n: see };
    const c = D.find((n) => n.c && n.c.dc && n.c.on === S.x.conc); if (c) return { k: "conc", id: "conc " + c.id, n: c };
    const w = this.waits(), i = w[0], q = this.asked(); if (q && !(this.typing && w.some((x) => x.id === this.pid))) return { k: "init", id: q.id, i: q }; /* but not on top of an amount that is being typed */ if (w.length < 2 && Date.now() - this.pile > 4000) this.pile = 0; const c1 = !i ? null : this.pile && w.length > 1 && !this.typing ? { k: "list", id: "list " + w.map((i) => i.id).join(), l: w } : { k: "ask", id: i.id, i }, a = this.tk.says.find((x) => !x.b.a);
    return a && (!c1 || c1.id === this.shut) ? { k: "say", id: a.id, i: a } : c1; // the answer to a martial check never pushes aside a hit that is being worked out, but a hit that was closed doesn't hold it up
  },
  // the DM asks for initiative, a check or a save. Once it is closed, to look at the sheet first, it keeps only its line in the bar, so a hit that comes meanwhile isn't held up. shut: the closed ones instead
  asked(shut) { return (this.tk && S.ready && S.id === this.id && Live.on() && !this.over && this.session() && this.tk.asks.find((i) => Turns.shut.has(i.id) === !!shut)) || null; },
  // pile: when the app was opened, the phone unlocked or the connection came back. Two or more changes that had piled up until then come as one list
  pile: 0, hid: 0, at: null,
  awake() { if (document.hidden) this.hid = Date.now(); else if (this.hid) { if (Date.now() - this.hid > 3000) { this.pile = Date.now(); this.draw(); } this.hid = 0; } },
  // is what is on the screen still to be answered?
  open(o) { if (!o || !S.ready || S.id !== this.id || this.over) return false; const n = o.n; return o.k === "init" || o.k === "say" ? this.tk.asks.concat(this.tk.says).some((i) => i.id === o.id) : o.k === "see" ? !!n.see && !!n.st : o.k === "conc" ? !!(n.st && n.c && n.c.dc && n.c.on === S.x.conc) : (o.l || [o.i]).some((i) => this.waits().some((w) => w.id === i.id)); },
  // drawn at once, and again as soon as the engine has said where it leaves the hit points. It lies under any dialog that is open
  async prompt() {
    const e = $("#lask"); if (!e) return; const n = ++this.pn, o = this.now(); if (!o || this.shut === o.id) { if (!o) this.shut = ""; this.pid = ""; return this.put(e, ""); }
    if (o.k === "init") return this.put(e, Turns.ask(o), o.id, o); if (o.k === "say") { Turns.out = null; return this.put(e, Turns.said(o.i.b), o.id, o); } if (o.k !== "ask") return o.k === "list" ? this.pileAsk(e, o, n) : this.put(e, o.k === "see" ? this.seen(o.n) : this.concAsk(o.n), o.id, o); const y = 200 - (Date.now() - o.i.t); if (y > 0 && this.pid !== o.id) { clearTimeout(this.pw); this.pw = setTimeout(() => this.prompt(), y); return this.put(e, ""); } // a change that is taken back at once doesn't flash up
    if (this.pid !== o.id) { this.yes = {}; this.typing = false; } const b = o.i.b; if (b.t === "cond" || b.t === "uncond") return this.put(e, this.condAsk(b), o.id, o);
    const hit = b.t === "hit", w = !hit ? { took: b.n } : this.sum(b, { k: "take", yes: this.yes }), h = hit ? this.sum(b, { k: "half", yes: this.yes }) : w, key = JSON.stringify([o.id, w.took, h.took, val("HP Current"), val("HP Temp"), hpMax()]), draw = () => { const s = this.key === key ? this.to : null; this.put(e, hit ? this.hitAsk(o.i, w, h, s) : this.gainAsk(b, s), o.id, o); }; draw(); if (this.key === key) return;
    let r = null; try { r = await hpSee([hit ? { hit: w.took, ...(b.crit ? { crit: 1 } : {}) } : b.t === "heal" ? { heal: b.n } : { temp: b.n }]); } catch (x) { return; } if (n !== this.pn) return; this.key = key; this.to = r[0]; draw();
  },
  // the list, and where all of it leaves the hit points: worked out by the engine one after the other, as they will be applied
  async pileAsk(e, o, n) {
    // one that changes what the others do: Petrified, or whatever ends the concentration that gives a resistance. Then no total is right, and they are gone through one by one
    const mixed = (z) => o.l.some(({ b }) => (b.t === "cond" || b.t === "uncond") && rule("conds") && (condFx(b.c).res || []).length) || (fxOn().some((f) => f.mine && ((f.res || []).length || f.hp)) && (o.l.some(({ b }) => b.t === "cond" && OUT.test(b.c)) || (z || []).slice(0, -1).some((x) => !x.h1 && !x.none)));
    const l = o.l.map((i) => i.b).filter((b) => b.t === "hit" || b.t === "heal" || b.t === "temp").map((b) => (b.t === "hit" ? { hit: this.sum(b, { k: "take" }).took, ...(b.crit ? { crit: 1 } : {}) } : b.t === "heal" ? { heal: b.n } : { temp: b.n, keep: 1 })), key = JSON.stringify([o.id, l, val("HP Current"), val("HP Temp"), hpMax()]);
    const draw = () => { const r = this.key === key ? this.to : null, m = mixed(r), z = !m && r && r.at(-1); this.put(e, this.box("<h2>While you were away</h2><ul>" + o.l.map(({ b }) => "<li><b>" + this.what(b) + "</b>" + (b.by ? " from " + esc(b.by) : "") + "</li>").join("") + "</ul>" + (z && !z.none ? "<p>All of it leaves you at <b>" + z.h1 + " hit points</b>" + (z.t1 ? " and " + z.t1 + " temporary" : "") + ".</p>" : "") + (!m && r && r.some((x) => x.dies) ? '<p class="warn">Taking all of it kills you outright.</p>' : "") + (m ? '<p class="hint">One of these changes what another one does, so take them one by one.</p><div class="btns">' + this.b("each", "One by one", "main") + "</div>" : '<div class="btns">' + this.b("all", "Accept all", "main") + this.b("each", "One by one") + '</div><p class="hint">To take half, or change something, go one by one.</p>'), 1), o.id, o); };
    draw(); if (this.key === key || !l.length) return; let r = null; try { r = await hpSee(l); } catch (x) { return; } if (n !== this.pn) return; this.key = key; this.to = r; draw();
  },
  async acceptAll(l) {
    const tk = this.tk, done = []; for (const i of l) { if (!this.waits().some((w) => w.id === i.id)) continue; if (!(await tk.take(i.id, { k: i.b.t === "temp" && i.b.n <= num("HP Temp") ? "keep" : "take", quiet: true }))) break; done.push(i.id); }
    if (done.length) toast(done.length + " taken." + (val("HP Current") === "" ? "" : " You are at " + num("HP Current") + " hit points."), "Undo", async () => { for (const id of done.reverse()) await tk.own(id); });
  },
  b(k, t, c) { return '<button type="button" class="' + (c || "") + '" data-la="' + k + '"' + (this.going ? " disabled" : "") + ">" + t + "</button>"; },
  head(b) { return "<h2>" + this.what(b) + "</h2><p>From " + esc(b.by || "your DM") + "</p>"; },
  typeAsk(b, t) { return this.box(this.head(b) + '<label class="fl"><span>' + t + '</span><input id="lamt" inputmode="numeric" maxlength="4" autocomplete="off"></label><div class="btns">' + this.b("typed", "Take that", "main") + this.b("untype", "Back") + "</div>"); },
  condAsk(b) { const has = S.x.cond.includes(b.c), yes = b.t === "cond"; return this.box(this.head(b) + '<p class="hint">' + (yes ? (has ? "You already have this. " : "") + esc(condText(b.c)) : has ? "" : "It isn't on your sheet.") + '</p><div class="btns">' + this.b("take", "OK", "main") + this.b("keep", yes ? "Doesn't apply" : "Keep it") + "</div>", 1); },
  gainAsk(b, s) {
    if (b.t === "heal") return this.typing ? this.typeAsk(b, "How much you heal") : this.box(this.head(b) + '<div class="btns">' + this.b("take", !s ? "Heal " + b.n : s.hp ? "Heal " + s.hp + ", up to " + s.h1 : "OK, already at full", "main") + this.b("change", "Change") + "</div>", 1);
    const t = num("HP Temp"), more = b.n > t; return this.box(this.head(b) + (t ? '<p class="hint">You have ' + t + ". They don't add up: you keep one or the other.</p>" : "") + '<div class="btns">' + (more ? this.b("take", "Take " + b.n + (t ? " instead of " + t : ""), "main") + (t ? this.b("keep", "Keep " + t) : "") : this.b("keep", "Keep " + t, "main") + this.b("take", "Take " + b.n + " instead")) + "</div>", 1);
  },
  hitAsk(i, w, h, s) {
    const b = i.b, B = (...x) => this.b(...x), c = S.x.conc, end = s && !s.none && s.h1 === 0; let x = this.head(b); if (this.typing) return this.typeAsk(b, "What you take after everything, 0 for nothing");
    if (w.took !== w.raw) x += '<p class="hint">Your sheet makes it ' + w.took + (w.why.length ? " (" + esc(w.why.join(", ")) + ")" : "") + ".</p>";
    this.sum(b, { k: "take" }).ask.forEach(([p, t]) => { const n = p.i; x += '<label class="ck"><input type="checkbox" data-ly="' + n + '"' + (this.yes[n] ? " checked" : "") + "> <span>Half of the " + esc(p.type) + ": your sheet lists " + esc(t) + "</span></label>"; });
    if (c && w.took) x += '<p class="hint">' + (end ? "That ends your concentration on " + esc(c) + "." : s && rule("conc") ? "After it comes a save to keep " + esc(c) + "." : "") + "</p>"; if (s && s.dies) x += '<p class="warn">Taking all of it kills you outright.</p>';
    return this.box(x + '<div class="btns">' + B("take", "Take " + w.took + (s && !s.none && w.took ? (!s.h0 && s.fail ? (b.crit ? ", two failed death saves" : ", a failed death save") : s.h1 < s.h0 ? ", down to " + s.h1 : ", still " + s.h1) : ""), "main") + (w.took ? B("half", "Half, take " + h.took) : "") + B("change", "Change") + "</div>" + '<p class="hint">Used a reaction, like Shield? Tell your DM first, then answer.</p>', 1);
  },
  seen(n) { const i = this.tk.inbox.find((x) => x.id === n.id), by = i ? i.b.by : (this.link.by || {})[n.id]; return this.box("<h2>Your DM put this through</h2><p>" + esc(n.see.t) + (by ? " from " + esc(by) : "") + ". " + esc(n.see.m || "You took none of it.") + '</p><div class="btns"><button type="button" class="main" data-la="fine">OK</button><button type="button" data-la="please">Ask to undo</button></div>'); },
  concAsk(n) { return this.box("<h2>Keep " + esc(n.c.on) + "?</h2><p>You took " + n.a.took + ". Con save" + esc(concTxt()) + ', <b>DC ' + n.c.dc + '</b>.</p><div class="btns"><button type="button" class="main" data-la="roll">Roll it here</button><button type="button" data-la="kept">Kept it</button><button type="button" data-la="lost">Lost it</button></div>', 1); },
  box: (h, x) => '<div class="fr">' + (x ? '<button type="button" class="bare lx" data-la="shut" aria-label="Look at the sheet first">' + ICO('<path d="M6 6l12 12M18 6 6 18"/>') + "</button>" : "") + h + "</div>",
  // pt: when this prompt slid in. A finger that was already on its way down can't have been aiming for it, so that tap doesn't count
  put(e, h, id, o) {
    if ((h === this.ask0 && (!id || id === this.pid)) || this.waitFor("ask", () => this.prompt())) return; const same = id === this.pid; if (id && id !== this.pid) { Turns.close(); if (o) Turns.shake(o); this.pid = id; this.pt = Date.now(); e.classList.remove("in"); void e.offsetWidth; e.classList.add("in"); } const t = $("#lamt", e), v = t && same ? t.value : "", f = t && same && document.activeElement === t;
    this.at = o || null; e.innerHTML = this.ask0 = h; e.hidden = !h; e.classList.toggle("up", !!$("#lamt", e)); document.body.classList.toggle("lask", !!h); const u = $("#lamt", e); if (u) { u.value = v; if (f || (!u.dataset.calm && !(t && same))) u.focus(); }
  },
  async answer(k) {
    const o = this.at; if (!this.open(o) || this.going) return; const n = o.n; // what was on the screen when it was tapped, even if something else has arrived since
    if (o.k === "init") { if (k !== "shut") return Turns.answer(k, o); Turns.shut.add(o.id); return this.draw(); } if (o.k === "say") { this.going = o.id; this.prompt(); try { await this.tk.reply(o.id); } finally { this.going = ""; this.draw(); } return; } if (k === "shut") { this.shut = o.id; return this.draw(); } if (k === "change" || k === "untype") { this.typing = k === "change"; return this.prompt(); }
    if (k === "fine" || k === "please") { delete n.see; if (k === "please") { this.tk.please(n.id); toast("Asked. Your DM sees it, and decides."); } return extras("Answered your DM"); }
    if (k === "each") { this.pile = 0; return this.draw(); } if (k === "all") { this.going = o.id; this.prompt(); try { await this.acceptAll(o.l); } finally { this.going = ""; this.draw(); } return; }
    if (o.k === "conc") { const c = n.c, fx = fxOn().filter((f) => f.mine); let held = k === "kept"; if (k === "roll") { held = concSave(c.dc); if (held === undefined) return; } if (!held) { c.lost = c.on; c.fx = fx; if (k === "lost") toast("Lost concentration on " + endConc(true) + "."); } delete c.dc; return extras(held ? "Kept concentration" : "Lost concentration"); }
    const how = { k, yes: { ...this.yes } }; if (k === "typed") { const v = $("#lamt").value.trim(); if (!/^\d{1,4}$/.test(v)) return $("#lamt").focus(); how.k = "change"; how.n = Number(v); }
    this.going = o.id; this.prompt(); try { await this.tk.take(o.id, how); } finally { this.going = ""; this.draw(); }
  },
  draw() { Deeds.answers(); this.bar(); this.prompt(); },

  // ---------- fingers ----------
  // During a session numbers can change at any moment, and swapping a button between press and release loses the tap. So nothing is drawn again while a finger is down. True: it has to wait
  down: 0, downAt: 0, later: new Map(), pn: 0, pw: 0, ask0: "", pid: "", pt: 0, shut: "", yes: {}, typing: false, going: "", key: "", to: null,
  waitFor(k, f) { if (!this.down || Date.now() - this.down > 5000 || !this.session()) return false; this.later.set(k, f); return true; },
  press(e) { this.down = this.downAt = this.used = Date.now(); },
  let() { this.down = 0; setTimeout(() => { if (this.down) return; const l = [...this.later.values()]; this.later.clear(); l.forEach((f) => f()); }, 60); }, // the click itself comes just after

  // ---------- the bar ----------
  bar() {
    const e = $("#sess"); if (!e) return; const w = this.busy(); Awake.want(w && !!Turns.f && Date.now() - (this.link.t || 0) < this.AWAY); if (w !== this.held) { this.held = w; Pwa.show(); if (Pwa.wait) Pwa.draw(); } const l = this.link, o = this.over, // an update waits from the moment a session starts until it ends
      b = (k, t, c) => '<button type="button" class="' + (c || "") + '" data-pt="' + k + '">' + t + "</button>", say = (t, s, btns, bad) => '<div class="' + (bad ? "bad" : "") + '"><span><b>' + t + "</b>" + (s ? "<small>" + s + "</small>" : "") + "</span>" + (btns || "") + "</div>"; let h = "";
    if (S.ready && S.id === this.id && Live.on()) {
      if (o && o[0] === 4005 && l) h = say("Your DM's game doesn't know this device", "They may still be setting it up, or have removed this device. Your character is still yours.", b("here", "Try again", "main") + b("ok", "Forget it"), 1); else if (o && o[0] === 4005) h = say(o[1] === "another device has this seat" ? "This character now plays from another device" : o[1] === "campaign deleted" ? "Your DM deleted this campaign" : "Your DM removed this device from the campaign", "Your character is still here, and still yours.", b("join", "Join again") + b("ok", "OK"), 1);
      else if (this.session()) {
        const nm = esc(l.name || "Your game"), miss = this.missing();
        if (o && o[0] === 4001) h = say("This character is open somewhere else", "Your DM sees that one. What you change here is not saved.", b("here", "Use it here", "main"), 1); else if (o && o[0] === 4002) h = say("Update the app to join in", "Your DM is on a newer version.", b("update", "Update and join", "main"), 1);
        else if (Turns.f) h = Turns.bar(this.line && this.line.up ? (this.dm ? "" : "Your DM's screen is away") : "Reconnecting…"); else if (this.line && this.line.up && this.dm) h = say(nm, "Connected. Your DM sees your numbers.", b("info", "Details", "sm")); else if (this.line && this.line.up) h = say(nm, "Your DM's screen is away. Keep playing; it catches up by itself.", b("info", "Details", "sm")); else h = say(nm, "Reconnecting… Keep playing; your DM gets your numbers as soon as you are back.", b("info", "Details", "sm"), 1);
        if (!o && miss.length) h += say("Your sheet has no " + miss.map((x) => x[1]).join(", ").replace(/, ([^,]*)$/, " or $1"), "Your DM can't see what isn't filled in.", b("fill", miss[0][0] === "hp" ? "Set maximum" : "Fill it in", "main"), 1);
      }
    }
    { const q = this.asked(true); if (q) h += say("Your DM asks for " + Turns.q(q.b).s, "", b("askini", "Answer", "main")); const n = this.now(), w = this.waits().length; if (n && this.shut === n.id) h += say(n.k === "conc" ? "A save to keep " + esc(n.n.c.on) : w + (w === 1 ? " thing waits" : " things wait") + " for your answer", n.k === "conc" ? "DC " + n.n.c.dc : esc(this.what((n.i || n.l[0]).b)) + " from " + esc((n.i || n.l[0]).b.by || "your DM"), b("ask", "Answer", "main")); }
    if (h !== this.html0 && !this.waitFor("bar", () => this.bar())) { e.innerHTML = this.html0 = h; e.hidden = !h; if (S.ready) Ph.bar(); Turns.pin(); }
  },
  fill() { const m = this.missing(); if (!m.length) return; if (m[0][0] === "hp") return ACT.hpmax(); if (!S.edit) UI.edit(true); UI.go("build"); scrollTo(0, 0); toast({ ac: "Fill in your armor, or your scores if they are empty.", init: "Fill in your scores, or the initiative bonus.", cls: "Fill in your class and level.", lv: "Fill in your level." }[m[0][0]]); },

  // ---------- joining ----------
  WHAT: '<p>While you are connected, your DM sees your name, class, level, hit points, Armor Class, speed, initiative, proficiency bonus, attacks, conditions, effects, saves, skills, passive Perception, spell save DC, spell slots, limited features, hit dice, death saves, inspiration and resistances, and what kind of device this is.</p><p class="hint">Not your notes, inventory, gold or the sheet itself. Nothing is stored on the way. Your DM\'s computer keeps the last numbers it was sent.</p>',
  menu() { if (!S.ready) return toast("Open a character first."); if (Ph.live) Ph.shut(); return this.link ? this.info() : this.join(); },
  async info() {
    const l = this.link; if (!l) return this.join(); const r = await Dlg.ask("Your game", '<p class="msg"><b>' + esc(l.name || "Your DM's campaign") + "</b><br>" + (this.session() ? (this.line && this.line.up && this.dm ? "A session is on, and you are connected." : "A session is on. Connecting…") : "No session is on. When your DM starts one, you are connected by yourself.") + "</p>" + this.WHAT, ["Leave this campaign", "Close"], { html: 1, cls: "narrow", ready: (d) => $("footer .main", d).classList.remove("main") });
    if (r.b !== 0) return; const s = await Dlg.ask("Leave this campaign?", "Your DM stops seeing your numbers. To come back you need a new code. Your character stays as it is.", ["Leave", "Stay"], { cls: "narrow" }); if (s.b !== 0 || this.link !== l) return;
    const id = this.id, told = !!this.line && this.line.send({ k: "leave" }) && (await new Promise((ok) => { this.bye = ok; setTimeout(() => ok(false), 3000); })); this.bye = null; await this.forget(id); if (this.id === id) { if (this.line) this.line.end(); this.line = null; this.tk = null; this.over = null; this.dm = false; this.draw(); } toast(told ? "You have left the campaign." : "You have left. Your DM keeps your last numbers until they remove you, because there is no connection right now.");
  },
  join() {
    const id = S.id, name = (plain(txt("PC Name")).trim() || "Unnamed character").slice(0, 40); let door = null, key = "", code = "", st = "ask", bad = "";
    if (!Live.relay) return Dlg.note("Join a game", "Live games don't work at this address."); if (!window.isSecureContext || !crypto.subtle) return Dlg.note("Join a game", "Live games need a secure address, one that starts with https.");
    const shut = () => { if (door) door.end(); door = null; Dlg.shut(d); }, d = Dlg.open('<h2>Join a game</h2><div class="body" id="jbody"></div>', "narrow", shut);
    const draw = () => {
      $("#jbody", d).innerHTML = st === "wait" ? '<p class="jw" role="status"><b>Waiting for your DM</b><br>They see ' + esc(name) + " knocking, and let you in.</p>" + '<footer class="jf"><button type="button" data-j="x">Cancel</button></footer>' : '<form class="jform">' + this.WHAT + '<label class="fl"><span>The code on your DM\'s screen</span><input id="jcode" class="jcode" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="9" value="' + esc(code) + '"></label><p class="warn" role="alert">' + esc(bad) + '</p><footer class="jf"><button type="submit" class="main">Join</button><button type="button" data-j="x">Cancel</button></footer></form>'; const f = $("#jcode", d); if (f) f.focus();
    }, back = (why) => { if (door) door.end(); door = null; st = "ask"; bad = why; draw(); };
    d.addEventListener("click", (e) => { if (e.target.closest("[data-j=x]")) shut(); });
    d.addEventListener("submit", async (e) => {
      e.preventDefault(); e.stopPropagation(); code = $("#jcode", d).value; const c = Live.code(code); if (!c) { bad = "The code has six letters and numbers."; return draw(); } st = "wait"; bad = ""; draw(); key = Live.key(); const hash = await Live.sha(key), dev = Live.device().slice(0, 40); if (!d.isConnected) return;
      door = new Line({ url: Live.relay + "/c/" + c, hello: () => ({ k: "hello", v: Live.V, role: "p", key: hash, name, dev }),
        heard: async (m) => { if (m.k !== "come" || !/^[A-Za-z0-9_-]{22}$/.test(m.room) || !/^[A-Za-z0-9_-]{1,40}$/.test(m.id)) return; const l = { room: m.room, seat: m.id, key, name: "", on: true, t: Date.now(), own: this.me, q: Courier.fresh(), told: Object.fromEntries(((S.id === id && S.x.live) || []).map((n) => [n.id, n.st])) }; if (Object.keys(l.told).length) l.old = 1; door.end(); door = null; try { await Union.put("link", id, l); Live.set("linked", true); } catch (x) { return back("This browser is not keeping data, so it can't stay in a game. Use the installed app, or a normal window."); } shut(); if (S.id === id) { this.id = id; this.link = l; this.tk = this.taker(id); this.connect(); this.draw(); toast("You're in. From now on this happens by itself."); } },
        told: (s, n) => { if (s === "off" && st === "wait") { const w = $(".jw b", d); if (w) w.textContent = "Connecting…"; } else if (s === "up") { if (st === "wait") draw(); } else if (s === "over" && n !== 1000) back({ 4001: "You are already knocking from another window.", 4002: "Update the app first, then join.", 4004: "That code doesn't work. Check it, and ask your DM to keep the join panel open.", 4007: "Your DM said no to this one. Ask them, and try again." }[n] || "That didn't work. Try again."); } });
    }); draw(); return d;
  },
  act(k) {
    if (k === "askini") { Turns.shut.clear(); return this.draw(); } if (k === "fight") { if (S.edit) UI.edit(false); UI.go("fight"); scrollTo(0, 0); return this.draw(); } if (k === "order") return Turns.open(); if (k === "endturn") return Turns.end();
    if (k === "ask") { this.shut = ""; return this.draw(); } if (k === "menu") return this.menu(); if (k === "info") return this.info(); if (k === "join") { this.over = null; this.bar(); return this.join(); } if (k === "ok") { if (this.link) this.forget(this.id); this.over = null; return this.bar(); } if (k === "fill") return this.fill(); if (k === "run") return (S.ready ? Save.now() : Promise.resolve()).then(() => Live.go("dm"));
    if (k === "here" && this.over && this.over[0] === 4001) return this.takeOver(); if (k === "here" && this.line) { this.over = null; this.line.go(); return this.bar(); } if (k === "update") return Pwa.wait ? Pwa.go() : Pwa.check();
  },
  // the way in: in the menus, in Settings and on the start page. None of it is there while the live part is hidden
  ways(c) { return '<div class="btns ' + (c || "") + '"><button type="button" data-pt="menu">' + (this.link ? "Your game" : "Join a game") + '</button><button type="button" data-pt="run">Run a game</button></div>'; },
  look() {
    let n = $("#navgame"); if (Live.on() && !n) { n = document.createElement("button"); n.type = "button"; n.id = "navgame"; n.className = "act"; n.dataset.pt = "menu"; n.textContent = "Game"; $("#hist").before(n); } else if (!Live.on() && n) n.remove();
    let s = $("#startgame"); if (Live.on() && !s) { s = document.createElement("div"); s.id = "startgame"; s.innerHTML = '<h2>Live games</h2><p>Run a game for your party from this device. To join one, open your character first.</p><div class="btns"><button type="button" data-pt="run">Run a game</button></div>'; $("#backc").after(s); } else if (!Live.on() && s) s.remove(); if (S.ready) UI.draw();
  }
};
{ const f = UI.opened; UI.opened = function () { f.call(UI); Party.was = Party.next; Party.next = null; const go = Party.opened; Party.start(); if (go) go(); }; }
{ const f = openSaved; openSaved = async function (id, delta, x) { const r = Live.on() && delta === undefined ? await Store.get("chars", id) : null; Party.next = r ? Party.mark(r) : null; Party.opening = new Promise((ok) => { Party.opened = ok; }); const go = Party.opened; try { return await f(id, delta, x); } finally { go(); } }; }
{ const f = Store.put; Store.put = function (st, k, v) { const g = () => f.call(Store, st, k, v); return st === "chars" && Live.on() && Party.id === k ? Party.keepSheet(g, k, v) : g(); }; }
{ const f = Save.show; Save.show = function (s) { if (s !== "failed" || !Party.over || Party.over[0] !== 4001) return f.call(Save, s); this.state = s; const e = $("#savestate"); if (e) { e.className = "bad"; e.textContent = "Not saved here. Open somewhere else."; } }; }
// a point in History that isn't trimmed. The last three stay; an older one becomes a point like any other
Save.point = function (label, keep) {
  return (this.line = (this.line || Promise.resolve()).then(async () => {
    if (!(await this.write())) return false; const id = S.id; try { const h = (await Store.get("snaps", id)) || []; if (h.some((s) => s.keep === keep)) return true; h.push({ t: Date.now(), label, delta: S.rec.delta, x: S.rec.x, keep }); h.filter((s) => s.keep).slice(0, -3).forEach((s) => { delete s.keep; }); await Store.put("snaps", id, h); return true; } catch (e) { console.error(e); this.show("failed"); return false; }
  }));
};
{ const f = UI.changed; UI.changed = function (...a) { f.apply(UI, a); Party.wiped(); Party.soon(); Party.draw(); }; }
{ const f = UI.draw; UI.draw = function () { if (Party.waitFor("ui", () => UI.draw())) return; f.call(UI); Party.soon(); Party.draw(); }; } // conditions and effects are drawn without a change on the sheet
{ const f = Facts.now; Facts.now = async function () { const r = await f.call(Facts); if (r) Party.soon(); return r; }; }
{ const f = Store.del; Store.del = function (st, k) { if (st === "chars" && (Live.on() || Live.get("linked", false))) { Party.forget(k); if (Party.id === k) { if (Party.line) Party.line.send({ k: "leave" }); Party.stop(); } } return f.call(Store, st, k); }; }
{ const f = moreSheet; moreSheet = () => (Live.on() ? f().replace("<h3>This app</h3>", () => "<h3>Live games</h3>" + Party.ways("pgo") + "<h3>This app</h3>") : f()); }
{ const f = Views.settings; Views.settings = () => (Live.on() ? '<section class="card pgm"><h3>Live games</h3><p>Share this character\'s numbers with your DM during a session, or run a game yourself.</p>' + Party.ways() + "</section>" : "") + f(); }
Pwa.hold = () => Party.busy();
document.addEventListener("click", (e) => { const b = e.target.closest("[data-pt]"); if (b) Promise.resolve(Party.act(b.dataset.pt)).catch(oops); const y = e.target.closest("[data-ly]"); if (y) { Party.yes[y.dataset.ly] = y.checked; Party.prompt(); } const a = e.target.closest("[data-la]"); if (a && !(e.detail && Party.downAt < Party.pt + 200)) Promise.resolve(Party.answer(a.dataset.la)).catch(oops); });
document.addEventListener("keydown", (e) => { Party.used = Date.now(); if (e.key === "Enter" && e.target.id === "lamt") { e.preventDefault(); Promise.resolve(Party.answer("typed")).catch(oops); } });
addEventListener("pointerdown", (e) => Party.press(e), true); for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => Party.let(), true);
document.addEventListener("visibilitychange", () => { Party.awake(); Party.still(); Party.back(); }); addEventListener("focus", () => Party.back()); setInterval(() => { Party.still(); Party.tick(); }, 5000);
document.addEventListener("DOMContentLoaded", () => {
  const e = document.createElement("div"); e.id = "sess"; e.setAttribute("role", "status"); e.hidden = true; $("#vit").after(e); const a = document.createElement("div"); a.id = "lask"; a.setAttribute("role", "region"); a.setAttribute("aria-label", "From your DM"); a.setAttribute("aria-live", "polite"); a.hidden = true; document.body.append(a); Party.look();
  if (Live.test) { const t = document.createElement("div"); t.className = "tcopy"; t.textContent = "Test copy"; document.body.append(t); }
  if (Live.lost) toast("The DM's side could not be opened. Check your internet, and that the app is up to date.");
});
