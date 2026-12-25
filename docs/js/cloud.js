/* cloud.js: keeps characters in the artifact's own private storage, so every device you are signed in on shows the same ones.
   This browser's copy is always written first. Without that storage (the offline file, or signed out) nothing here runs.

   characters/<id>                    what to show in the list, and which saved version is current (rev)
   states/<id>.<rev>.<n>              one saved version, zipped, in pieces
   characters/<id>/sessions/<sid>     one session of notes
   characters/<id>/keys/<kid>         one key note
   The PDF, portraits and imported source books are stored as uploaded files.                                             */
"use strict";
const Zip = {
  async b64(bytes) { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); },
  un(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; },
  async through(bytes, k) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(k)).arrayBuffer()); },
  async pack(s) { return this.b64(await this.through(new TextEncoder().encode(s), new CompressionStream("gzip"))); },
  async unpack(s) { return new TextDecoder().decode(await this.through(this.un(s), new DecompressionStream("gzip"))); },
  async sha(bytes) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join(""); }
};
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const when = (t) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" }) + ", " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };

const Cloud = {
  db: null, as: null, on: false, seen: false, metas: {}, busy: null, again: new Set(), err: "", t: 0, tries: 0, ask: false, late: false, hold: 0, // hold: a character is being opened, so nothing is sent until it is there
  dev: "", dn: "",
  whoami() {
    this.dev = pref.get("dev", "") || rid(); pref.set("dev", this.dev); const u = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
    this.dn = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) || (/Macintosh/.test(u) && touch) ? "iPad" : /Android/.test(u) ? "Android device" : /CrOS/.test(u) ? "Chromebook" : /Macintosh/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows computer" : /Linux/.test(u) ? "Linux computer" : "another device";
  },
  // resolves true once the stored list has arrived, or false after ms
  async ready(ms) { if (!this.first) return false; return Promise.race([this.first, new Promise((r) => setTimeout(() => r(false), ms))]); },
  start() {
    if (!window.claude || !window.claude.use || typeof CompressionStream === "undefined" || !crypto.subtle) return; this.whoami();
    this.first = new Promise((ok) => { this.got = ok; });
    window.claude.use("db").then(async (db) => {
      if (!db) return this.got(false);
      this.as = await Promise.race([window.claude.use("assets"), new Promise((r) => setTimeout(() => r(null), 10000))]).catch(() => null);
      this.db = db; db.collection("characters").onSnapshot((s) => this.list(s), (e) => this.lost(e));
    }).catch((e) => { console.warn("storage", e); this.got(false); });
    addEventListener("online", () => this.kick()); document.addEventListener("visibilitychange", () => { if (!document.hidden) { this.kick(); if (this.late) this.loadNew(); } });
  },
  lost(e) { console.warn("storage stopped", e && e.code); this.on = false; this.got(false); Save.show(Save.state); },
  list(s) {
    if (s.metadata.fromCache) { if (!this.seen) { s.docs.forEach((d) => { this.metas[d.id] = d.data(); }); } return; }
    const m = {}; s.docs.forEach((d) => { m[d.id] = d.data(); }); this.metas = m; const first = !this.seen; this.seen = true; this.on = true; this.got(true);
    if (first) { document.body.classList.add("cloud"); this.kick(); if (S.ready) this.watchNotes(); }
    if (!$("#start").hidden) roster(); this.check(); Save.show(Save.state);
  },
  meta(id) { const m = this.metas[id]; return m && !m.del ? m : null; },
  dirty(rec) { return !rec.c || rec.c.n !== rec.c.p || !rec.c.rev; },
  // ----- sending -----
  soon(id, ms) { if (!this.on) return; this.again.add(id); clearTimeout(this.t); this.t = setTimeout(() => this.run(), ms === undefined ? 2000 : ms); },
  async kick() { if (!this.on) return; this.tries = 0; for (const r of await Store.all().catch(() => [])) if (r.id !== S.id && this.dirty(r) && !this.gone(r)) this.again.add(r.id); if (S.ready && this.dirty(S.rec)) this.again.add(S.id); Notes.push(); if (this.again.size) this.soon([...this.again][0], 300); },
  gone(r) { const m = this.metas[r.id]; return !!(m && m.del); },
  async run() {
    if (this.busy || this.hold) return; const id = [...this.again][0]; if (!id) return; this.again.delete(id);
    this.busy = this.push(id).then(() => { this.err = ""; this.tries = 0; }, (e) => {
      console.warn("sync", e); if (e && (e.code === "invalid_argument" || e.code === "not_granted" || e.code === "revoked")) { this.on = false; this.err = ""; document.body.classList.remove("cloud"); return; }
      this.err = e && e.code === "quota_exceeded" ? "full" : "wait"; this.again.add(id); const s = [4, 10, 30, 60][Math.min(3, this.tries++)]; clearTimeout(this.t); this.t = setTimeout(() => this.run(), s * 1000);
    }); await this.busy; this.busy = null; Save.show(Save.state); if (this.again.size && !this.err) this.soon([...this.again][0], 1500);
  },
  async upload(bytes, type) { const r = await this.as.upload(new Blob([bytes], { type }), { type }); return r.id; },
  async push(id) {
    const rec = id === S.id && S.rec ? S.rec : await Store.get("chars", id); if (!rec || !rec.delta) return; const c = rec.c || (rec.c = { rev: "", n: 1, p: 0 }), n = c.n; if (!this.dirty(rec)) return;
    const ref = this.db.doc("characters/" + id); let s = await ref.get(); if (s.metadata.fromCache) throw { code: "unavailable", message: "no fresh copy" }; let cur = s.exists ? s.data() : null; if (cur && cur.del) cur = null;
    if (cur && cur.rev !== c.rev) { if (id !== S.id || !S.ready) return; if (await this.clash(rec, cur) !== "mine") return; }
    if (!c.base || !c.base.asset) {
      if (!c.base) { const b = new Uint8Array(await Store.get("bases", id)); c.base = { sha: await Zip.sha(b), size: b.length, asset: "" }; }
      const same = Object.values(this.metas).find((m) => m.base && m.base.sha === c.base.sha && m.base.asset); if (same) c.base.asset = same.base.asset;
      else if (this.as && !this.noUp) try { c.base.asset = await this.upload(new Uint8Array(await Store.get("bases", id)), "application/pdf"); } catch (e) { if (e && (e.code === "store_unavailable" || e.code === "rate_limited" || e.code === "upstream_error")) throw { code: "unavailable", message: e.message }; console.warn("upload", e); this.noUp = (e && e.message) || "refused"; }
    }
    c.img = c.img || {}; for (const k in rec.images || {}) if (!c.img[k] && this.as) c.img[k] = await this.upload(rec.images[k].bytes, rec.images[k].type);
    c.big = c.big || {}; for (const k in rec.big || {}) if (!c.big[k] && this.as) { const v = await Store.get("bases", id + "/" + k); if (typeof v === "string") c.big[k] = await this.upload(new TextEncoder().encode(v), "text/plain"); }
    const rev = rid(), z = await Zip.pack(JSON.stringify({ delta: rec.delta, x: rec.x })), P = Math.ceil(z.length / 180000); for (let i = 0; i < P; i++) await this.db.doc("states/" + id + "." + rev + "." + i).set({ d: z.slice(i * 180000, (i + 1) * 180000) });
    // keep the last versions. Ones made on the same device within ten minutes replace each other
    const now = Date.now(), old = (cur && cur.revs) || [], keep = [], drop = []; old.forEach((r, i) => { if ((i === 0 && r.d === this.dev && now - (r.t0 || r.t) < 600000) || keep.length >= 11) drop.push(r); else keep.push(r); });
    const mine = { r: rev, t: rec.t, t0: old[0] && drop.includes(old[0]) ? old[0].t0 || old[0].t : now, l: String(Save.label || "Edit").slice(0, 80), d: this.dev, dn: this.dn, p: P }, images = {}; for (const k in rec.images || {}) if (c.img[k]) images[k] = { a: c.img[k], type: rec.images[k].type };
    const big = {}; for (const k in rec.big || {}) if (c.big[k]) big[k] = { a: c.big[k], n: rec.big[k] };
    await ref.set({ name: rec.name, sub: rec.sub, t: rec.t, created: rec.created, rev, revs: [mine, ...keep], base: c.base, images, big });
    c.rev = rev; c.p = n; await Store.put("chars", id, rec).catch(() => {}); for (const r of drop) for (let i = 0; i < r.p; i++) await this.db.doc("states/" + id + "." + r.r + "." + i).delete().catch(() => {});
    // the copy put here for you in advance is replaced by your own
    for (const k in this.metas) if (k !== id && this.metas[k].seed && this.metas[k].base.sha === c.base.sha) await this.db.doc("characters/" + k).delete().catch(() => {});
    if (id === S.id) Notes.push(); if (c.n !== n) this.again.add(id);
  },
  // ----- receiving -----
  async state(id, r) { let z = ""; for (let i = 0; i < r.p; i++) { const s = await this.db.doc("states/" + id + "." + r.r + "." + i).get(); if (!s.exists) throw new Error("That saved version is no longer there."); z += s.data().d; } return JSON.parse(await Zip.unpack(z)); },
  async file(a, size, what) {
    const r = await fetch("/_blob/" + a); if (!r.ok) throw new Error("Could not download " + what + " (" + r.status + ")."); if (!r.body || !size) return new Uint8Array(await r.arrayBuffer());
    const rd = r.body.getReader(), l = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; l.push(value); n += value.length; UI.loading(Math.min(0.99, n / size) * 0.5, "Getting " + what + ", " + (n / 1e6).toFixed(1) + " of " + (size / 1e6).toFixed(1) + " MB"); }
    const o = new Uint8Array(n); let p = 0; l.forEach((x) => { o.set(x, p); p += x.length; }); return o;
  },
  async pull(id) {
    for (let go = 0; ; go++) {
      const s = await this.db.doc("characters/" + id).get(); if (!s.exists || s.data().del) throw new Error("This character was deleted on another device."); const m = s.data(), old = await Store.get("chars", id);
      let st; try { st = m.revs && m.revs.length ? await this.state(id, m.revs[0]) : { delta: "", x: null }; } catch (e) { if (go < 2) continue; throw e; }
      let base = await Store.get("bases", id).catch(() => null);
      if (!base) { if (!m.base.asset) throw new Error("The PDF for this character could not be stored in your account. Open the same PDF on this device once, and your saved changes will be added to it."); base = await this.file(m.base.asset, m.base.size, "your sheet"); if (await Zip.sha(base) !== m.base.sha) throw new Error("The stored PDF did not arrive complete. Try again."); await Store.put("bases", id, base).catch(() => {}); if (Store.db === false) Store.mem.bases[id] = base; }
      const images = {}, big = {}, ci = {}, cb = {}; for (const k in m.images || {}) { const o = old && old.images && old.images[k]; images[k] = o || { type: m.images[k].type, bytes: await this.file(m.images[k].a, 0, "a picture") }; ci[k] = m.images[k].a; }
      for (const k in m.big || {}) { if (!(await Store.get("bases", id + "/" + k))) await Store.put("bases", id + "/" + k, new TextDecoder().decode(await this.file(m.big[k].a, 0, "your source books"))); big[k] = m.big[k].n; cb[k] = m.big[k].a; }
      const rec = { id, created: m.created, delta: st.delta, x: st.x || newExtras(), images, big, file: "", name: m.name, sub: m.sub, t: m.t, notes: (old && old.notes) || null, c: { rev: m.rev, n: 0, p: 0, base: m.base, img: ci, big: cb } };
      await Store.put("chars", id, rec); return rec;
    }
  },
  // before opening: get the newest version of this character
  async before(id) {
    if (!this.on) return; const m = this.meta(id), rec = await Store.get("chars", id); if (!m) return; if (rec && rec.c && rec.c.rev === m.rev) return;
    if (rec && this.dirty(rec)) { UI.loading(null); const r = await this.clash(rec, m); if (r === "mine") return; }
    try { UI.loading(0.02, "Getting the latest version"); await this.pull(id); } catch (e) { if (!rec) throw e; console.warn("pull", e); toast("Could not get the latest version. This is the copy saved on this device."); }
  },
  // both devices changed it since they last matched
  async clash(rec, m) {
    if (this.ask) return "wait"; this.ask = true; const o = (m.revs && m.revs[0]) || { dn: "another device", t: m.t }, here = "Keep this device's version", there = "Use the one from " + (o.d === this.dev ? "your other window" : o.dn), newer = rec.t >= o.t;
    const r = await Dlg.ask("Changed in two places", plain(rec.name || "This character") + " was changed here (" + when(rec.t) + ") and on " + (o.d === this.dev ? "another window of this device" : "your " + o.dn) + " (" + when(o.t) + "). Which version should count from now on?\n\nThe other one stays in History.", newer ? [here, there] : [there, here], { cls: "narrow stackb", must: 1 }); this.ask = false;
    const mine = (r.b === 0) === newer; if (mine) { rec.c = rec.c || { n: 1, p: 0 }; rec.c.rev = m.rev; if (rec.c.n === rec.c.p) rec.c.n++; await Store.put("chars", rec.id, rec).catch(() => {}); this.soon(rec.id, 200); return "mine"; }
    if (rec.c) rec.c.n = rec.c.p; else rec.c = { n: 0, p: 0, rev: "" }; await Store.put("chars", rec.id, rec).catch(() => {}); if (S.ready && rec.id === S.id) setTimeout(() => this.loadNew(true)); return "theirs";
  },
  // the open character changed on another device
  check() {
    const b = $("#news"); if (!S.ready || !this.on || !S.rec || !S.rec.c || !S.rec.c.rev) { b.hidden = true; return; } const m = this.metas[S.id]; if (!m || this.busy) { if (this.busy) this.busy.then(() => setTimeout(() => this.check(), 50)); else b.hidden = true; return; }
    if (m.del) { if (this.delTold !== S.id) { this.delTold = S.id; toast("This character was deleted on another device. The copy here is still open; change anything to keep it."); } return; }
    if (m.rev === S.rec.c.rev) { b.hidden = true; this.late = false; return; } if (this.dirty(S.rec)) return this.soon(S.id, 200);
    const o = (m.revs && m.revs[0]) || {}; if (document.hidden) { this.late = true; return; } b.hidden = false; $("span", b).textContent = "Changed on " + (o.d === this.dev ? "another window" : "your " + (o.dn || "other device")) + ", " + when(m.t) + ".";
  },
  async loadNew(force) { this.late = false; if (!S.id || (!force && (this.dirty(S.rec) || $("dialog[open]")))) return this.check(); $("#news").hidden = true; const v = S.view, y = scrollY; await openId(S.id); if (S.ready) { UI.go(v); scrollTo(0, y); } },
  async remove(id) {
    const m = this.metas[id]; if (!this.on || !m) return; const others = Object.keys(this.metas).filter((k) => k !== id).map((k) => this.metas[k]);
    await this.db.doc("characters/" + id).set({ del: true, t: Date.now(), name: m.name || "" });
    (async () => { for (const r of m.revs || []) for (let i = 0; i < r.p; i++) await this.db.doc("states/" + id + "." + r.r + "." + i).delete(); for (const k of ["sessions", "keys"]) for (const d of (await this.db.collection("characters/" + id + "/" + k).get()).docs) await this.db.doc("characters/" + id + "/" + k + "/" + d.id).delete();
      if (this.as) for (const a of [m.base && m.base.asset, ...Object.values(m.images || {}).map((x) => x.a), ...Object.values(m.big || {}).map((x) => x.a)]) if (a && !JSON.stringify(others).includes(a)) await this.as.delete(a); })().catch((e) => console.warn("tidy", e));
  },
  // ----- notes: each session and key note is its own document, so two devices can add notes at the same time -----
  watchNotes() { (this.off || []).forEach((f) => f()); this.off = []; if (!this.on || !S.id) return; const id = S.id; for (const k of ["s", "k"]) this.off.push(this.db.collection("characters/" + id + "/" + { s: "sessions", k: "keys" }[k]).onSnapshot((s) => { if (id === S.id && !s.metadata.fromCache) Notes.merge(k, s.docs); }, (e) => console.warn("notes", e))); },
  noteRef(id, k, i) { return this.db.doc("characters/" + id + "/" + { s: "sessions", k: "keys" }[k] + "/" + i); },
  status() {
    if (!this.on) return null; if (this.err === "full") return ["Your storage for this app is full. Changes are saved on this device only.", "bad"]; if (this.err || Notes.err) return ["Saved on this device. Will sync when you are back online.", "bad wait"];
    if (this.busy || this.again.size || Notes.waiting() || (S.rec && this.dirty(S.rec))) return ["Saving…", ""]; return ["Saved to your account", ""];
  }
};
