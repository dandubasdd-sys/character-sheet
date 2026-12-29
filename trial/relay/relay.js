import { DurableObject } from "cloudflare:workers";

const ALLOW = ["http://localhost:8123", "https://dandubasdd-sys.github.io"];
const MAX_BYTES = 65536, MAX_STRANGERS = 10, SILENT_MS = 10000, BURST = 1000, PER_SECOND = 60;
const PASS = ["do", "ok", "now"];                                     // the only kinds passed between devices
const J = JSON.stringify, text = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

export default {
  async fetch(req, env) {
    const m = new URL(req.url).pathname.match(/^\/r\/([A-Za-z0-9_-]{22})$/);
    if (!m || !ALLOW.includes(req.headers.get("Origin")) || req.headers.get("Upgrade") !== "websocket") return new Response("no", { status: 404 });
    return env.ROOM.getByName(m[1]).fetch(req);
  },
};

// Remembers who may come in, and nothing else. Messages are passed on and forgotten.
// Each connection carries a small note that survives sleep: { at, t, st } plus id, name and h (the scrambled key).
//   st: "new" (said nothing yet), "checking", "waiting" (for the DM), "in"
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.w = 0; this.rate = new Map();
    this.q("CREATE TABLE IF NOT EXISTS dev(id TEXT PRIMARY KEY, name TEXT, key TEXT) WITHOUT ROWID");
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("p", "q"));
  }
  q(s, ...a) { const c = this.ctx.storage.sql.exec(s, ...a), r = c.toArray(); this.w += c.rowsWritten; return r; }
  all() { return this.ctx.getWebSockets().filter((s) => s.readyState === 1).map((s) => [s, s.deserializeAttachment() || {}]); }
  live() { return this.all().filter((x) => x[1].st === "in"); }
  dm() { return this.live().filter((x) => x[1].id === "dm"); }
  log(what, more) { console.log(J({ what, ...more })); }              // counts and reasons only: never names, keys, rooms or messages
  shut(ws, code, why) {                                               // forget it first: messages already on their way are then ignored
    const w = ws.deserializeAttachment(); ws.serializeAttachment(null); this.rate.delete(ws); this.log("closed", { code, why }); ws.close(code, why);
    if (w && w.st === "in") this.here(ws);
  }

  async fetch() {
    const outside = this.all().filter((x) => x[1].st !== "in");
    if (outside.length >= MAX_STRANGERS) {                            // make room by closing one that has been silent, or refuse
      const silent = outside.find((x) => x[1].st === "new" && Date.now() - x[1].t > SILENT_MS);
      if (!silent) { this.log("full"); return new Response("busy", { status: 503 }); }
      this.shut(silent[0], 1008, "said nothing");
    }
    const [a, b] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(b); b.serializeAttachment({ st: "new", at: crypto.randomUUID(), t: Date.now() });
    return new Response(null, { status: 101, webSocket: a });
  }

  tooFast(ws) {                                                       // forgotten while asleep, which is fine: asleep means quiet
    const now = Date.now(), r = this.rate.get(ws) || { left: BURST, t: now };
    r.left = Math.min(BURST, r.left + ((now - r.t) / 1000) * PER_SECOND) - 1; r.t = now; this.rate.set(ws, r); return r.left < 0;
  }

  async webSocketMessage(ws, raw) {
    try { await this.read(ws, raw); } catch (e) { this.log("error", { name: e.name }); try { this.shut(ws, 1011, "error"); } catch {} }   // one bad message closes one connection
  }
  async read(ws, raw) {
    if (typeof raw !== "string") return this.shut(ws, 1003, "text only");
    if (raw.length > MAX_BYTES) return this.shut(ws, 1009, "too big");
    const w = ws.deserializeAttachment(); if (!w) return;             // already being closed
    if (this.tooFast(ws)) return this.shut(ws, 1008, "too fast");
    let m; try { m = JSON.parse(raw); } catch { return this.shut(ws, 1003, "not readable"); }
    if (!m || typeof m !== "object" || Array.isArray(m) || typeof m.k !== "string") return this.shut(ws, 1008, "wrong shape");
    if (w.st === "new") return this.hello(ws, w, m);
    if (w.st !== "in") return this.shut(ws, 1008, "wait to be let in");
    if (w.id === "dm" && m.k === "let") return this.letIn(m.b);
    if (w.id === "dm" && m.k === "stat") return ws.send(J({ k: "stat", b: this.w }));   // the trial only
    if (!PASS.includes(m.k)) return this.shut(ws, 1008, "unknown kind");
    const s = J({ k: m.k, from: w.id, to: m.to, e: m.e, n: m.n, o: m.o, b: m.b });       // rebuilt, so nobody can add to it
    this.live().forEach(([o, x]) => { if (w.id === "dm" ? x.id !== "dm" && (m.to === "*" || m.to === x.id) : x.id === "dm") o.send(s); });
  }

  async hello(ws, w, m) {
    const id = m.role === "dm" ? "dm" : m.id;
    if (m.k !== "hello" || !text(m.key, 128) || !text(m.name, 40) || !text(id, 40) || (id === "dm") !== (m.role === "dm")) return this.shut(ws, 1008, "hello first");
    ws.serializeAttachment({ ...w, st: "checking" });                 // before the wait below, so a second message can't slip past
    const h = await hash(m.key);
    if (ws.readyState !== 1) return;                                  // everything from here to the end happens in one go
    const d = this.q("SELECT key FROM dev WHERE id=?", id)[0];
    if (d && d.key !== h) return this.shut(ws, 1008, "wrong key");
    const me = { ...w, id, name: m.name, h };
    if (d) return this.open(ws, me);
    if (id === "dm") { this.q("INSERT INTO dev VALUES(?,?,?)", id, m.name, h); return this.open(ws, me); }   // the first DM owns the room: step 1 adds the host password here
    ws.serializeAttachment({ ...me, st: "waiting" }); ws.send('{"k":"wait"}');                               // nothing is saved for a stranger
    this.dm().forEach(([s]) => s.send(J({ k: "knock", b: { at: w.at, id, name: m.name } })));
  }
  letIn(at) {                                                         // names the exact connection the DM saw, not an id anyone could use
    const x = this.all().find((x) => x[1].st === "waiting" && x[1].at === at); if (!x) return;
    if (this.q("SELECT 1 FROM dev WHERE id=?", x[1].id)[0]) return this.shut(x[0], 1008, "taken");
    this.q("INSERT INTO dev VALUES(?,?,?)", x[1].id, x[1].name, x[1].h); this.open(x[0], x[1]);
  }
  open(ws, w) {
    this.live().forEach(([s, x]) => { if (x.id === w.id && s !== ws) { s.serializeAttachment(null); s.close(4001, "opened somewhere else"); } });
    ws.serializeAttachment({ ...w, st: "in" }); ws.send(J({ k: "in" })); this.here(); this.log("in", { here: this.live().length });
    if (w.id === "dm") this.all().forEach(([, x]) => { if (x.st === "waiting") ws.send(J({ k: "knock", b: { at: x.at, id: x.id, name: x.name } })); });
  }
  here(but) { const l = this.live().filter((x) => x[0] !== but), m = J({ k: "here", b: l.map((x) => x[1].id) }); l.forEach((x) => x[0].send(m)); }
  webSocketClose(ws) { this.rate.delete(ws); const w = ws.deserializeAttachment(); if (w && w.st === "in") this.here(ws); }
  webSocketError(ws) { this.webSocketClose(ws); }
}
