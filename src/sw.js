/* sw.js: keeps one complete copy of the app on the device. A new version is downloaded beside the old one, checked file by file, and used only when the player says so or next opens the app. */
"use strict";
// DM: the files only the DM's side needs. They are fetched when it is first opened, and from then on kept and updated like the rest
const BUILD = "%BUILD%", FILES = %FILES%, DM = %DM%, PRE = "character-sheet-", NAME = PRE + BUILD;
async function others() { const ks = (await caches.keys()).filter((k) => k.startsWith(PRE) && k !== NAME); return Promise.all(ks.map(async (k) => { const o = await caches.open(k), get = async (n) => { const l = await o.match(n); return l ? l.json() : null; }, dm = await get("dm-files"); return [o, { ...(await get("files")), ...dm }, !!dm]; })); }
async function keep(c, files, old) { await Promise.all(Object.keys(files).map(async (f) => {
  for (const [o, l] of old) if (l[f] === files[f]) { const r = await o.match(f); if (r) return c.put(f, r); } // unchanged since the version already here
  const r = await fetch(new Request(f, { cache: "reload", integrity: "sha256-" + files[f] })); if (!r.ok) throw new Error(f + " " + r.status); await c.put(f, r);
})); }
let asked = null; const dmFiles = () => asked || (asked = (async () => { const c = await caches.open(NAME); if (await c.match("dm-files")) return; await keep(c, DM, await others()); await c.put("dm-files", new Response(JSON.stringify(DM))); })().catch((e) => { asked = null; throw e; }));
self.addEventListener("install", (e) => e.waitUntil((async () => {
  const c = await caches.open(NAME), old = await others(); try { await keep(c, FILES, old); await c.put("files", new Response(JSON.stringify(FILES))); if (old.some((x) => x[2])) await dmFiles(); } catch (x) { await caches.delete(NAME); throw x; }
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => { if ((await others()).some((x) => x[2])) await dmFiles().catch(() => {}); for (const k of await caches.keys()) if (k.startsWith(PRE) && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener("message", (e) => { if (e.data === "go") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const q = e.request, base = self.registration.scope; if (q.method !== "GET" || !q.url.startsWith(base)) return; let f = decodeURIComponent(q.url.slice(base.length).split(/[?#]/)[0]); if (f === "" || (q.mode === "navigate" && !(f in FILES) && !(f in DM))) f = "index.html"; if (!(f in FILES) && !(f in DM)) return; // version.json and sw.js always come from the site
  e.respondWith((async () => { const c = await caches.open(NAME); if (f in FILES) return (await c.match(f)) || fetch(q); try { await dmFiles(); } catch (x) { return q.mode === "navigate" ? c.match("index.html") : Response.error(); } return (await c.match(f)) || fetch(q); })()); // all of the DM's files or none. If one can't be fetched, or isn't this version's, the player's side opens and says so
});
