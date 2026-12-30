/* dm.js: the DM's page. Campaigns, letting people join, the party's live numbers, and sending changes to a player. Drawn with Preact, which changes only what is different, so a button is never swapped out from under a finger.
   It never loads the player's code, so it can't touch a character. Everything the players' devices send is checked against Live.CARD first, and shown as text. */
"use strict";
const { html, render } = htmPreact, HALF_DAY = 432e5;
const G = {
  me: Live.key(), posts: {}, last: {}, sending: false,   ready: false, camps: [], id: "", seats: {}, line: null, st: "", over: null, here: new Set(), door: null, closing: false, code: "", asking: false, knocks: [], pick: {}, wait: {}, open: "", form: "", bad: "", host: "", job: "", note: "", ask: null, reg: null, update: "", t: 0, late: {}, todo: Promise.resolve(),
  get c() { return this.camps.find((x) => x.id === this.id) || null; }, get live() { return !!(this.c && this.c.on); },
  draw() { if (!this.t) this.t = setTimeout(() => { this.t = 0; render(html`<${App} />`, document.getElementById("dm")); Log.up = true; }, 30); },
  say(s) { this.note = s; clearTimeout(this.nt); this.nt = setTimeout(() => { this.note = ""; this.draw(); }, 9000); this.draw(); },

  // ---------- what is kept on this computer ----------
  async start() {
    try { this.camps = (await Union.all("campaigns")).sort((a, b) => a.t0 - b.t0); } catch (e) { this.bad = "This browser is not letting the app save, so a campaign can't be kept here. Use a normal window, not a private one."; }
    this.ready = true; const l = Live.get("camp", ""); await this.choose(this.camps.some((c) => c.id === l) ? l : (this.camps[0] || {}).id || ""); this.draw();
  },
  async choose(id) {
    this.hang(); this.id = id; this.seats = {}; this.posts = {}; this.open = ""; this.form = ""; this.note = ""; this.bad = this.camps.length ? "" : this.bad; Live.set("camp", id); const c = this.c; if (!c) return this.draw(); const [l, sent] = await Promise.all([Union.all("seats", id), Union.all("post", id)]); if (this.id !== id) return; for (const s of l) this.seats[s.id] = s; this.known(sent);
    if (c.on && Date.now() - c.t > HALF_DAY) { c.on = false; this.keep(); } if (c.on) this.connect(); this.draw(); // a session goes on through a reload, but not into the next day
  },
  keep() { const c = this.c; return c && Union.edit("campaigns", c.id, (v) => { if (!v) return null; Object.assign(v, c, { own: v.own }); }).catch(() => this.say("This could not be saved on this computer.")); },
  keepSeat(s, now) { const f = () => { delete this.late[s.id]; if (this.seats[s.id] === s) return Union.put("seats", s.camp + "/" + s.id, { ...s }).catch(() => this.say("The party could not be saved on this computer.")); }; if (now) return f(); if (!this.late[s.id]) this.late[s.id] = setTimeout(f, 1500); },
  dropSeat(id) { const s = this.seats[id]; delete this.seats[id]; if (this.open === id) this.open = ""; delete this.posts[id]; return s && Union.tx(["seats", "post"], "readwrite", (a, b) => { const k = s.camp + "/" + id; b.delete(k); return a.delete(k); }).catch(() => {}); },

  // ---------- changes for a player's sheet ----------
  known(l) { this.posts = {}; for (const r of l) if (Post.sound(r)) this.posts[r.seat] = r; },
  // the newest window runs the campaign, and only that one may write what was sent and answered. The relay sees to it that there is only one connection
  claim() { const c = this.c; return c && Union.edit("campaigns", c.id, (v) => { if (!v) return null; v.own = this.me; }).catch(() => {}); },
  // one player's record: read, changed and saved in one go. Nothing is sent, and nothing confirmed, before this has worked. f gives false if there is nothing to save
  async post(id, f) {
    const c = this.c, k = c.id + "/" + id; let out = null; await Union.tx(["campaigns", "post"], "readwrite", (a, p) => { const q = a.get(c.id); q.onsuccess = () => { if (!q.result || q.result.own !== this.me) return; const g = p.get(k); g.onsuccess = () => { const r = Post.sound(g.result) ? g.result : { ...Post.fresh(), seat: id }; if (f(r) !== false) p.put(r, k); out = r; }; }; });
    if (out && this.c === c && this.seats[id]) this.posts[id] = out; return out;
  },
  queue(f) { const p = this.todo.then(f); this.todo = p.catch((e) => { console.error(e); this.say("That could not be saved on this computer."); }); return this.todo; },
  // Sends a change to one player. It stays on this computer until their device has saved it, however long that takes
  give(id, b) { return this.queue(async () => { let n = ""; const r = await this.post(id, (r) => (n = Post.give(r, id, b)) !== "" && undefined); if (!r) return this.say("This campaign is open in another window. Use that one."); if (!n) return this.say("Too much is waiting for this player already."); this.off(r, id); return n; }); },
  // the newest thing for this player goes out
  off(r, id) { this.last[id] = Date.now(); if (this.line) this.line.send(Courier.pack(r.c, id, r.c.out[id].at(-1))); this.draw(); },
  // puts a waiting change through (push), or takes one back (undo)
  order(id, x, t) { return this.queue(async () => { let n = ""; const r = await this.post(id, (r) => (n = Post.order(r, id, x, t)) !== "" && undefined); if (r && n) this.off(r, id); else this.draw(); }); },
  // the player asked to undo something, and the answer is no
  leave(id, x) { return this.queue(async () => { await this.post(id, (r) => { const y = r.l.find((y) => y.id === x.id); if (!y) return false; delete y.ask; }); this.draw(); }); },
  // what they never answered on their old device, once more. The old one goes off the list in the same write, so pressing twice sends it once
  resend(id, x) { return this.queue(async () => { let n = ""; const r = await this.post(id, (r) => { if (!r.l.some((y) => y.id === x.id && y.lost)) return false; n = Post.give(r, id, x.b); if (!n) return false; r.l = r.l.filter((y) => y.id !== x.id); }); if (r && n) this.off(r, id); else this.draw(); }); },
  // everything that player's device has not confirmed: after every new connection, and then only if nothing was confirmed for a while
  flush(id) { const r = this.posts[id]; if (!r || !this.line) return; this.last[id] = Date.now(); for (const m of Courier.waiting(r.c, id).slice(0, 40)) this.line.send(Courier.pack(r.c, id, m)); },
  nudge() { if (this.live && this.st === "up") for (const id of this.here) if (this.posts[id] && Courier.waiting(this.posts[id].c, id).length && Date.now() - (this.last[id] || 0) > 4000) this.flush(id); },
  async arrived(m) {
    const id = m.from; if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(this.seats, id)) return; if (m.k === "ok") { await this.post(id, (r) => Courier.ok(r.c, m)); this.last[id] = Date.now(); return; }
    let k = ""; const r = await this.post(id, (r) => (k = Post.heard(r, m)) === "new" && undefined); if (r && (k === "new" || k === "again")) this.line.send(Courier.answer(r.c, id));
  },

  // ---------- the connection ----------
  // job: what it is for. "" a session, "make" setting the campaign up, "wipe" deleting it
  connect(job) {
    const c = this.c; if (this.line) this.line.end(); this.line = null; if (!Live.relay) { this.host = ""; this.bad = "Live games don't work at this address."; return this.draw(); } this.job = job || ""; this.over = null; this.st = ""; this.here = new Set();
    this.claim(); const l = this.line = new Line({ url: Live.relay + "/r/" + c.room, hello: () => ({ k: "hello", v: Live.V, role: "dm", key: c.key, ...(this.host ? { host: this.host } : {}) }), heard: (m) => { this.todo = this.todo.then(() => l === this.line && this.heard(m)).catch((e) => console.error(e)); }, told: (s, code, why) => this.told(s, code, why) }); this.draw();
  },
  hang() { this.shutDoor(); if (this.line) this.line.end(); this.line = null; this.st = ""; this.over = null; this.here = new Set(); this.job = ""; this.host = ""; },
  told(s, code, why) {
    this.st = s; this.here = new Set(); if (s === "up") this.over = null; if (s !== "over") return this.draw(); const c = this.c;
    if (code === 4003 && this.job === "wipe") return this.gone(); // the relay never had it, or has already forgotten it
    if (code === 4003 || code === 4008) { const had = this.host; this.hang(); this.form = "host"; this.bad = code === 4008 ? "Too many wrong passwords. Wait a minute, then try again." : had ? "That is not the host password." : c.made ? "The relay doesn't know this campaign any more. Type the host password to set it up again. The party stays as it is." : ""; if (!had) this.reread(c); return this.draw(); }
    this.over = [code, why]; this.shutDoor(); Object.values(this.late).forEach(clearTimeout); this.late = {}; this.draw(); // what this window still had to save is older than what the other one knows
  },
  // Another window on this computer may have let someone in, ended the session or deleted the campaign since this one last looked. False: there is nothing left to do here
  async reread(c) {
    let k, l, sent; try { [k, l, sent] = await Promise.all([Union.get("campaigns", c.id), Union.all("seats", c.id), Union.all("post", c.id)]); } catch (e) { return true; } if (this.c !== c) return false;
    if (!k) { this.camps = this.camps.filter((x) => x !== c); await this.choose((this.camps[0] || {}).id || ""); return false; } if (c.on && !k.on && k.t >= c.t && !this.job) { c.on = false; this.hang(); this.draw(); return false; }
    const was = this.seats, now = {}; for (const s of l) { const o = was[s.id]; now[s.id] = o && o.seen > s.seen ? Object.assign(o, { hash: s.hash, dev: s.dev, gone: s.gone }) : s; } for (const id in this.wait) if (was[id] && !now[id]) now[id] = was[id]; this.seats = now; this.known(sent); return true;
  },
  // one message at a time, in the order they came
  async heard(m) {
    const now = Date.now(), c = this.c; if (!c) return;
    if (m.k === "in") {
      const l = Array.isArray(m.seats) ? m.seats : [], again = !!this.host; this.host = ""; if (this.job === "wipe") return this.line.send({ k: "end" }); const line = this.line; await this.claim(); if (!(await this.reread(c)) || this.line !== line) return;
      if (!c.made || again) { c.made = true; this.keep(); this.form = ""; this.bad = ""; if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
      for (const s of Object.values(this.seats)) if (!l.includes(s.id)) { if (again && !s.gone) this.line.send({ k: "seat", id: s.id, key: s.hash }); else if (!s.seen && !this.wait[s.id]) this.dropSeat(s.id); else if (!s.gone && !this.wait[s.id]) { s.gone = true; this.keepSeat(s, 1); } } // someone left while this screen was away, or was never quite let in
      for (const id of l) if (!this.seats[id]) this.line.send({ k: "unseat", id }); // a device this computer has no record of would be sharing with nobody
      if (this.asking) this.line.send({ k: "code" }); // it was asked for on a connection that had died
      if (this.job === "make" && c.on) this.job = ""; else if (this.job === "make") { this.hang(); this.say("Your campaign is ready. Start a session when your players are here."); }
    } else if (m.k === "here" && Array.isArray(m.b)) { const was = this.here; this.here = new Set(m.b.filter((x) => typeof x === "string" && this.seats[x])); for (const id of this.here) if (!was.has(id)) { this.seats[id].seen = now; this.keepSeat(this.seats[id]); } if (this.live) for (const id of this.here) { this.show(id); this.flush(id); } }
    else if (m.k === "do" || m.k === "ok") await this.arrived(m); else if (m.k === "now") this.news(m.from, m.b, now);
    else if (m.k === "left" && this.seats[m.id]) { const s = this.seats[m.id]; s.gone = true; this.keepSeat(s, 1); this.say(s.name + " has left the campaign."); }
    else if (m.k === "seat") this.seated(m); else if (m.k === "code" && m.b) this.openDoor(m.b); else if (m.k === "end") this.gone(); this.draw();
  },
  // what a player's device says. Only from someone in the party, only what is on the list
  news(from, b, now) { const s = typeof from === "string" && Object.prototype.hasOwnProperty.call(this.seats, from) ? this.seats[from] : null; if (!s || !b || typeof b !== "object") return; const k = b.card === undefined ? null : Live.card(b.card); if (!k && b.here !== 1) return; s.seen = now; if (k) { s.card = k; if (k.name) s.name = k.name; } this.keepSeat(s); },
  // what the players' devices are told: only what Live.VIEW lists. It goes to everyone each time the relay says who is here, because a device that comes back may look as if it never left. It also makes them send their numbers again
  show(to, on = true) { return this.line && this.line.send({ k: "now", to, b: { view: Live.view({ name: this.c.name, on, s: this.c.s, e: this.posts[to] && this.posts[to].c.e }) } }); },
  begin() { const c = this.c; c.on = true; c.t = Date.now(); c.s = Live.key().slice(0, 12); this.keep(); this.note = ""; this.connect(); },
  finish() { const c = this.c, told = this.show("*", false), alone = !Object.keys(this.seats).length; c.on = false; this.keep(); this.hang(); if (this.update === "done") this.update = "reload"; if (!told && !alone) this.say("The session is over. There was no connection, so your players' screens may show it for up to half an hour more."); this.draw(); },
  tick() { if (this.live && Date.now() - this.c.t > HALF_DAY) this.finish(); this.draw(); },

  // ---------- campaigns ----------
  async make(name, ed, host) { const c = { id: Live.key().slice(0, 12), name, ed, room: Live.room(), key: Live.key(), made: false, on: false, t: 0, t0: Date.now() }; try { await Union.put("campaigns", c.id, c); } catch (e) { this.bad = "This browser is not letting the app save, so a campaign can't be kept here."; return this.draw(); } this.camps.push(c); await this.choose(c.id); this.setUp(host); },
  setUp(host) { this.bad = ""; this.host = host; this.form = "host"; this.connect("make"); },
  wipe() { const c = this.c; if (this.line && this.st === "up") { this.job = "wipe"; this.line.send({ k: "end" }); } else this.connect("wipe"); setTimeout(() => { if (this.c === c && this.job === "wipe") { this.hang(); this.say("The campaign could not be deleted, because there is no connection. Try again when you are online."); if (c.on) this.connect(); } }, 12000); },
  async gone() { const c = this.c; this.hang(); if (!c) return; await Union.tx(["campaigns", "seats", "post"], "readwrite", (a, b, p) => { a.delete(c.id); p.delete(Union.under(c.id)); return b.delete(Union.under(c.id)); }).catch(() => {}); this.camps = this.camps.filter((x) => x !== c); await this.choose((this.camps[0] || {}).id || ""); this.say("The campaign is deleted."); },

  // ---------- letting people join ----------
  ask4code() { if (this.line && this.line.send({ k: "code" })) { this.asking = true; this.draw(); } else this.say("Wait until you are connected."); },
  openDoor(b) {
    if (typeof b.code !== "string" || !Live.code(b.code) || !this.asking) return; this.asking = false; this.shutDoor(); const c = this.c; this.code = b.code;
    this.door = new Line({ url: Live.relay + "/c/" + b.code, hello: () => ({ k: "hello", v: Live.V, role: "dm", room: c.room, until: b.until, pass: b.pass }), heard: (m) => this.atDoor(m), told: (s, n) => { this.doorUp = s === "up"; if (s === "over") { this.shutDoor(); if (n === 4009) this.ask4code(); } this.draw(); } });
  },
  // the panel goes at once, but the door waits for whoever is still on the way in
  closeDoor() { this.closing = true; this.settle(); this.draw(); }, settle() { if (this.closing && !Object.keys(this.wait).length) this.shutDoor(); },
  shutDoor() { if (this.door) this.door.end(); this.door = null; this.closing = false; this.doorUp = false; this.code = ""; this.asking = false; this.knocks = []; this.pick = {}; },
  atDoor(m) {
    if (m.k === "in") this.knocks = []; // it tells about everyone waiting again
    if (m.k === "knock" && m.b) { const b = m.b, k = { at: b.at, key: b.key, name: Live.text(40)(b.name) || "Someone", dev: Live.text(40)(b.dev) || "" }; if (typeof k.at === "string" && k.at.length <= 40 && /^[0-9a-f]{64}$/.test(k.key) && this.knocks.length < 20) this.knocks = this.knocks.filter((x) => x.at !== k.at).concat(k); }
    if (m.k === "gone") this.knocks = this.knocks.filter((x) => x.at !== m.at);
    if (m.k === "let") { const w = Object.values(this.wait).find((x) => x.at === m.at); this.knocks = this.knocks.filter((x) => x.at !== m.at); if (w) { clearTimeout(w.t); delete this.wait[w.id]; if (m.ok && !w.fresh) this.queue(() => this.post(w.id, (r) => Post.moved(r, w.id)).then(() => this.draw())); if (!m.ok) { this.undo(w); this.say("They left before you let them in. Ask them to try again."); } } this.settle(); } this.draw();
  },
  // first their place in the room, then the door. id: someone in the party who has changed device
  async letIn(k, id) {
    if (k.busy) return; const old = id ? this.seats[id] : null, s = old ? { ...old, dev: k.dev, hash: k.key, gone: false } : { id: Live.key().slice(0, 12), camp: this.id, name: k.name, dev: k.dev, hash: k.key, card: null, seen: 0, t: Date.now(), gone: false }; k.busy = true; this.seats[s.id] = s;
    const w = this.wait[s.id] = { id: s.id, at: k.at, fresh: !old, t: setTimeout(() => { if (this.wait[s.id] !== w) return; delete this.wait[s.id]; k.busy = false; this.undo(w); this.settle(); this.say("That didn't go through. Try again."); }, 10000) }; await this.keepSeat(s, 1); if (!this.line || !this.line.send({ k: "seat", id: s.id, key: k.key })) { clearTimeout(w.t); delete this.wait[s.id]; k.busy = false; this.undo(w); this.settle(); this.say("There is no connection right now. Try again in a moment."); } this.draw();
  },
  seated(m) { const w = this.wait[m.id]; if (!w) return; if (m.ok) { if (this.door) this.door.send({ k: "let", at: w.at, id: m.id }); return; } clearTimeout(w.t); delete this.wait[m.id]; this.undo(w); this.settle(); this.say("The party is full. Remove a device first."); },
  undo(w) { if (!w.fresh) return; if (this.line) this.line.send({ k: "unseat", id: w.id }); this.dropSeat(w.id); },
  no(k) { if (this.door) this.door.send({ k: "no", at: k.at }); this.knocks = this.knocks.filter((x) => x !== k); this.draw(); },
  remove(id) { if (!this.line || !this.line.send({ k: "unseat", id })) return this.say("There is no connection right now. Try again in a moment."); this.dropSeat(id); this.draw(); },

  // ---------- the app's own updates ----------
  // the page never reloads while a session is on. kept: asking for one of this page's own files makes sw.js keep all of them, which it can't do by itself the first time
  async updates() {
    if (!("serviceWorker" in navigator)) return; const sw = navigator.serviceWorker; let had = !!sw.controller, last = Date.now(); const kept = () => fetch("dm.css").catch(() => {}), see = (w) => w && w.addEventListener("statechange", () => { if (w.state === "installed" && sw.controller) { this.update = "wait"; this.draw(); } });
    sw.addEventListener("controllerchange", () => { if (!had) { had = true; return kept(); } if (this.live) { this.update = "done"; return; } if (!/INPUT|SELECT/.test((document.activeElement || {}).tagName)) return location.reload(); this.update = "reload"; this.draw(); });
    this.reg = await sw.register("sw.js", { updateViaCache: "none" }); if (this.reg.waiting && sw.controller) { this.update = "wait"; this.draw(); } see(this.reg.installing); this.reg.addEventListener("updatefound", () => see(this.reg.installing));
    setInterval(() => { if (!document.hidden && Date.now() - last > 18e5) { last = Date.now(); this.reg.update().catch(() => {}); } }, 6e5);
  },
  renew() { const w = this.reg && this.reg.waiting; if (!w || this.update === "reload") return location.reload(); w.postMessage("go"); setTimeout(() => location.reload(), 6000); }
};

// ---------- what it looks like ----------
const MISS = { hp: "maximum hit points", ac: "Armor Class", init: "initiative bonus", cls: "class", lv: "level" }, SKN = { Acr: "Acrobatics", Ani: "Animal Handling", Arc: "Arcana", Ath: "Athletics", Dec: "Deception", His: "History", Ins: "Insight", Inti: "Intimidation", Inv: "Investigation", Med: "Medicine", Nat: "Nature", Perc: "Perception", Perf: "Performance", Pers: "Persuasion", Rel: "Religion", Sle: "Sleight of Hand", Ste: "Stealth", Sur: "Survival" };
const ago = (t) => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? "less than a minute ago" : m < 60 ? m + " min ago" : m < 720 ? Math.floor(m / 60) + " h ago" : new Date(t).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }); }, dash = (v) => (v === undefined || v === "" ? "–" : v);
// here: heard from in the last minute or so. A locked phone is quiet, and keeps its last numbers
const state = (s) => (s.gone ? { t: "Left the campaign", old: true } : G.here.has(s.id) && Date.now() - s.seen < 75000 ? { t: "Here", on: true } : G.live && s.seen < G.c.t ? { t: "Not here yet", old: true } : { t: s.seen ? "Last seen " + ago(s.seen) : "Not here yet", old: !s.seen });
const Hp = ({ c }) => { const h = c.hp, m = h.m, pc = m ? Math.max(0, Math.min(100, (h.c / m) * 100)) : 0; return html`<span class="dmr"><span class="dmv">${m ? h.c + " / " + m : dash(h.c || "")}${h.t ? html`<em>+${h.t}</em>` : ""}</span><span class="dma">AC ${dash(c.ac)}</span></span><span class=${"bar" + (pc > 50 ? " ok" : "")} aria-hidden="true"><i style=${{ width: pc + "%" }}></i></span>`; };
const Chips = ({ c }) => { const m = c.hp.m, down = m > 0 && c.hp.c <= 0, l = [down ? "Down" : m > 0 && c.hp.c <= m / 2 ? "Bloodied" : "", c.conc ? "Concentrating: " + c.conc : "", ...(c.cond || []), c.exh ? "Exhaustion " + c.exh : ""]; return html`${l.some(Boolean) ? html`<span class="chs">${l.map((x, i) => (x ? html`<span key=${x} class=${i ? "" : "hp"}>${x}</span>` : ""))}</span>` : ""}${down && c.ds ? html`<span>Death saves: ${c.ds[0]} passed, ${c.ds[1]} failed</span>` : ""}`; };
const Lack = ({ c }) => (c.miss && c.miss.length ? html`<span class="dmw">No ${c.miss.map((k) => MISS[k]).join(", ")} on their sheet</span>` : "");
// what was sent, in words, and how it is going
const dealt = (b) => (b.t === "hit" ? (b.crit ? "Critical hit: " : "") + b.parts.map((p) => p.n + (p.type ? " " + p.type : "")).join(" and ") + " damage" : b.t === "heal" ? b.n + " healing" : b.t === "temp" ? b.n + " temporary hit points" : b.t === "cond" ? b.c : b.c + " ends");
const fate = (s, x, w) => {
  const a = x.a, who = s.name, here = G.st === "up" && G.here.has(s.id), z = x.z; if (w === "undone") return z.how === "own" ? who + " undid it" : z.how === "drop" ? "Taken back before they answered" : z.how === "gone" ? "Nothing to take back. It isn't on their sheet any more" : "Taken back";
  if (w === "lost") return who + " joined again before answering. Check their hit points first"; if (x.u) return here ? "Taking it back…" : "It is taken back when " + who + " is connected"; if (x.p && w !== "done") return here ? "Pushing it through…" : "It goes through when " + who + " is connected"; if (w === "way") return here ? "On its way" : "Waiting until " + who + " is connected"; if (w === "wait") return "Waiting for " + who; if (w === "in") return "Taken";
  if (a.how === "cant") return "Their app is too old for this. Tell them to update it"; const t = x.b.t, put = a.how === "push" ? " (pushed through)" : "", no = a.how === "keep";
  if (t === "cond") return no ? "Doesn't apply to them" : who + " is " + x.b.c + put + (a.ended ? ". " + a.ended + " ended" : ""); if (t === "uncond") return no ? "Still " + x.b.c : "Over" + put; if (t === "temp") return no ? "Kept what they had" : "Has " + a.took + " now" + put; if (t === "heal") return "Healed " + (a.took || 0) + (a.took !== a.of ? " of " + a.of : "") + put; const why = [{ half: "half", change: "they changed it", push: "pushed through" }[a.how], ...(a.why || [])].filter(Boolean).join(", "), of = (a.took !== a.of ? " of " + a.of : "") + (why ? " (" + why + ")" : ""); return "Took " + (a.took || 0) + of + (a.none ? ", but their sheet has no hit points" : a.dies ? ". That kills outright" : a.dead ? ". Third failed death save" : a.fail ? ". " + (x.b.crit ? "Two failed death saves" : "One failed death save") : "") + (a.ended ? ". " + a.ended + " ended" : "");
};
const sentTo = (s) => { const r = G.posts[s.id]; return r ? r.l.map((x) => ({ x, w: Post.where(r, s.id, x, s.card && s.card.did) })).reverse() : []; };
const isDue = ({ x, w }) => ["way", "wait", "lost"].includes(w) || (!!x.ask && !x.u && w === "done"); // it still needs someone
// what was sent, newest first: everything that is still open, and the last three that aren't
const Sent = ({ s }) => { const l = sentTo(s), more = G.more === s.id; let n = 0; const some = more ? l : l.filter((y) => isDue(y) || n++ < 3); return l.length ? html`<ul class="dmz" aria-label="Sent">${some.map(({ x, w }) => html`<li key=${x.id} class=${isDue({ x, w }) ? "due" : ""}><span><b>${dealt(x.b)}</b>${x.b.by ? html` <small>${x.b.by}</small>` : ""}</span><span>${fate(s, x, w)}</span>${x.ask && !x.u && !x.z ? html`<span>${s.name} asks to undo this</span>` : ""}
    ${G.live && !G.over && !s.gone && !x.u && w !== "undone" && !(x.a && x.a.how === "cant") ? html`<span class="btns">${w === "lost" ? html`<button type="button" class="sm" onClick=${() => G.resend(s.id, x)}>Send again</button>` : html`${(w === "way" || w === "wait") && !x.p ? html`<button type="button" class="sm" onClick=${() => G.order(s.id, x.id, "push")}>Push it through</button>` : ""}<button type="button" class="sm" onClick=${() => G.order(s.id, x.id, "undo")}>Take it back</button>${x.ask && !x.z ? html`<button type="button" class="sm" onClick=${() => G.leave(s.id, x)}>Leave it</button>` : ""}`}</span>` : ""}</li>`)}${more || some.length < l.length ? html`<li><button type="button" class="lnk" onClick=${() => { G.more = more ? "" : s.id; G.draw(); }}>${more ? "Show less" : "Show all " + l.length}</button></li>` : ""}</ul>` : ""; };
const Types = ({ n }) => html`<select name=${n} aria-label="Damage type"><option value="">Any</option>${Live.TYPES.map((t) => html`<option key=${t} value=${t}>${t[0].toUpperCase() + t.slice(1)}</option>`)}</select>`;
const Send = ({ s }) => {
  // others: who else gets the same thing. Each has their own prompt and answers for themselves. The ticks go after every send, so the next hit isn't for all of them by mistake
  const c = s.card, isDown = (x) => !!x.card && x.card.hp.m > 0 && x.card.hp.c <= 0, down = isDown(s), others = Object.values(G.seats).filter((x) => x !== s && !x.gone && !G.wait[x.id]).sort((a, b) => a.t - b.t);
  const all = (f, b) => { const to = new FormData(f).getAll("to"); for (const x of [s].concat(others.filter((x) => to.includes(x.id)))) { const y = b(x); if (y) G.give(x.id, y); } for (const e of f.querySelectorAll("[name=to]")) e.checked = false; }, go = (f, t) => {
    const v = (k) => String(new FormData(f).get(k) || "").trim(), amt = (k) => (/^[1-9]\d{0,3}$/.test(v(k)) ? Number(v(k)) : 0), n = amt("n"), n2 = t === "hit" && v("n2") ? amt("n2") : -1; if (!n) return f.elements.n.focus(); if (!n2) return f.elements.n2.focus(); const by = Live.text(60)(v("by")) || undefined;
    all(f, (x) => (t === "hit" ? { t, by, parts: [{ n, type: v("type") }].concat(n2 > 0 ? [{ n: n2, type: v("type2") }] : []), ...(isDown(x) && v("crit") ? { crit: true } : {}) } : { t, by, n })); for (const k of ["n", "n2"]) if (f.elements[k]) f.elements[k].value = ""; if (f.elements.crit) f.elements.crit.checked = false; f.elements.n.focus();
  }, b = (t, w, cls) => html`<button type="button" class=${cls} onClick=${(e) => go(e.target.form, t)}>${w}</button>`;
  return html`<form class="dmq" onSubmit=${(e) => { e.preventDefault(); go(e.target, "hit"); }}><h3>Send</h3><div class="dmqr"><label><span>Amount</span><input name="n" inputmode="numeric" maxlength="4" autocomplete="off" /></label><label><span>Damage type</span><${Types} n="type" /></label></div>
    ${G.two ? html`<div class="dmqr"><label><span>And</span><input name="n2" aria-label="Second amount" inputmode="numeric" maxlength="4" autocomplete="off" /></label><label><span>Second type</span><${Types} n="type2" /></label></div>` : html`<button type="button" class="lnk" onClick=${() => { G.two = true; G.draw(); }}>Add a second damage type</button>`}
    <label><span>From (they see this)</span><input name="by" maxlength="60" autocomplete="off" /></label>${down ? html`<label class="ck"><input type="checkbox" name="crit" /> <span>Critical hit: two failed death saves</span></label>` : ""}
    ${others.length ? html`<fieldset><legend>Also send to</legend>${others.map((x) => html`<label class="ck" key=${x.id}><input type="checkbox" name="to" value=${x.id} /> <span>${x.name}${G.here.has(x.id) ? "" : " (not here)"}</span></label>`)}</fieldset>` : ""}<div class="btns">${b("hit", "Damage", "red")}${b("heal", "Heal", "heal")}${b("temp", "Temporary HP", "")}</div>
    <${Sent} s=${s} /><h3>Conditions</h3><div class="chips">${Live.CONDS.map((k) => { const has = !!c && (c.cond || []).includes(k), out = sentTo(s).some(({ x, w }) => (w === "way" || w === "wait") && x.b.c === k); return html`<button type="button" key=${k} disabled=${out} class=${has ? "on" : ""} aria-pressed=${String(has)} onClick=${(e) => { const f = e.target.form, by = Live.text(60)(String(new FormData(f).get("by") || "")) || undefined; all(f, (x) => (x !== s && has !== !!(x.card && (x.card.cond || []).includes(k)) ? null : { t: has ? "uncond" : "cond", by, c: k })); }}>${k}</button>`; })}</div></form>`;
};
const Tile = ({ s }) => {
  const c = s.card, st = state(s), due = sentTo(s).filter(isDue); return html`<button type="button" class=${"dmt" + (st.old ? " old" : "")} data-seat=${s.id} aria-expanded=${String(G.open === s.id)} onClick=${() => { G.open = G.open === s.id ? "" : s.id; G.draw(); }}>
    <span class="dmr"><span class="dmn">${s.name}</span><small>${st.t}</small></span>${c ? html`<small>${dash(c.cls)}</small><${Hp} c=${c} /><${Chips} c=${c} /><span>Passive Perc. ${dash(c.pp)}${(c.dc || []).length ? " · Spell DC " + c.dc.join(", ") : ""}</span><${Lack} c=${c} />` : html`<span>Their numbers arrive when they open the app.</span>`}${due.length ? html`<span class="dmu">${due.at(-1).x.ask ? "Asks to undo: " : due.at(-1).w === "lost" ? "Send again? " : "Waiting: "}${dealt(due.at(-1).x.b)}${due.length > 1 ? " and " + (due.length - 1) + " more" : ""}</span>` : ""}</button>`;
};
const Pairs = ({ l, w }) => html`<dl class=${"dmg" + (w ? " w2" : "")}>${l.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${dash(v)}</dd></div>`)}</dl>`;
const Detail = ({ s }) => {
  const c = s.card, st = state(s), up = G.st === "up"; return html`<section class="fr dmd" aria-label=${s.name}><h2><span>${s.name}</span><button type="button" class="sm" onClick=${() => { G.open = ""; G.draw(); }}>Close</button></h2>
    <p><small>${st.t}. ${s.dev}</small></p>${!st.on && c ? html`<p class="hint">The last numbers their device sent. They still count: only their own device changes them.</p>` : ""}
    ${c ? html`<${Hp} c=${c} /><${Chips} c=${c} /><${Lack} c=${c} />` : ""}${G.live && !G.over && !s.gone ? html`<${Send} key=${s.id} s=${s} />` : html`<${Sent} s=${s} />`}
    ${c ? html`<${Pairs} w=1 l=${[["Level", c.lv], ["Proficiency", c.pb], ["Initiative", c.init], ["Speed", c.spd], ["Passive Perc.", c.pp], ["Spell DC", (c.dc || []).join(", ")], ["Inspiration", c.insp ? "Yes" : "No"]]} />${c.ds && !(c.hp.m > 0 && c.hp.c <= 0) ? html`<p>Death saves: ${c.ds[0]} passed, ${c.ds[1]} failed</p>` : ""}
      ${c.initm ? html`<p>Initiative: ${c.initm}</p>` : ""}${(c.fx || []).length ? html`<h3>Effects</h3><p>${c.fx.join(", ")}</p>` : ""}${(c.res || []).length ? html`<h3>Defenses</h3>${c.res.map((x) => html`<p key=${x}>${x}</p>`)}` : ""}
      ${(c.slots || []).length ? html`<h3>Spell slots left</h3><${Pairs} l=${c.slots.map(([l, m, u]) => ["Level " + l, Math.max(0, m - u) + " of " + m])} />` : ""}${(c.lim || []).length ? html`<h3>Limited features left</h3>${c.lim.map(([n, m, u, r], i) => html`<p class="dmr" key=${i}><span>${n}${r ? html` <small>${r}</small>` : ""}</span><b>${Math.max(0, m - u)} of ${m}</b></p>`)}` : ""}${(c.hd || []).length ? html`<h3>Hit dice left</h3><${Pairs} l=${c.hd.map(([d, m, u]) => [d, Math.max(0, m - u) + " of " + m])} />` : ""}
      <h3>Saves</h3><${Pairs} l=${Object.entries(c.sv || {})} /><h3>Skills</h3><${Pairs} w=1 l=${Object.keys(SKN).filter((k) => c.sk && c.sk[k] !== undefined).map((k) => [SKN[k], c.sk[k]])} />` : html`<p>Nothing has arrived from their device yet.</p>`}
    <div class="dmx"><button type="button" class="sm" disabled=${!up} onClick=${() => { G.ask = { t: "Remove " + s.name + "?", m: "Their device stops sharing with you. To come back they need a new code. Their character is not touched.", yes: "Remove", f: () => G.remove(s.id) }; G.draw(); }}>Remove from the campaign</button>${up ? "" : html`<p class="hint">Start the session to remove someone.</p>`}</div></section>`;
};
const Knock = ({ k }) => {
  const l = Object.values(G.seats), same = l.find((s) => s.name.toLowerCase() === k.name.toLowerCase()), p = G.pick[k.at] || "", b = k.busy; return html`<div class="dmk"><p><b>${k.name}</b><small>${k.dev}</small></p>${same ? html`<button type="button" class="main" disabled=${b} onClick=${() => G.letIn(k, same.id)}>${same.name}, on a new device</button>` : ""}<button type="button" class=${same ? "" : "main"} disabled=${b} onClick=${() => G.letIn(k)}>New party member</button>
    ${l.some((s) => s !== same) ? html`<select aria-label="Someone who changed device" disabled=${b} onChange=${(e) => { G.pick[k.at] = e.target.value; G.draw(); }}><option value="">Someone who changed device…</option>${l.filter((s) => s !== same).map((s) => html`<option key=${s.id} value=${s.id} selected=${p === s.id}>${s.name}</option>`)}</select>${p && G.seats[p] ? html`<button type="button" class="main" disabled=${b} onClick=${() => G.letIn(k, p)}>Let in as ${G.seats[p].name}</button>` : ""}` : ""}<button type="button" disabled=${b} onClick=${() => G.no(k)}>No</button></div>`;
};
const Door = () => html`<section class="fr" aria-label="Join panel"><div class="dmo"><div><h2>Join code</h2><p class="dmc" aria-label=${G.code.split("").join(" ")}>${G.doorUp ? G.code.slice(0, 3) + " " + G.code.slice(3) : "… …"}</p></div><button type="button" onClick=${() => G.closeDoor()}>Stop letting people in</button></div><p>Each player opens their character, chooses <b>Join a game</b> and types this code. They knock, and you let them in. It works until you close this panel.</p><div role="status">${G.knocks.length ? G.knocks.map((k) => html`<${Knock} key=${k.at} k=${k} />`) : html`<p class="hint">Nobody is knocking.</p>`}</div></section>`;
const Bad = () => (G.bad ? html`<p class="dme" role="alert">${G.bad}</p>` : ""), Pass = () => html`<label class="fl"><span>Host password</span><input name="host" type="password" autocomplete="off" required maxlength="256" /></label><p class="hint">The password you set in Cloudflare. It is used once, to set the campaign up, and is never saved.</p>`;
const val1 = (e, n) => String(new FormData(e.target).get(n) || "").trim();
const NewCamp = () => html`<form class="fr dmf" onSubmit=${(e) => { e.preventDefault(); const n = Live.text(60)(val1(e, "name")); if (n) G.make(n, Number(val1(e, "ed")) === 2014 ? 2014 : 2024, val1(e, "host")); }}><h2>Start a campaign</h2><label class="fl"><span>Its name. Your players see this</span><input name="name" required maxlength="60" autocomplete="off" /></label><label class="fl"><span>Rules</span><select name="ed"><option value="2024">2024 rules</option><option value="2014">2014 rules</option></select></label><${Pass} /><${Bad} /><div class="btns"><button class="main">Create the campaign</button>${G.camps.length ? html`<button type="button" onClick=${() => { G.form = ""; G.draw(); }}>Cancel</button>` : ""}</div></form>`;
const Host = () => { const busy = !!G.line; return html`<form class="fr dmf" onSubmit=${(e) => { e.preventDefault(); if (!busy) G.setUp(val1(e, "host")); }}><h2>${G.c.name}</h2><p>One more step: the relay needs the host password to set this campaign up.</p><${Pass} /><${Bad} /><div class="btns"><button class="main" disabled=${busy}>${busy ? (G.st === "off" ? "No connection yet…" : "Setting up…") : "Set it up"}</button></div></form>`; };
const Bar = ({ t, s, b, f }) => html`<div class="dmb"><p><b>${t}</b>${s ? html`<small>${s}</small>` : ""}</p>${b ? html`<button type="button" class="main" onClick=${f}>${b}</button>` : ""}</div>`;
const Bars = () => {
  const o = G.over && G.over[0], alone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; return html`${/, Safari$/.test(Live.device()) && !alone ? html`<${Bar} t="Don't run a game from Safari" s="It can delete your campaigns after a week without a visit. Open this page in Chrome or Edge, and start your campaign there." />` : ""}
    ${o === 4001 ? html`<${Bar} t="This campaign is open somewhere else" s="Only one screen can run it at a time." b="Use this one" f=${() => { G.over = null; G.st = ""; G.line.go(); G.draw(); }} />` : o === 4002 ? html`<${Bar} t="This app is too old for the relay" s="Update it, then start again." b="Update" f=${() => G.renew()} />` : o ? html`<${Bar} t="The connection was closed" b="Connect again" f=${() => { G.connect(G.job); }} />` : ""}
    ${G.update && !G.live && G.update !== "done" ? html`<${Bar} t="An update is ready" b=${G.update === "reload" ? "Reload" : "Update now"} f=${() => G.renew()} />` : ""}${G.note ? html`<div class="dmb" role="status"><p>${G.note}</p></div>` : ""}`;
};
const Ask = () => { const a = G.ask, end = () => { G.ask = null; G.draw(); }; return a ? html`<dialog class="dlg narrow" ref=${(d) => { if (d && !d.open) d.showModal(); }} onCancel=${(e) => { e.preventDefault(); end(); }}><h2>${a.t}</h2><div class="body"><p>${a.m}</p></div><footer><button type="button" class="red" onClick=${() => { end(); a.f(); }}>${a.yes}</button><button type="button" onClick=${end}>Cancel</button></footer></dialog>` : ""; };
const App = () => {
  const c = G.c, l = Object.values(G.seats).filter((s) => !(G.wait[s.id] && G.wait[s.id].fresh)).sort((a, b) => a.t - b.t), up = G.st === "up", on = G.live, there = l.filter((s) => G.here.has(s.id)).length, fresh = G.form === "new" || !c, host = c && (G.form === "host" || !c.made), s = G.open && G.seats[G.open];
  return html`<header class="dmh"><div class="pad"><h1>${fresh ? "Run a game" : c.name}</h1>${Live.test ? html`<span class="tcopy">Test copy</span>` : ""}${!fresh && G.camps.length > 1 && !on ? html`<select aria-label="Campaign" onChange=${(e) => G.choose(e.target.value)}>${G.camps.map((x) => html`<option key=${x.id} value=${x.id} selected=${x === c}>${x.name}</option>`)}</select>` : ""}
      <p class=${"dms" + (on && !up && G.st ? " bad" : "")} role="status">${fresh || host ? "" : !on ? "No session is on" : up ? "Connected" + (l.length ? ". " + there + " of " + l.length + " here" : "") : G.st === "over" ? "Not connected" : G.st === "off" ? "Reconnecting…" : "Connecting…"}</p>
      <div class="btns">${fresh || host ? "" : on ? html`${G.door || G.asking ? "" : html`<button type="button" class=${l.length ? "" : "main"} disabled=${!up} onClick=${() => G.ask4code()}>Let people join</button>`}<button type="button" onClick=${() => G.finish()}>End session</button>` : html`<button type="button" class="main" onClick=${() => G.begin()}>Start session</button>`}<button type="button" onClick=${() => Live.go("p")}>My character</button></div></div></header>
    <div class="pad"><${Bars} />${!G.ready ? "" : fresh ? html`<div class="dmm"><${NewCamp} /></div>` : html`<div class=${"dmm" + (s ? " two" : "")}><div class="dml">${host ? html`<${Host} />` : ""}${G.door && !G.closing ? html`<${Door} />` : ""}
      ${host ? "" : l.length ? html`<div class="dmp">${l.map((x) => html`<${Tile} key=${x.id} s=${x} />`)}</div>` : html`<section class="fr"><h2>Nobody has joined yet</h2><p>${on ? "Press Let people join, and read the code out to your players. They do this once." : "Start a session, then let people join. They do this once, and are connected by themselves after that."}</p></section>`}
      <details class="dmx"><summary>This campaign</summary><p>${c.ed} rules. It is kept on this computer only, in this browser.</p><div class="btns"><button type="button" disabled=${on} onClick=${() => { G.form = "new"; G.bad = ""; G.draw(); }}>Start another campaign</button><button type="button" onClick=${() => { G.ask = { t: "Delete this campaign?", m: "It is removed from this computer and from the relay, and every device in it is disconnected. This can't be undone. Characters are not touched.", yes: "Delete", f: () => G.wipe() }; G.draw(); }}>Delete this campaign</button></div></details></div>${s ? html`<${Detail} s=${s} />` : ""}</div>`}</div>
    <${Ask} />`;
};
if (Live.on()) { Live.set("side", "dm"); G.start().catch((e) => { console.error(e); G.ready = true; G.bad = "The campaigns on this computer could not be read."; G.draw(); }); G.updates().catch((e) => console.warn("app", e)); setInterval(() => G.tick(), 15000); setInterval(() => G.nudge(), 1000); document.addEventListener("visibilitychange", () => G.draw()); document.addEventListener("keydown", (e) => { if (e.key === "Escape" && G.open && !G.ask) { G.open = ""; G.draw(); } }); }
else { Live.set("side", "p"); location.replace("./"); } // hidden on this device
