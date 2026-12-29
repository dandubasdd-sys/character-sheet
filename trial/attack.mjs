// Tries to get past the relay's guards. Start it first: npm run relay
import WebSocket from "ws"; import { randomBytes } from "crypto";
const HOST = "ws://localhost:8798/r/", O = { origin: "http://localhost:8123" }, S = JSON.stringify, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0, n = 0; const check = (what, ok, saw) => { n++; if (!ok) bad++; console.log((ok ? "ok    " : "WRONG ") + what + (ok ? "" : "   saw: " + S(saw))); };
const sock = (room, o = O) => new Promise((done) => { const w = new WebSocket(HOST + room, o); w.log = []; w.on("open", () => (w.opened = 1)); w.on("message", (d) => w.log.push(JSON.parse(d))); w.on("close", (c) => (w.dead = c)); w.on("error", () => done(w)); w.on("open", () => done(w)); });
const hello = async (room, role, id, key, name = "Bryn") => { const w = await sock(room); if (!w.dead) w.send(S({ k: "hello", role, id, key, name })); await wait(150); return w; };
const party = async () => { const room = randomBytes(16).toString("base64url"), dm = await hello(room, "dm", "dm", "dm-key"); const add = async (id) => { const p = await hello(room, "p", id, "key-" + id); const k = dm.log.filter((m) => m.k === "knock").at(-1); dm.send(S({ k: "let", b: k.b.at })); await wait(150); return p; }; return { room, dm, add }; };
const rows = async (dm) => { dm.send('{"k":"stat"}'); await wait(150); return dm.log.filter((m) => m.k === "stat").at(-1).b; };

const A = await party(), a = await A.add("a"), b = await A.add("b"), fine = () => [A.dm, a, b].every((w) => w.readyState === 1);
for (const [what, msg] of [["nothing but null", "null"], ["a number", "7"], ["a list", "[]"], ["text that isn't JSON", "{"], ["a hello without a key", S({ k: "hello", id: "x", name: "X" })], ["a key that isn't text", S({ k: "hello", id: "x", name: "X", key: {} })], ["the DM's id as a player", S({ k: "hello", role: "p", id: "dm", name: "X", key: "k" })], ["a game message before hello", S({ k: "do", b: 1 })], ["70,000 characters", "x".repeat(70000)]]) {
  const w = await sock(A.room); w.send(msg); await wait(250); check("a stranger who sends " + what + " is closed, and the party stays on", !!w.dead && fine(), { stranger: w.dead, party: fine() });
}
const far = await sock(A.room, { origin: "https://example.com" }); check("another website can't connect", !far.opened, far.dead);
const imp = await hello(A.room, "dm", "dm", "guess"); check("the DM's place needs the DM's key", imp.dead === 1008, imp.dead);
const imp2 = await hello(A.room, "p", "a", "guess"); check("a player's place needs that player's key", imp2.dead === 1008 && fine(), imp2.dead);

A.dm.log.length = 0; b.log.length = 0; const out = await hello(A.room, "p", "c", "key-c"); await wait(100); a.send(S({ k: "now", to: "*", b: { hp: 5 } })); A.dm.send(S({ k: "now", to: "*", b: "turn" })); await wait(200);
check("a stranger who is waiting receives nothing", S(out.log) === '[{"k":"wait"}]', out.log); check("one player's message goes to the DM only", !b.log.some((m) => m.from === "a") && A.dm.log.some((m) => m.from === "a"), b.log); out.terminate();
for (const k of ["here", "knock", "in", "let", "stat"]) { const P = await party(), p = await P.add("p"); P.dm.log.length = 0; p.send(S({ k, b: [] })); await wait(200); check(`a player can't send the relay's own "${k}"`, p.dead === 1008 && !P.dm.log.some((m) => m.from || (m.k === k && k !== "here")), P.dm.log); }

const B = await party(), sq = await hello(B.room, "p", "p2", "squatter"); sq.terminate(); await wait(100); const real = await hello(B.room, "p", "p2", "real"); check("a stranger can't take a player's id by asking first", !real.dead && real.log[0]?.k === "wait", real.dead);
const C = await party(), two = await sock(C.room); two.send(S({ k: "hello", role: "p", id: "x1", key: "a", name: "A" })); two.send(S({ k: "hello", role: "p", id: "x2", key: "b", name: "B" })); await wait(300); check("two hellos at once don't get one connection two places", two.dead === 1008, two.dead);
const D = await party(), w0 = await rows(D.dm); D.dm.log.length = 0; const crowd = await Promise.all(Array.from({ length: 200 }, (_, i) => sock(D.room))); crowd.forEach((w, i) => w.readyState === 1 && w.send(S({ k: "hello", role: "p", id: "z" + i, key: "k", name: "N" }))); await wait(800);
const seen = D.dm.log.filter((m) => m.k === "knock").length, w1 = await rows(D.dm); check("200 strangers at once: at most 10 reach the DM, and nothing is saved", seen <= 10 && w1 === w0, { seen, saved: w1 - w0 }); crowd.forEach((w) => w.terminate()); await wait(400);
const E1 = await party(); const idle = await Promise.all(Array.from({ length: 10 }, () => sock(E1.room))); check("an eleventh stranger is refused", !(await sock(E1.room)).opened); await wait(10500); const late = await hello(E1.room, "p", "late", "k"); check("strangers who say nothing for 10 seconds make way for someone who does", !late.dead && late.log[0]?.k === "wait" && idle.filter((w) => w.readyState > 1).length === 1, { late: late.dead, log: late.log, idle: idle.map((w) => w.dead || w.readyState) });
const F = await party(), f = await F.add("f"); F.dm.log.length = 0; for (let i = 0; i < 5000; i++) f.send('{"k":"now","b":1}'); await wait(4000); const got = F.dm.log.filter((m) => m.k === "now").length; check("a player sending 5,000 messages at once is cut off, and the DM stays on", f.dead === 1008 && got <= 1100 && F.dm.readyState === 1, { closed: f.dead, got });
console.log(bad ? bad + " of " + n + " WRONG" : "all " + n + " held"); process.exit(bad ? 1 : 0);
