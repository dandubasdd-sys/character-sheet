/* pwa.js: only in the installable version. Installing, offline use, updates from the site, and backup reminders. */
"use strict";
const Pwa = {
  // hold: true while a live session is on. An update then waits, and never reloads the page
  hold: () => false, reg: null, had: false, mine: false, ask: null, wait: false, news: null, info: null, bar: "", kept: null, day: 864e5,
  ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  in() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; },
  async start() {
    this.info = await fetch("about.json").then((r) => r.json()).catch(() => null); this.draw();
    if (navigator.storage && navigator.storage.persisted) this.kept = await navigator.storage.persisted().catch(() => null);
    if (!("serviceWorker" in navigator)) return; const sw = navigator.serviceWorker; this.had = !!sw.controller;
    sw.addEventListener("controllerchange", async () => {
      if (!this.had) { this.had = true; return this.draw(); }
      if (S.ready) await Save.now(); if (!this.mine && this.hold()) { this.wait = "done"; return this.draw(); } if (this.mine || !($("dialog[open]") || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName))) return location.reload(); this.wait = "done"; this.show(); // another window took the update
    });
    this.reg = await sw.register("sw.js", { updateViaCache: "none" }); if (this.reg.waiting && sw.controller) this.ready(); if (this.reg.installing) this.watch(this.reg.installing);
    this.reg.addEventListener("updatefound", () => this.watch(this.reg.installing)); this.last = Date.now();
    const look = () => { if (!document.hidden && Date.now() - this.last > 18e5) { this.last = Date.now(); this.reg.update().catch(() => {}); } }; document.addEventListener("visibilitychange", look); addEventListener("online", look); setInterval(look, 6e5);
  },
  watch(w) { if (w) w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) this.ready(); }); },
  async ready() { this.wait = true; const n = await fetch("version.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null); this.news = n && this.info && n.build !== this.info.build ? n : null; this.show(); this.draw(); },
  async go() { this.mine = true; if (S.ready) await Save.now(); const w = this.reg && this.reg.waiting; if (!w) return location.reload(); UI.loading(0.5, "Updating"); w.postMessage("go"); setTimeout(() => location.reload(), 6000); },
  async check() {
    if (!this.reg) return toast("This browser cannot keep the app for offline use."); if (this.reg.waiting) return this.ready();
    try { await this.reg.update(); } catch (e) { return toast("Could not check. Try again when you are online."); } this.last = Date.now(); const w = this.reg.installing || this.reg.waiting; if (!w) return toast("You have the latest version."); toast("Downloading the update."); w.addEventListener("statechange", () => { if (w.state === "redundant" && !this.mine) toast("The update did not download in full. It will try again later."); });
  },
  // when this character last had a copy outside the app
  saved(id) { const r = S.rec && S.rec.id === id ? S.rec : null; return Math.max(pref.get("bk-" + id, 0), (r && r.created) || 0); },
  due() { if (!S.ready || !S.rec || Pwa.snoozed("bk")) return false; const t = this.saved(S.id); return (S.rec.t || 0) > t + 6e4 && Date.now() - t > 14 * this.day; },
  snoozed(k) { return pref.get("later-" + k, 0) > Date.now(); }, later(k, d) { pref.set("later-" + k, Date.now() + d * this.day); },
  show() {
    const u = this.wait && !this.hold() ? "up" : S.ready && this.ios && !this.in() && !this.snoozed("ios") ? "ios" : this.due() ? "bk" : ""; this.bar = u === "up" && this.hush ? "" : u;
    const n = this.news && this.news.notes && this.news.notes[0], b = (p, l, c) => '<button type="button" class="' + (c || "") + '" data-pwa="' + p + '">' + l + "</button>";
    const h = !this.bar ? "" : this.bar === "up" ? "<span><b>" + (this.wait === "done" ? "The app was updated in another window" : "Update ready") + "</b>" + (n ? "<small>" + esc(n.t) + "</small>" : "") + "</span>" + b("go", this.wait === "done" ? "Reload" : "Update now", "main") + b("hush", "Later") : this.bar === "ios" ? "<span><b>Install the app to keep your characters safe</b><small>Safari can clear a website's data if you do not visit for a week.</small></span>" + b("how", "Show me how", "main") + b("noios", "Later") : "<span><b>Time for a backup</b><small>This character has changed since its last PDF, and is saved only on this device.</small></span>" + b("export", "Export PDF", "main") + b("nobk", "Later");
    $$(".pbar").forEach((e) => { if (e.innerHTML !== h) e.innerHTML = h; e.hidden = !h; });
  },
  size() { return this.in() ? "in" : this.ask ? "ask" : "how"; },
  how() {
    const li = (l) => '<ol class="steps">' + l.map((x) => "<li>" + x + "</li>").join("") + "</ol>", moved = S.ready ? '<p class="msg">The installed app keeps its own characters. Export this one as a PDF first, then open that PDF in the installed app.</p>' : "";
    const t = this.ios ? li(["In Safari, tap the Share button.", "Choose <b>Add to Home Screen</b>, then <b>Add</b>.", "Open the app from its new icon, and open your character sheet PDF there."]) : /Android/.test(navigator.userAgent) ? li(["Open your browser's menu.", "Choose <b>Install app</b> or <b>Add to Home screen</b>.", "Open the app from its new icon."]) : li(["In Chrome or Edge, use the install icon at the right of the address bar.", "Choose <b>Install</b>.", "In other browsers, bookmark this page. It works the same way there."]);
    return Dlg.ask("Install the app", (this.ios ? moved : "") + t, ["Close"], { html: 1, cls: "narrow" });
  },
  async install() { if (!this.ask) return this.how(); const a = this.ask; this.ask = null; a.prompt(); await a.userChoice.catch(() => 0); this.draw(); },
  html() {
    const i = this.info, m = this.size(), b = (p, l, c) => '<button type="button" class="' + (c || "") + '" data-pwa="' + p + '">' + l + "</button>", t = S.ready ? this.saved(S.id) : 0;
    return '<section class="card appc"><h3>This app</h3><p>' + (i ? '<span data-pwa="ver">Version ' + esc(i.v) + ", " + esc(i.date) + ".</span> " : "") + (m === "in" ? "Installed, and it works offline." : this.had ? "It works offline on this device." : "Install it to open it from its own icon, even offline.") + " Characters stay on this device; export the PDF to back one up or move it." + (t ? " Last PDF of this character: " + esc(when(t)) + "." : "") + '</p><div class="btns">' + (m === "in" ? "" : b("install", "Install the app", "main")) + (!this.wait ? b("check", "Check for updates") : this.hold() ? "" : b("go", "Update now", "main")) + "</div>" + (this.wait && this.hold() ? '<p class="hint">An update is ready. It waits until the session is over.</p>' : "") + (i && i.notes ? "<details><summary>What is new</summary>" + i.notes.slice(0, 5).map((n) => "<p><b>" + esc(n.v) + "</b> " + esc(n.t) + "</p>").join("") + "</details>" : "") + "</section>";
  },
  draw() { const e = $("#appfoot"); if (e) e.innerHTML = this.html(); if (S.ready && S.view === "settings") UI.draw(); }
};
// Settings shows this under the rules; the page is rebuilt from state each time
{ const f = Views.settings; Views.settings = () => f() + Pwa.html(); }
// iPhones save a file through the share sheet, which offers Save to Files; other devices download it
{ const f = download; download = async (name, blob) => {
  let done = false; if (Pwa.ios && navigator.canShare) { const file = new File([blob], name, { type: blob.type || "application/pdf" }); if (navigator.canShare({ files: [file] })) try { await navigator.share({ files: [file] }); done = true; } catch (e) { if (e && e.name === "AbortError") throw { code: "declined" }; } }
  if (!done) await f(name, blob); if (S.id && /\.pdf$/i.test(name)) { pref.set("bk-" + S.id, Date.now()); setTimeout(() => { Pwa.show(); Pwa.draw(); }, 50); } return true;
}; }
{ const f = UI.opened; UI.opened = function () { f.call(UI); setTimeout(() => { Pwa.show(); if (navigator.storage && navigator.storage.persist && (Pwa.in() || !/Firefox/.test(navigator.userAgent))) navigator.storage.persist().then((v) => { Pwa.kept = v; }).catch(() => {}); }, 1500); }; }
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); Pwa.ask = e; Pwa.draw(); }); addEventListener("appinstalled", () => { Pwa.ask = null; toast("Installed. Open it from its icon."); Pwa.draw(); });
document.addEventListener("click", (e) => { const b = e.target.closest("[data-pwa]"); if (!b) return; const k = b.dataset.pwa, P = Pwa; if (k === "go") P.go(); else if (k === "hush") { P.hush = true; P.show(); } else if (k === "how") P.how(); else if (k === "noios") { P.later("ios", 7); P.show(); } else if (k === "nobk") { P.later("bk", 7); P.show(); } else if (k === "export") exportPdf(); else if (k === "install") P.install(); else if (k === "check") P.check(); else if (k === "ver" && Live.tap()) { toast(Live.on() ? "Live games are showing on this device." : "Live games are hidden on this device."); Party.look(); Party.start(); P.draw(); } });
document.addEventListener("DOMContentLoaded", () => {
  const bar = () => { const d = document.createElement("div"); d.className = "pbar"; d.setAttribute("role", "status"); d.hidden = true; return d; }; $("#main").prepend(bar()); $("#start .low").prepend(bar()); const f = document.createElement("div"); f.id = "appfoot"; $("#start .low").append(f); Pwa.draw(); Pwa.start().catch((e) => console.warn("app", e));
});
