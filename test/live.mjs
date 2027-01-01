// A whole table on this computer: the relay with the app beside it, as at the test address, a DM's page and players' pages in a real browser.
// Give wire: true to put wires in between that can go silent, W for the players and W2 for the DM. Sample sheets are private: without them the check is skipped
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import pw from "playwright"; import { relay, wait } from "./relay.mjs"; import { wire } from "./wire.mjs";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), SHOTS = path.join(ROOT, "out", "shots"); fs.mkdirSync(SHOTS, { recursive: true });
export const shot = (p, f) => p.screenshot({ path: path.join(SHOTS, f) }), engine = process.env.ENGINE || "chromium", sample = (f) => { const p = path.join(ROOT, "private", "samples", f); if (!fs.existsSync(p)) { console.log("SKIPPED: " + f + " is not in private/samples"); process.exit(0); } return p; };
export const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; ; ) { const v = await Promise.resolve().then(f).catch(() => 0); if (v || Date.now() > end) return v; await wait(40); } };
export function checks() { let bad = 0, n = 0; const ok = (what, v, saw) => { n++; if (!v) bad++; console.log((v ? "ok   " : "FAIL ") + what + (v ? "" : "   saw: " + JSON.stringify(saw))); return !!v; }; ok.end = async (b) => { console.log(bad ? bad + " of " + n + " FAILED" : "all " + n + " held"); if (b) await b.close(); process.exit(bad ? 1 : 0); }; return ok; }
export async function table(o = {}) {
  const [R, b] = await Promise.all([relay({ config: "wrangler.test.jsonc", allow: null }), pw[engine].launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})]), port = Number(new URL(R.web).port), W = o.wire ? await wire(port) : null, W2 = o.wire ? await wire(port) : null, web = W ? W.web : R.web, webDm = W2 ? W2.web : R.web;
  const page = async (x = {}) => {
    const c = x.with ? x.with.context() : await b.newContext({ viewport: x.vp || (x.mobile ? { width: 390, height: 780 } : { width: 1280, height: 900 }), deviceScaleFactor: x.dpr || 1, colorScheme: x.dark ? "dark" : "light", ...(x.mobile ? { isMobile: engine !== "firefox", hasTouch: true } : {}) }), p = await c.newPage();
    p.wrong = []; p.sent = []; p.heard = []; p.on("pageerror", (e) => p.wrong.push(String(e.stack).slice(0, 400))); p.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/ERR_|WebSocket|Failed to load resource/.test(m.text())) p.wrong.push(m.text().slice(0, 300)); });
    p.on("websocket", (w) => { w.on("framesent", (f) => p.sent.push(String(f.payload))); w.on("framereceived", (f) => p.heard.push(String(f.payload))); }); return p;
  };
  const T = { R, W, W2, web, webDm, b, page,
    async dm(x) { const p = await page(x); await p.goto(T.webDm + "/dm.html"); await p.waitForSelector(".dmh"); return p; },
    async create(p, name = "Home campaign", host = R.password) { await p.fill("[name=name]", name); await p.fill("[name=host]", host); await p.click("form .main"); },
    async player(file, x) { const f = sample(file), p = await page(x); await p.goto(T.web + "/"); await p.setInputFiles("#file", f); await p.waitForFunction(() => S.ready && document.body.classList.contains("has"), null, { timeout: 90000 }); await p.waitForTimeout(300); return p; },
    async code(dm) { await dm.click("text=Let people join"); return until(async () => ((await dm.locator(".dmc").innerText()).match(/^([A-Z2-9]{3}) ([A-Z2-9]{3})$/) || []).slice(1).join("")); },
    async knock(p, code) { await p.evaluate(() => Party.act("menu")); await p.fill("#jcode", code); await p.click(".jform .main"); await p.waitForSelector(".jw"); }
  }; return T;
}
