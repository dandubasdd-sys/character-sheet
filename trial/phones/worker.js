// Step 1b only: the relay, plus one bare page for trying real phones, at /phones on the test address. Never on the party's relay. Take it out again after the trial (see "main" in relay/wrangler.test.jsonc)
import relay, { Room, Door, Tries } from "../../relay/relay.js"; import page from "./page.html"; export { Room, Door, Tries };
// The app's offline helper (docs/sw.js) answers every address with the app. Here it lets /phones through, and takes over at once, so a device that has the app open at /phones reloads into the page by itself. It asks more than once, because Chrome forgot a request made while it was still installing
const LET = 'let going; self.addEventListener("install", () => { going = setInterval(() => self.skipWaiting(), 500); }); self.addEventListener("activate", () => clearInterval(going)); self.addEventListener("fetch", (e) => { if (new URL(e.request.url).pathname === "/phones") e.stopImmediatePropagation(); });\n';
export default { async fetch(req, env) {
  const u = new URL(req.url); if (u.pathname === "/sw.js") { const r = await env.ASSETS.fetch(new Request(u)); return r.ok ? new Response(LET + (await r.text()), { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" } }) : r; }
  if (u.pathname !== "/phones") return relay.fetch(req, env);
  return new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer", "Content-Security-Policy": `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self'; connect-src 'self' ${u.protocol === "https:" ? "wss" : "ws"}://${u.host}; base-uri 'none'; form-action 'none'` } });
} };
