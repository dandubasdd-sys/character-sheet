/* sw.js: keeps one complete copy of the app on the device. A new version is downloaded beside the old one, checked file by file, and used only when the player says so or next opens the app. */
"use strict";
const BUILD = "%BUILD%", FILES = %FILES%, PRE = "character-sheet-", NAME = PRE + BUILD;
self.addEventListener("install", (e) => e.waitUntil((async () => {
  const c = await caches.open(NAME), old = (await caches.keys()).filter((k) => k.startsWith(PRE) && k !== NAME);
  const list = await Promise.all(old.map(async (k) => { const o = await caches.open(k), l = await o.match("files"); return [o, l ? await l.json() : {}]; }));
  try { await Promise.all(Object.keys(FILES).map(async (f) => {
    for (const [o, l] of list) if (l[f] === FILES[f]) { const r = await o.match(f); if (r) return c.put(f, r); } // unchanged since the version already here
    const r = await fetch(new Request(f, { cache: "reload", integrity: "sha256-" + FILES[f] })); if (!r.ok) throw new Error(f + " " + r.status); await c.put(f, r);
  })); await c.put("files", new Response(JSON.stringify(FILES))); } catch (x) { await caches.delete(NAME); throw x; }
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith(PRE) && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener("message", (e) => { if (e.data === "go") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const q = e.request, base = self.registration.scope; if (q.method !== "GET" || !q.url.startsWith(base)) return; let f = decodeURIComponent(q.url.slice(base.length).split(/[?#]/)[0]); if (f === "" || (q.mode === "navigate" && !(f in FILES))) f = "index.html"; if (!(f in FILES)) return; // version.json and sw.js always come from the site
  e.respondWith((async () => { const c = await caches.open(NAME), r = await c.match(f); return r || fetch(q); })());
});
