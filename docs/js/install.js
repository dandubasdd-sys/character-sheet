/* install.js: the icon this page gets when it is installed as a desktop app from Claude, and a button to install it. The app's name is the page's title. */
"use strict";
const Inst = {
  api: null, state: "",
  async start() {
    if (!window.claude || !window.claude.use) return; const d = await window.claude.use("desktop").catch(() => null); if (!d) return;
    if (d.app && d.app.dock) try { const b = new Blob([await (await fetch("icon-256.png")).arrayBuffer()], { type: "image/png" }), u = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); }); await d.app.dock.setIcon(u); } catch (e) { console.warn("icon", e); }
    else if (d.install) { this.api = d.install; await this.look(); }
  },
  async look() { this.state = await this.api.state().catch(() => ""); if (S.ready && S.view === "settings") UI.draw(); },
  html() { if (this.state === "available") return '<div class="note"><p>Give this its own window and icon on this computer.</p>' + btn("install", "Install as app", "main") + "</div>"; return this.state === "installed" && this.api.open ? '<div class="note"><p>This is installed as an app on this computer.</p>' + btn("install", "Open the app", "") + "</div>" : ""; }
};
// Claude shows its own question; it has to be asked straight from the click
ACT.install = () => { const a = Inst.api, p = Inst.state === "installed" && a.open ? a.open() : a.request(); return p.then((r) => { if (r === "failed" || r === "unavailable") toast("That did not work here. In the Claude desktop app, open this artifact's title menu and choose Install as app."); return Inst.look(); }); };
document.addEventListener("DOMContentLoaded", () => { Inst.start().catch((e) => console.warn(e)); });
