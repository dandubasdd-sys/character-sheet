// A wire between a page and the relay that can go silent without closing, as a phone's does when it changes network; and a page that freezes, as a phone's does when it is locked.
import net from "node:net"; import { wait } from "./relay.mjs";
export async function wire(port) {
  const old = new Set(), live = new Set(), all = new Set(); let off = false; const srv = net.createServer((a) => {
    if (off) return a.destroy(); const b = net.connect(port, "127.0.0.1"), dead = () => old.has(a); all.add(a);
    a.on("data", (d) => { if (/^GET \/[rc]\//.test(d.toString("latin1", 0, 8))) live.add(a); if (!dead()) b.write(d); }); b.on("data", (d) => { if (!dead()) a.write(d); });
    for (const [x, y] of [[a, b], [b, a]]) { x.on("close", () => { if (!dead()) y.destroy(); }); x.on("error", () => {}); } a.on("close", () => { live.delete(a); all.delete(a); });
  }); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  return { web: "http://127.0.0.1:" + srv.address().port, cut: () => { for (const a of live) old.add(a); }, off: (v) => { off = v; if (v) for (const a of all) a.destroy(); } }; // cut: live connections open now stay open and say nothing more. off: nothing gets through at all
}
// locked for ms, with something happening meanwhile. Gives back the moment it was unlocked. Chromium only
export async function lock(p, ms, during) {
  const cdp = (p.cdp ||= await p.context().newCDPSession(p)); await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await cdp.send("Page.setWebLifecycleState", { state: "frozen" }); if (during) await during(); await wait(ms); await cdp.send("Page.setWebLifecycleState", { state: "active" }); const t = Date.now();
  await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); }); return t;
}
