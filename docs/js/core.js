/* core.js: shared state, saving in this browser, and the link to the rules engine. */
"use strict";
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// The sheet writes headings in Unicode "mathematical bold" letters. Turn those back into real bold text.
function plain(s) { return Array.from(String(s == null ? "" : s)).map((ch) => { let c = ch.codePointAt(0); if (c >= 0x1D400 && c <= 0x1D6A3) { c = (c - 0x1D400) % 52; return String.fromCharCode(c < 26 ? 65 + c : 71 + c); } if (c >= 0x1D7CE && c <= 0x1D7FF) return String((c - 0x1D7CE) % 10); return ch; }).join(""); }
function rich(s) { let out = "", b = ""; const flush = () => { if (b) { out += "<b>" + esc(plain(b)) + "</b>"; b = ""; } }; for (const ch of Array.from(String(s == null ? "" : s).replace(/\r\n?/g, "\n"))) { const c = ch.codePointAt(0), m = c >= 0x1D400 && c <= 0x1D7FF; if (m) b += ch; else if (b && ch === " ") b += ch; else { if (b) { const sp = /\s+$/.exec(b); b = b.replace(/\s+$/, ""); flush(); if (sp) out += sp[0]; } out += esc(ch); } } flush(); return out; }
const S = { f: {}, pages: [], tools: [], id: null, rec: null, parts: null, ready: false, view: "play", x: null, edit: false };
const fld = (n) => S.f[n], val = (n) => (S.f[n] ? S.f[n].v : ""), txt = (n) => (S.f[n] ? S.f[n].x === undefined ? S.f[n].v : S.f[n].x : ""), on = (n) => { const v = val(n); return v !== "" && v !== "Off"; }, num = (n) => { const v = parseFloat(String(val(n)).replace(",", ".")); return isNaN(v) ? 0 : v; };
const has = (n) => !!S.f[n], shown = (n) => { const f = S.f[n]; return !!f && f.w.some((w) => w.p >= 0 && !(w.F & 2)); };

// ---------- files of this app ----------
async function asset(name) { const el = document.querySelector('script[data-file="' + name + '"]'); if (el) return el.textContent; const r = await fetch(name); if (!r.ok) throw new Error("Could not load " + name); return r.text(); }

// ---------- storage in this browser ----------
const Store = {
  db: null, mem: { chars: {}, bases: {}, snaps: {} },
  async open() { if (this.db !== null) return this.db; try { this.db = await new Promise((ok, no) => { const r = indexedDB.open("sheet-tracker", 1); r.onupgradeneeded = () => { r.result.createObjectStore("chars"); r.result.createObjectStore("bases"); r.result.createObjectStore("snaps"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); setTimeout(() => no(new Error("timeout")), 4000); }); } catch (e) { this.db = false; } return this.db; },
  async tx(store, mode, fn) { const db = await this.open(); if (!db) return fn(null); return new Promise((ok, no) => { const t = db.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); },
  put(st, k, v) { return this.tx(st, "readwrite", (o) => { if (!o) { this.mem[st][k] = v; return; } return o.put(v, k); }); },
  get(st, k) { return this.tx(st, "readonly", (o) => o ? o.get(k) : { result: this.mem[st][k] }).then((r) => this.db === false ? r && r.result : r); },
  del(st, k) { return this.tx(st, "readwrite", (o) => { if (!o) { delete this.mem[st][k]; return; } return o.delete(k); }); },
  async all() { const db = await this.open(); if (!db) return Object.values(this.mem.chars); return this.tx("chars", "readonly", (o) => o.getAll()); }
};
const pref = { get(k, d) { try { const v = localStorage.getItem("st-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("st-" + k, JSON.stringify(v)); } catch (e) {} } };

// ---------- engine ----------
const Eng = {
  w: null, wait: new Map(), n: 0, busy: 0, timer: 0,
  async start() {
    if (this.w) this.w.terminate(); this.wait.forEach((p) => p.no(new Error("The engine was restarted."))); this.wait.clear(); this.busy = 0;
    const code = await asset("vendor/engine.js"); let w = null;
    // Some previews do not allow background workers. The engine then runs in the page itself: same results, but the page pauses while it works.
    if (!this.noWorker) w = await new Promise((ok) => {
      let k; const no = () => { clearTimeout(t); if (k) k.terminate(); ok(null); }, t = setTimeout(no, 20000);
      try { k = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" }))); k.onerror = (e) => { e.preventDefault && e.preventDefault(); no(); }; k.onmessage = (e) => { if (e.data.t === "hello") { clearTimeout(t); ok(k); } }; } catch (e) { no(); }
    });
    this.noWorker = !w; this.w = w || this.inPage(code);
    this.w.onmessage = (e) => this.msg(e.data); this.w.onerror = (e) => { const x = new Error("The rules engine stopped: " + (e.message || "unknown error")); this.wait.forEach((p) => p.no(x)); this.wait.clear(); };
  },
  inPage(code) {
    if (!window.__engine) { const s = document.createElement("script"); s.textContent = "window.__engine=function(self){" + code + "\n}"; document.head.append(s); s.remove(); }
    if (!window.__engine) throw new Error("This preview does not let the app run the sheet's rules.");
    let live = true; const h = { onmessage: null, onerror: null, postMessage: (m) => { m = structuredClone(m); setTimeout(() => live && inner.onmessage && inner.onmessage({ data: m })); }, terminate: () => { live = false; } };
    const inner = { location: window.location, onmessage: null, postMessage: (m) => { m = structuredClone(m); setTimeout(() => live && h.onmessage && h.onmessage({ data: m })); } };
    window.__engine(inner); return h;
  },
  send(m) { return new Promise((ok, no) => { m.id = ++this.n; this.wait.set(m.id, { ok, no, m: m.m || m.t, t: Date.now() }); this.busy++; this.mark(); this.w.postMessage(m); }); },
  mark() { clearTimeout(this.timer); if (this.busy) this.timer = setTimeout(() => document.body.classList.add("busy"), 350); else document.body.classList.remove("busy"); },
  async msg(m) {
    if (m.t === "progress") { this.onprogress && this.onprogress(m.p, m.s); return; }
    if (m.t === "ask") { document.body.classList.remove("busy"); clearTimeout(this.timer); let r = null; try { r = await Dlg.handle(m.o); } catch (e) { console.error(e); } this.w.postMessage({ t: "ans", r }); this.mark(); return; }
    const p = this.wait.get(m.id); this.wait.delete(m.id); this.busy--; this.mark(); if (!p) return; if (p.m !== "boot" && Date.now() - p.t > 3000) Log.add("slow", "engine took " + ((Date.now() - p.t) / 1000).toFixed(1) + " s for " + p.m); if (m.err) p.no(new Error(m.err)); else p.ok(m.r);
  },
  raw(m, ...a) { return this.send({ t: "call", m, a }); },
  // run something that can change the sheet, show the result, save it
  async run(label, m, ...a) {
    Log.add("sheet", label + (m === "commit" && /^[+-]?\d{1,4}$/.test(a[1]) ? ": " + a[1] : "")); let r; try { r = JSON.parse(await this.raw(m, ...a)); } catch (e) { oops(e); return null; }
    apply(r, label); return r;
  },
  async query(code) { return JSON.parse(await this.raw("query", code)); }
};
function apply(r, label) {
  const set = new Set(); let look = false;
  r.gone.forEach((n) => { delete S.f[n]; set.add(n); });
  const fresh = [];
  r.f.forEach((c) => { const f = S.f[c.n]; set.add(c.n); if (!f) { fresh.push(c.n); return; }
    if (c.v !== undefined) { if (c.v !== f.v && f.rt) f.rt = 0; f.v = c.v; f.x = c.x; if (c.rv !== undefined) f.rv = c.rv; }
    if (c.w) { look = true; if (c.w.length !== f.w.length) { fresh.push(c.n); return; } c.w.forEach((w, i) => Object.assign(f.w[i], w)); f.ff = c.ff; f.lk = c.lk; f.q = c.q; }
    if (c.ic) c.ic.forEach((w, i) => { if (f.w[i]) { f.w[i].ic = w.ic; f.w[i].ap = w.ap; f.w[i].img = w.img; } });
    if (c.tu !== undefined) { f.tu = c.tu; f.tm = c.tm; if (c.op) f.op = c.op; } });
  if (r.pages) { S.pages = r.pages; Eng.raw("all").then((j) => { const x = JSON.parse(j); S.f = {}; x.fields.forEach((f) => { S.f[f.n] = f; }); S.pages = x.pages; Facts.soon(); if (r.tools) S.tools = r.tools; UI.changed(set, { pages: true, look: true, focus: r.focus }); Save.soon(label); }); return; }
  if (r.tools) S.tools = r.tools;
  const bad = r.log.filter((l) => l !== "rejected" && /error/i.test(l)); if (bad.length) { console.warn(bad.join("\n")); S.errors = (S.errors || []).concat(bad).slice(-40); toast("The sheet reported a problem while doing that. Details are under Build, Sheet messages.", "Report it", () => Rep.ask("bug", "The sheet reported a problem: " + bad[0])); }
  if (set.size) Facts.soon(); const done = () => { UI.changed(set, { pages: !!r.pages, look, focus: r.focus }); if (set.size || r.pages) Save.soon(label); };
  if (fresh.length) Eng.raw("some", fresh).then((j) => { JSON.parse(j).forEach((f) => { S.f[f.n] = f; }); done(); }); else done();
}
// value setters used everywhere
const setF = (n, v, x) => Eng.run(n, "commit", n, v, x);
const setMany = (label, l) => Eng.run(label, "setMany", l);
const click = (n, m) => Eng.run(n, S.f[n] && S.f[n].ty === "button" ? "click" : "toggle", n, m || {});
const exec = (label, c) => { SP.stale = true; Notes.names = null; return Eng.run(label, "exec", c); };

// ---------- autosave and history ----------
const Save = {
  t: 0, label: "", state: "saved",
  soon(label) { if (!S.id) return; this.label = label || this.label; this.show("saving"); clearTimeout(this.t); this.t = setTimeout(() => this.now(), 700); },
  show(s) { this.state = s; const e = $("#savestate"), cl = Cloud.status(), bad = s === "failed" || (Store.db === false && !cl); $("#bmore").classList.toggle("bad", bad || !!(cl && cl[1])); if (s === "saved") Pre.soon(); if (bad && this.told !== s) { this.told = s; toast(s === "failed" ? "Your last change was not saved here. Export the PDF to keep it." : "This browser does not keep files here. Export the PDF before you close the page."); } if (e) e.className = bad ? "bad" : cl ? cl[1] : ""; if (e) e.textContent = cl && !bad ? (s === "saving" ? "Saving…" : cl[0]) : s === "saving" ? "Saving…" : s === "failed" ? "Not saved. Export the PDF to keep your changes." : Store.db === false ? "Not kept after closing. Export the PDF." : "Saved in this browser"; },
  // one save at a time, in order, so an older one can never land on top of a newer one. Gives back true if everything up to this moment is saved
  now() { clearTimeout(this.t); return (this.line = (this.line || Promise.resolve()).then(() => this.write())); },
  async write() {
    if (!S.id || !S.ready) return; const id = S.id;
    try {
      const delta = await Eng.raw("delta"); if (id !== S.id) return; const x1 = JSON.parse(JSON.stringify(S.x)); await keepBig(id, delta); if (id !== S.id) return; // the sheet and what the app adds to it are taken at the same moment
      const sig = delta + JSON.stringify(x1), c = S.rec.c; if (S.sig === null) S.sig = c && c.rev && !S.back ? sig : ""; const same = sig === S.sig; S.sig = sig; S.back = false;
      if (same) { this.show("saved"); Cloud.check(); return true; } // nothing changed since it was last saved
      S.rec.delta = delta; S.rec.x = x1; S.rec.name = txt("PC Name") || "Unnamed character"; S.rec.sub = [txt("Race"), txt("Class and Levels")].filter(Boolean).join(", "); if (this.label !== "Opened") S.rec.t = Date.now(); if (c) c.n++; else S.rec.c = { rev: "", n: 1, p: 0 };
      await Store.put("chars", id, S.rec); Cloud.soon(id);
      const h = (await Store.get("snaps", id)) || [], last = h[h.length - 1], lab = this.label || "Edit";
      if (last && last.label === lab && Date.now() - last.t < 90000) { last.delta = delta; last.t = Date.now(); last.x = x1; } else h.push({ t: Date.now(), label: lab, delta, x: x1 });
      for (let i; h.length > 30 && (i = h.findIndex((s, i) => i && !s.keep)) > 0; ) h.splice(i, 1); // the oldest go first. keep: a point from the start of a session, which stays
      await Store.put("snaps", id, h); this.show("saved"); return true;
    } catch (e) { if (e && e.again) return false; console.error(e); if (id === S.id) S.sig = ""; this.show("failed"); return false; } // what was not saved is not to be taken for saved the next time
  }
};
// Very long values (imported source books) are kept once, not in every saved point.
const bigs = (delta) => { const m = /"big":(\{[^{}]*\})/.exec(delta || ""); return m ? JSON.parse(m[1]) : {}; };
async function keepBig(id, delta) { const b = bigs(delta), k = S.rec.big || (S.rec.big = {}); for (const n in b) if (!k[b[n]]) { await Store.put("bases", id + "/" + b[n], await Eng.raw("value", n)); k[b[n]] = n; } }
async function fullDelta(id, delta) { const b = bigs(delta); if (!Object.keys(b).length) return delta; const o = JSON.parse(delta); for (const n in b) { const v = await Store.get("bases", id + "/" + b[n]); if (typeof v === "string") o.f[n].v = v; else delete o.f[n]; } return JSON.stringify(o); }
function newExtras() { return { cond: [], exh: 0, conc: "", slots: {}, rules: {}, fx: [], mine: [], dmg: {}, spent: {}, vals: {}, bags: [] }; }

// ---------- opening and exporting ----------
const READ_V = 1; // raise this when PdfIO.read or PdfIO.parts change what they return
async function openBytes(bytes, rec) {
  const prog = (p, s) => UI.loading(p, s), T0 = Date.now();
  prog(0.01, "Opening the PDF"); await new Promise((r) => setTimeout(r, 30));
  // what was read from the PDF is kept, so that opening the same character again skips that work
  const kept = rec && Store.db ? await Store.get("bases", rec.id + "/read").catch(() => null) : null, fast = kept && kept.v === READ_V && kept.size === bytes.length; S.ready = false; let dump, scripts, R = null;
  if (fast) { dump = kept.dump; scripts = kept.scripts; S.parts = kept.parts; } else { R = await PdfIO.read(bytes, (s) => prog(0.02, s)); await new Promise((r) => setTimeout(r, 10)); S.parts = await PdfIO.parts(R); dump = JSON.stringify(R.dump); scripts = R.scripts; }
  prog(0.05, "Starting the rules engine");
  const isNew = !rec; if (isNew) { rec = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: Date.now(), delta: "", images: {}, file: "" }; let x = null; try { x = JSON.parse(R.dump.info.TrackerState || "null"); } catch (e) {} if (x) delete x.live; if (x && x.notes) { rec.notes = Notes.unpack(x.notes); delete x.notes; } rec.x = x || newExtras(); }
  await Eng.start(); Eng.onprogress = (p, s) => prog(0.05 + p * 0.95, s);
  const r = await Eng.send({ t: "boot", acro: await asset("js/acro.js"), dump, scripts, delta: rec.delta ? await fullDelta(rec.id, rec.delta) : "" });
  Eng.onprogress = null; const all = JSON.parse(r.all); S.f = {}; all.fields.forEach((f) => { S.f[f.n] = f; }); S.pages = all.pages; S.tools = all.tools; S.errors = r.bad.concat(all.log || []);
  S.id = rec.id; S.rec = rec; S.sig = null; S.x = Object.assign(newExtras(), rec.x); S.ready = true; pref.set("last", rec.id); Sheet.reset();
  if (!fast && Store.db) Store.put("bases", rec.id + "/read", { v: READ_V, size: bytes.length, dump, scripts, parts: S.parts }).catch(() => {});
  if (isNew) { await Store.put("bases", rec.id, bytes).catch(() => {}); S.icons = null; }
  if (!S.icons) S.icons = await Eng.query("typeof ButtonIcons === 'undefined' ? {} : ButtonIcons").catch(() => ({}));
  Log.add("app", (isNew ? "opened a PDF" : "opened a character") + " in " + ((Date.now() - T0) / 1000).toFixed(1) + " s, " + (bytes.length / 1e6).toFixed(1) + " MB"); await Facts.install(); Notes.back(); UI.opened(); Save.label = isNew ? "Opened the PDF" : "Opened"; await Save.now(); Cloud.watchNotes(); Cloud.check();
}
async function openSaved(id, delta, x) {
  const rec = await Store.get("chars", id), base = await Store.get("bases", id); if (!rec || !base) throw new Error("The saved copy of this character is missing. Import the PDF again.");
  if (delta !== undefined) { rec.delta = delta; if (x) rec.x = x; S.back = true; } await openBytes(new Uint8Array(base), rec);
}
// the character as a PDF; a copy for a problem report leaves the session notes out
async function makePdf(bare, step) {
  await Save.now(); const delta = JSON.parse(await fullDelta(S.id, S.rec.delta)), base = await Store.get("bases", S.id), notes = bare ? null : Notes.pack(); await new Promise((r) => setTimeout(r, 30));
  const out = await PdfIO.write(new Uint8Array(base), delta, S.rec.images || {}, step || (() => {}), { TrackerState: JSON.stringify(Object.assign({}, S.x, { live: undefined }, notes ? { notes } : {})) });
  return { name: (txt("PC Name") || "Character").replace(/[^\p{L}\p{N} _.-]+/gu, "").trim().slice(0, 60) + " - Level " + (val("Character Level") || "0") + ".pdf", blob: new Blob([out], { type: "application/pdf" }) };
}
async function exportPdf() {
  if (!S.ready) return; UI.loading(0.1, "Collecting your changes");
  try {
    let n = 0; const o = await makePdf(false, (s) => UI.loading(Math.min(0.9, 0.2 + 0.12 * n++), s)); UI.loading(null); await Dlg.saveFile(o.name, o.blob);
  } catch (e) { console.error(e); UI.loading(null); if ((await Dlg.ask("Export failed", "The PDF could not be written. Your character is still saved here.\n\n" + e.message, ["OK", "Report it", "Close"].slice(0, 2))).b === 1) Rep.ask("bug", "Export failed: " + e.message); }
}
async function download(name, blob) {
  const api = window.claude && window.claude.use ? await Promise.race([window.claude.use("downloads"), new Promise((r) => setTimeout(() => r(null), 8000))]).catch(() => null) : undefined;
  if (api) { await api.save({ filename: name, data: blob }); return true; }
  if (api === null) throw { code: "unavailable", message: "Saving files is not available in this view." };
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
const oops = (e) => { console.error(e); toast("That did not work: " + e.message, "Report it", () => Rep.ask("bug", "That did not work: " + e.message)); };
let toastT = 0;
// act: one label with fn, or a list of [label, function]
function toast(msg, act, fn) { Log.add("message", msg); const t = $("#toast"), l = Array.isArray(act) ? act : act ? [[act, fn]] : []; t.innerHTML = "<span>" + esc(msg) + "</span>" + l.map((a, i) => '<button type="button" data-i="' + i + '">' + esc(a[0]) + "</button>").join(""); t.hidden = false; $$("button", t).forEach((b) => { b.onclick = () => { t.hidden = true; l[b.dataset.i][1](); }; }); clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, l.length ? 9000 : 4500); }
