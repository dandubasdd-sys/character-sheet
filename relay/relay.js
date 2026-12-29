import { DurableObject } from "cloudflare:workers";
// The relay: passes messages between the DM's laptop and the players' devices, and keeps none of them.
//
//   /r/ROOM   a campaign's own room. ROOM is 22 random characters that the DM side makes
//   /c/CODE   the waiting room for a join code. It means something only while the DM's join panel is connected to it
//
// Every message is JSON with a kind, k. The first one is always hello, with v, the version of these messages that the device speaks.
// Then the device waits for "in" (or "wait", at a code) before it says anything else: sending early closes the connection.
//   to a room, DM       {k:"hello", v, role:"dm", key, host}       host, the host password: only to make a room, or to take one over with a new key
//   to a room, player   {k:"hello", v, role:"p", id, key}          id: the seat
//   to a code, DM       {k:"hello", v, role:"dm", room, until, pass}   as the room gave them
//   to a code, player   {k:"hello", v, role:"p", key, name, dev}   key: the SHA-256 of the key it will use. dev: what kind of device
//
// In a room, the relay says   in {v, seats}   here {b: ids}   left {id}
//   the DM may say            seat {id, key}   unseat {id}   end   code      and gets the same kind back: seat {id, ok}, unseat {id}, end, code {b: {code, until, pass}}
//   a player may say          leave
//   passed on, and only these: do, ok, now   (from a player to the DM; from the DM to one seat, or to "*")
// At a code, the DM hears     knock {b: {at, name, dev, key}}   gone {at}   and answers let {at, id} (first seat that key in the room) or no {at}
//   the player hears          wait   then come {room, id}
//
// "p" gets "q" back without waking anything. Reasons a connection is closed, for the app to act on:
//   4001 a newer connection has this place   4004 that code means nothing           4007 the DM said no
//   4002 the app is too old           4005 not in this party (any more)      4008 too many wrong passwords, wait a minute
//   4003 needs the host password      4009 ask the room for another code     1013 full, try again      1000 done      others: a rule was broken
const NEWEST = 1, OLDEST = 1;                                         // the relay goes out before the app, so it has to understand the app players have now as well as the next one
const MAX_BYTES = 65536, MAX_STRANGERS = 10, BURST = 1000, PER_SECOND = 60, MAX_SEATS = 40, TRIES = 10, TRY_MS = 6000, PASS_MS = 12 * 3600 * 1000, MIN_PASSWORD = 20;
const PASS = ["do", "ok", "now"], ROOM = /^[A-Za-z0-9_-]{22}$/, ID = /^(?!dm$)[A-Za-z0-9_-]{1,40}$/, KEY = /^[A-Za-z0-9_-]{22,128}$/, HASH = /^[0-9a-f]{64}$/, LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // 32 of them, so a random byte picks fairly
const J = JSON.stringify, is = (v, shape) => typeof v === "string" && shape.test(v), text = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;

const bytes = (s) => new TextEncoder().encode(s), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const scramble = (s) => crypto.subtle.digest("SHA-256", bytes(s)), hash = async (s) => hex(await scramble(s));
const same = async (a, b) => crypto.subtle.timingSafeEqual(await scramble(a), await scramble(b));                                                                              // takes as long for a near miss as for a wild guess
const sign = async (env, s) => hex(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", bytes(env.HOST_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), bytes(s)));
const place = (ip) => { if (!ip.includes(":")) return ip; const [a, b = ""] = ip.split("::"), x = a.split(":"), y = b ? b.split(":") : []; return [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill("0"), ...y].slice(0, 4).join(":"); };   // one home has many long addresses, all with the same first half

export default {
  async fetch(req, env) {
    if (typeof env.HOST_PASSWORD !== "string" || env.HOST_PASSWORD.length < MIN_PASSWORD) return new Response(`Not ready: HOST_PASSWORD is missing, or shorter than ${MIN_PASSWORD} characters.\n`, { status: 503 });
    if (req.headers.get("Upgrade") !== "websocket") return new Response("The relay is running.\n");
    const url = new URL(req.url), m = url.pathname.match(/^\/(?:r\/([A-Za-z0-9_-]{22})|c\/([A-HJ-NP-Z2-9]{6}))$/), from = req.headers.get("Origin");
    if (!m || !env.ALLOW.split(" ").some((a) => from === (a === "self" ? url.origin : a))) return new Response("no", { status: 404 });
    return (m[1] ? env.ROOM.getByName(m[1]) : env.DOOR.getByName(m[2])).fetch(req);
  },
};

// What a room and a waiting room share: nobody gets past hello without being checked, and one bad message closes one connection.
// Each connection carries a small note that survives sleep: { at, on, t, ip, st } and, after hello, who it is. on: the room or code it came to
//   st: "new" (said nothing yet), "checking", "waiting" (at a code, for the DM), "in"
class Guarded extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.rate = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("p", "q")); }
  all(...st) { return this.ctx.getWebSockets().filter((s) => s.readyState === 1).map((s) => [s, s.deserializeAttachment()]).filter((x) => x[1] && (!st.length || st.includes(x[1].st))); }
  log(what, more) { console.log(J({ what, ...more, ...(this.pushed && { pushed: this.pushed }) })); this.pushed = 0; }        // counts and reasons only: never names, keys, codes, rooms, addresses or messages. Never call it from fetch: Cloudflare may add the address of that visit, which names the room
  shut(ws, code, why) {                                               // forget it first: messages already on their way are then ignored
    const w = ws.deserializeAttachment(); ws.serializeAttachment(null); this.rate.delete(ws); this.log("closed", { code, why }); ws.close(code, why); if (w) this.gone(w);
  }
  swap(ws) { ws.serializeAttachment(null); this.shut(ws, 4001, "opened somewhere else"); }          // the same one again on a new connection. The note goes first, so nobody hears that it left
  late(w, l) { return l.some((x) => x[1].t > w.t); }                  // a slow hello, after the same device has already come back on a newer connection

  async fetch(req) {
    const strangers = this.all("new", "checking").sort((x, y) => x[1].t - y[1].t);                    // when it is full, the one who has waited longest goes. A real device says hello at once, so refusing newcomers instead would only keep the party out
    while (strangers.length >= MAX_STRANGERS) { const [s] = strangers.shift(); s.serializeAttachment(null); s.close(1013, "busy"); this.pushed = (this.pushed || 0) + 1; }
    const [a, b] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(b); b.serializeAttachment({ st: "new", at: crypto.randomUUID(), on: new URL(req.url).pathname.slice(3), t: Date.now(), ip: req.headers.get("CF-Connecting-IP") || "" });
    return new Response(null, { status: 101, webSocket: a });
  }
  tooFast(ws) {                                                       // forgotten while asleep, which is fine: asleep means quiet
    const now = Date.now(), r = this.rate.get(ws) || { left: BURST, t: now }; r.left = Math.min(BURST, r.left + ((now - r.t) / 1000) * PER_SECOND) - 1; r.t = now; this.rate.set(ws, r); return r.left < 0;
  }
  async webSocketMessage(ws, raw) { try { await this.read(ws, raw); } catch (e) { this.log("error", { name: e.name }); try { this.shut(ws, 1011, "error"); } catch {} } }
  async read(ws, raw) {
    const w = ws.deserializeAttachment(); if (!w) return;             // already being closed
    if (typeof raw !== "string") return this.shut(ws, 1003, "text only");
    if (raw.length > MAX_BYTES) return this.shut(ws, 1009, "too big");
    if (this.tooFast(ws)) return this.shut(ws, 1008, "too fast");
    let m; try { m = JSON.parse(raw); } catch { return this.shut(ws, 1003, "not readable"); }
    if (!m || typeof m !== "object" || Array.isArray(m) || typeof m.k !== "string") return this.shut(ws, 1008, "wrong shape");
    if (w.st === "in") return this.said(ws, w, m);
    if (w.st !== "new") return this.shut(ws, 1008, "wait to be let in");
    if (m.k !== "hello" || !Number.isInteger(m.v)) return this.shut(ws, 1008, "hello first");
    if (m.v < OLDEST) return this.shut(ws, 4002, "update the app");
    const { ip, ...rest } = w; ws.serializeAttachment({ ...rest, st: "checking" });                    // before any waiting, so a second message can't slip past
    return this.hello(ws, rest, m, ip);
  }
  still(ws) { const w = ws.deserializeAttachment(); return ws.readyState === 1 && w && w.st === "checking"; }                                                  // after any waiting: is it still there?
  webSocketClose(ws) { this.rate.delete(ws); const w = ws.deserializeAttachment(); if (w) { ws.serializeAttachment(null); this.gone(w); } }
  webSocketError(ws) { this.webSocketClose(ws); }
}

// A campaign's room. It saves who may come in, as a seat and a scrambled key, and nothing else. A room nobody has made with the host password saves nothing at all.
export class Room extends Guarded {
  q(s, ...a) { return this.ctx.storage.sql.exec(s, ...a).toArray(); }
  made() { return this.q("SELECT 1 FROM sqlite_master WHERE type='table' AND name='seat'").length > 0; }
  key(id) { return this.made() ? this.q("SELECT key FROM seat WHERE id=?", id)[0]?.key : undefined; }
  save(id, h) { this.q("INSERT INTO seat VALUES(?,?) ON CONFLICT(id) DO UPDATE SET key=excluded.key", id, h); }
  seats() { return this.q("SELECT id FROM seat WHERE id<>'dm' ORDER BY id").map((r) => r.id); }
  of(id) { return this.all("in").filter((x) => x[1].id === id); }
  tell(id, m) { this.of(id).forEach(([s]) => s.send(J(m))); }
  gone(w) { if (w.st === "in") this.here(); }
  here() { const l = this.all("in"), m = J({ k: "here", b: l.map((x) => x[1].id) }); l.forEach(([s]) => s.send(m)); }

  async hello(ws, w, m, ip) {
    const dm = m.role === "dm", id = dm ? "dm" : m.id; if (!is(m.key, KEY) || (!dm && !is(id, ID)) || (m.host !== undefined && !text(m.host, 256))) return this.shut(ws, 1008, "hello first");
    const h = await hash(m.key); let host = false;
    if (dm && this.key("dm") !== h) { const no = await this.refuse(ip, m.host); if (no) return this.still(ws) && this.shut(ws, ...no); host = true; }
    if (!this.still(ws)) return;                                      // everything from here to the end happens in one go
    if (host) { this.q("CREATE TABLE IF NOT EXISTS seat(id TEXT PRIMARY KEY, key TEXT NOT NULL) WITHOUT ROWID"); this.save("dm", h); }
    if (this.key(id) !== h) return this.shut(ws, 4005, "not in this party");
    if (!host && this.late(w, this.of(id))) return this.swap(ws);
    this.of(id).forEach(([s]) => this.swap(s));
    ws.serializeAttachment({ ...w, st: "in", id }); ws.send(J({ k: "in", v: NEWEST, ...(dm && { seats: this.seats() }) })); this.here(); this.log("in", { here: this.all("in").length });
  }
  async refuse(ip, host) {                                            // counted before it is looked at, so guesses sent all at once are counted too
    if (host === undefined) return [4003, "host password needed"];
    const tries = this.env.TRIES.getByName(await sign(this.env, "tries " + place(ip))); if (!(await tries.take())) return [4008, "too many wrong passwords"];
    if (!(await same(host, this.env.HOST_PASSWORD))) return [4003, "wrong host password"]; await tries.back();
  }

  async said(ws, w, m) {
    if (PASS.includes(m.k)) return this.pass(w, m);
    if (w.id !== "dm") { if (m.k !== "leave") return this.shut(ws, 1008, "unknown kind"); this.q("DELETE FROM seat WHERE id=?", w.id); this.tell("dm", { k: "left", id: w.id }); return this.shut(ws, 1000, "left"); }
    if (m.k === "code") return this.code(ws, w.on);
    if (m.k === "end") { this.all().forEach(([s]) => s !== ws && this.shut(s, 4005, "campaign deleted")); await this.ctx.storage.deleteAll(); ws.send(J({ k: "end" })); return this.shut(ws, 1000, "campaign deleted"); }
    if (!["seat", "unseat"].includes(m.k)) return this.shut(ws, 1008, "unknown kind");
    if (!is(m.id, ID) || (m.k === "seat" && !is(m.key, HASH))) return this.shut(ws, 1008, "wrong shape");
    if (m.k === "unseat") { this.q("DELETE FROM seat WHERE id=?", m.id); this.of(m.id).forEach(([s]) => this.shut(s, 4005, "removed")); return ws.send(J({ k: "unseat", id: m.id })); }
    const was = this.key(m.id), ok = !!was || this.seats().length < MAX_SEATS;
    if (ok && was !== m.key) { this.save(m.id, m.key); this.of(m.id).forEach(([s]) => this.shut(s, 4005, "another device has this seat")); }
    ws.send(J({ k: "seat", id: m.id, ok }));
  }
  pass(w, m) {                                                        // rebuilt, so nobody can add to it or say it is from someone else
    const dm = w.id === "dm", to = dm ? m.to : "dm", s = J({ k: m.k, from: w.id, to, e: m.e, n: m.n, o: m.o, b: m.b });
    this.all("in").forEach(([o, x]) => { if (dm ? x.id !== "dm" && (to === "*" || to === x.id) : x.id === "dm") o.send(s); });
  }
  async code(ws, room) {                                                    // a new join code, and a pass that proves this room's DM asked for it. Nothing is saved: the waiting room can check the pass by itself
    const code = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => LETTERS[b & 31]).join(""), until = Date.now() + PASS_MS, pass = await sign(this.env, `door ${code} ${room} ${until}`); if (ws.readyState === 1) ws.send(J({ k: "code", b: { code, until, pass } }));
  }
}

// The waiting room for one code. It saves nothing, and passes nothing on but the DM's yes or no.
export class Door extends Guarded {
  dm() { return this.all("in")[0]; }
  gone(w) { if (w.st === "in") this.all("waiting").forEach(([s]) => this.shut(s, 4004, "the code has closed")); else if (w.st === "waiting") this.dm()?.[0].send(J({ k: "gone", at: w.at })); }
  knock(dm, w) { dm.send(J({ k: "knock", b: { at: w.at, name: w.name, dev: w.dev, key: w.key } })); }

  async hello(ws, w, m) {
    if (m.role !== "dm") {
      if (!is(m.key, HASH) || !text(m.name, 40) || !text(m.dev, 40)) return this.shut(ws, 1008, "hello first");
      const dm = this.dm(); if (!dm) return this.shut(ws, 4004, "no such code");
      this.all("waiting").forEach(([s, x]) => x.key === m.key && this.shut(s, 4001, "opened somewhere else"));                                           // the same device again: the DM hears that the first has gone, so can't let in a dead one
      if (this.all("waiting").length >= MAX_STRANGERS) return this.shut(ws, 1013, "full");
      const me = { ...w, st: "waiting", key: m.key, name: m.name, dev: m.dev }; ws.serializeAttachment(me); ws.send(J({ k: "wait" })); return this.knock(dm[0], me);
    }
    if (!is(m.room, ROOM) || !Number.isInteger(m.until) || !text(m.pass, 64)) return this.shut(ws, 1008, "hello first");
    const good = await same(m.pass, await sign(this.env, `door ${w.on} ${m.room} ${m.until}`)); if (!this.still(ws)) return;
    const old = this.dm(); if (!good || m.until < Date.now() || (old && old[1].room !== m.room)) return this.shut(ws, 4009, "ask for another code");
    if (old && this.late(w, [old])) return this.swap(ws);
    if (old) this.swap(old[0]);                                       // those waiting stay
    ws.serializeAttachment({ ...w, st: "in", room: m.room }); ws.send(J({ k: "in", v: NEWEST })); this.all("waiting").forEach((x) => this.knock(ws, x[1]));
  }
  said(ws, w, m) {
    if (!["let", "no"].includes(m.k)) return this.shut(ws, 1008, "unknown kind"); if (!text(m.at, 40) || (m.k === "let" && !is(m.id, ID))) return this.shut(ws, 1008, "wrong shape");
    const x = this.all("waiting").find((x) => x[1].at === m.at);      // the exact connection the DM saw, not a name anyone could use
    if (x && m.k === "let") { x[0].send(J({ k: "come", room: w.room, id: m.id })); this.shut(x[0], 1000, "let in"); } else if (x) this.shut(x[0], 4007, "the DM said no");
    if (m.k === "let") ws.send(J({ k: "let", at: m.at, ok: !!x }));
  }
}

// Counts wrong host passwords from one address, across all rooms. It saves nothing, so it forgets after some ten quiet seconds: a patient guesser gets about one try a second. The length of the password is what stops one.
export class Tries extends DurableObject {
  left = TRIES; t = Date.now();
  take() { const now = Date.now(); this.left = Math.min(TRIES, this.left + (now - this.t) / TRY_MS); this.t = now; if (this.left < 1) return false; this.left--; return true; }
  back() { this.left = Math.min(TRIES, this.left + 1); }
}
