/* phone.js: the layout for small screens (bottom bar, a strip with the numbers you always need, sheets that slide up), and the quick first view while the rules load. */
"use strict";
const PHQ = matchMedia("(max-width:699px),(max-width:960px) and (max-height:480px)"); // the same condition as the phone rules in app.css
const ICO = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";
const Ph = {
  live: null, ys: {}, H: {}, to: (v) => v, // to: where a button of the bottom bar leads. In a fight, Actions leads to the Fight screen (deeds.js)
  get on() { return PHQ.matches; },
  // a sheet from the bottom whose content is drawn again whenever the character changes
  sheet(key, title, fn, x) {
    this.shut(); const d = Dlg.open('<header class="shh"><h2>' + esc(title) + '</h2><button type="button" class="bare shx" aria-label="Close">' + ICO('<path d="M6 6l12 12M18 6 6 18"/>') + '</button></header><div class="body"></div>', "phs " + key, () => this.shut()), L = this.live = { d, fn, key, h: "" };
    $(".shx", d).onclick = () => this.shut(); this.again(); d.focus(); return L;
  },
  again() { const L = this.live; if (!L) return; if (!L.d.isConnected) { this.live = null; return; } const h = L.fn(); if (h === L.h) return; const b = $(".body", L.d), a = $("#amt", b), t = $("#dty", b), v = a ? a.value : "", k = t ? t.value : "", y = b.scrollTop; b.innerHTML = L.h = h; if (v && $("#amt", b)) $("#amt", b).value = v; if (k && $("#dty", b)) $("#dty", b).value = k; b.scrollTop = y; },
  shut(key) { const L = this.live; if (!L || (key && L.key !== key)) return; this.live = null; Dlg.shut(L.d); },
  // the bottom bar shows where you are; characters without spells get Features in that place
  bar() {
    const sp = !S.ready || spellPages().length || slots().length, b = $("#bsp"), v = S.view, main = ["stats", "play", "gear", sp ? "spells" : "features"]; if (b.dataset.v !== (sp ? "spells" : "features")) { b.dataset.v = sp ? "spells" : "features"; $("span", b).textContent = sp ? "Spells" : "Features"; }
    $$("#bbar button").forEach((x) => { const on = x.dataset.v ? x.dataset.v === v : x.id === "bmore" && !main.includes(v); if (on) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
    document.body.classList.toggle("inpanel", inPanel(v)); $("#vt").textContent = main.includes(v) ? "" : { features: "Features", background: "Background", notes: "Notes on the PDF", extras: "Companions", sessions: "", build: "Build", sheet: "", settings: "Settings" }[v] || ""; $("#vt").hidden = !$("#vt").textContent;
  },
  vit() { const h = S.ready ? vitals() : ""; if (h !== this.vh) $("#vit").innerHTML = this.vh = h; },
  // a keyboard that takes part of the screen hides the bottom bar and shortens open sheets
  size() { const v = window.visualViewport, h = Math.round(v ? Math.min(innerHeight, v.height * v.scale) : innerHeight), k = innerWidth; this.H[k] = Math.max(this.H[k] || 0, h); const up = h < this.H[k] * 0.76 && /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName); document.body.classList.toggle("kb", up); document.documentElement.style.setProperty("--vh", h + "px"); }
};
// hit points, armor class, initiative and what is affecting you, always in reach
function vitals() {
  const mx = hpMax(), cur = val("HP Current") === "" ? mx : num("HP Current"), tmp = num("HP Temp"), pc = mx ? Math.max(0, Math.min(100, cur / mx * 100)) : 0, ac = acNow(), n = S.x.cond.length + (S.x.exh ? 1 : 0) + (S.x.conc ? 1 : 0) + fxOn().filter((f) => !f.mine || f.n !== S.x.conc).length;
  const chips = [S.x.conc && "Concentrating: " + S.x.conc].concat(S.x.cond, S.x.exh ? ["Exhaustion " + S.x.exh] : [], fxOn().filter((f) => f.n !== S.x.conc).map((f) => f.n)).filter(Boolean);
  return '<div class="vr">' + named(btn("hpsheet", '<span class="vn"><b>' + cur + "</b>/" + (mx || "?") + (tmp ? "<em>+" + tmp + "</em>" : "") + "</span><small>Hit points</small><i><u style=\"width:" + pc + '%"></u></i>', "vhp" + (pc <= 50 ? " low" : "")), "Hit points: " + cur + " of " + mx + (tmp ? " and " + tmp + " temporary" : "") + ". Change") +
    (K.made ? btn("roll", "<b>" + esc(ac.v) + "</b><small>Defense</small>", "vb rl", { e: d20(ac.v), l: "Defense" }) : btn("why", "<b>" + esc(ac.v) + "</b><small>Armor</small>", "vb pl" + (ac.ch ? " chg" : ""), { k: "ac" })) + r20("init", "", txt("Initiative bonus"), "Initiative", "<b>" + (esc(txt("Initiative bonus")) || "+0") + "</b><small>Initiative</small>", "vb") + (S.edit ? btn("edit", "<b>✓</b><small>Done</small>", "vb ed") : btn("stsheet", "<b>" + n + "</b><small>Effects</small>", "vb pl" + (n ? " chg" : ""))) + "</div>" +
    (mx && cur <= 0 ? deathRow("vd") : "") + (chips.length ? '<button type="button" class="vc" data-a="stsheet">' + chips.map((c) => "<span>" + esc(c) + "</span>").join("") + "</button>" : "");
}
function hpSheet() {
  const mx = hpMax(), cur = val("HP Current") === "" ? mx : num("HP Current"), tmp = num("HP Temp"), pc = mx ? Math.max(0, Math.min(100, cur / mx * 100)) : 0;
  return '<dl class="hpv"><div><dt>Current</dt><dd' + (pc <= 50 ? ' class="lo"' : "") + ">" + cur + "</dd></div><i>/</i><div>" + btn("hpmax", "<dt>Max</dt><dd>" + (mx || "?") + "</dd>", "bare mxb" + (mx !== num("HP Max") ? " chg" : "")).replace("<button", '<button title="Change your maximum and see your rolls"') + "</div><div><dl><dt>Temporary</dt><dd>" + (tmp || "–") + '</dd></dl></div></dl><div class="bar"><i style="width:' + pc + '%"></i></div>' + (mx && cur <= 0 ? deathRow("") : "") +
    '<div class="npa"><input id="amt" inputmode="none" autocomplete="off" maxlength="4" placeholder="Amount" aria-label="Amount of damage or healing">' + (rule("resist") ? typeSel("dty") : "") + '</div><div class="npd">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => btn("num", n, "", { n })).join("") + btn("num", "Clear", "alt", { n: "c" }) + btn("num", "0", "", { n: 0 }) + named(btn("num", ICO('<path d="M8.500 5H21v14H8.500L2.500 12z"/><path d="M11.500 9l6 6M17.500 9l-6 6"/>'), "alt", { n: "b" }), "Delete the last digit") + '</div><div class="npg">' + btn("hurt", "Damage", "red") + btn("heal", "Heal", "heal") + btn("temp", "Temporary", "") + '</div>' + btn("hpmax", "Change maximum and see rolls", "hpmb") + '<div class="npg two2">' + btn("srest", "Short rest", "") + btn("lrest", "Long rest", "") + "</div>";
}
function moreSheet() {
  const st = Cloud.status(), row = (l) => '<div class="mog">' + l.map(([t, a, d]) => btn("mgo", t, d && d.v === S.view ? "cur" : "", Object.assign({ go: a }, d)).replace("<button", d && d.v === S.view ? '<button aria-current="page"' : "<button")).join("") + "</div>", feat = $("#bsp").dataset.v === "features";
  return '<p class="moh"><b>' + esc(plain(txt("PC Name")) || "Unnamed character") + "</b><span>" + esc([["Level ", "Character Level"], ["", "Class and Levels"], ["", "Background"], ["", "Race"]].map(([p, n]) => (txt(n) ? p + plain(txt(n)) : "")).filter(Boolean).join(", ") + (rule("xp") && num("Total Experience") ? ", " + plain(txt("Total Experience")) + (txt("Next level") ? " of " + plain(txt("Next level")) : "") + " experience" : "")) + '</span><small class="' + (Save.state === "failed" || (st && st[1]) ? "bad" : "") + '">' + esc($("#savestate").textContent) + "</small></p>" +
    row([["Session notes", "v", { v: "sessions" }], feat ? ["Spells", "v", { v: "spells" }] : ["Features", "v", { v: "features" }], ["Background", "v", { v: "background" }], ["Companions", "v", { v: "extras" }], ["Notes on the PDF", "v", { v: "notes" }], ["PDF pages", "v", { v: "sheet" }]]) + "<h3>Change the character</h3>" + row([["Short rest", "srest"], ["Long rest", "lrest"], ["Build and level up", "v", { v: "build" }], [S.edit ? "Turn off Edit" : "Turn on Edit", "editb"]]) + "<h3>This app</h3>" + row([["Settings", "v", { v: "settings" }], ["History", "hist"], ["Export PDF", "exp"], ["All characters", "chars"], ["Report or suggest", "rep"]]);
}
Object.assign(ACT, {
  hpsheet: () => Ph.sheet("hps", "Hit points", hpSheet), stsheet: () => Ph.sheet("sts", "Conditions and effects", statusBox), more: () => Ph.sheet("mos", "More", moreSheet), srest: () => { Ph.shut(); return rest(false); }, lrest: () => { Ph.shut(); return rest(true); },
  num: (d) => { const a = $("#amt"); a.value = d.n === "c" ? "" : d.n === "b" ? a.value.slice(0, -1) : (a.value + d.n).replace(/^0+(?=\d)/, "").slice(0, 4); },
  mgo: (d) => { Ph.shut(); if (d.go === "v") UI.go(d.v); else if (d.go === "rep") Rep.ask(); else $("#" + d.go).click(); }
});
// on the phone these come from the hit point sheet, which closes once the number is used
["hurt", "heal", "temp"].forEach((k) => { const f = ACT[k]; ACT[k] = (d, e) => { const a = $("#amt"), sh = Ph.live && Ph.live.key === "hps"; if (sh && !/^\d+$/.test(a.value)) { a.classList.remove("miss"); void a.offsetWidth; a.classList.add("miss"); return; } const r = f(d, e); if (sh) Ph.shut(); return r; }; });

// ---------- the sheet as you left it, shown while the rules load ----------
const Pre = {
  o: null, sig: "", t: 0,
  soon() { clearTimeout(this.t); this.t = setTimeout(() => this.save().catch(() => {}), 3000); },
  async save() {
    const id = S.id, sig = id + S.sig + Ph.on + (SP.db ? 1 : 0); if (!S.ready || S.edit || !Store.db || S.sig === null || this.sig === sig) return; const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 60))), old = await Store.get("snaps", id + "/view"), w = {};
    for (const [v] of PANELS) { await idle(); if (S.id !== id || !S.ready || S.edit) return; w[v] = v === "spells" && !(SP.db && SP.id === id) ? (old && old.b === BUILD_ID && old.ph === Ph.on && old.w.spells) || "" : v === "features" && !(FE.d && FE.id === id) ? (old && old.b === BUILD_ID && old.ph === Ph.on && old.w.features) || "" : Views.summary(v); }
    this.sig = sig; await Store.put("snaps", id + "/view", { b: BUILD_ID, ph: Ph.on, name: $("#cname").textContent, sub: $("#csub").innerHTML, vit: vitals(), w });
  },
  async show(id) {
    const o = await Store.get("snaps", id + "/view").catch(() => null); if (!o || o.b !== BUILD_ID || o.ph !== Ph.on || S.ready || this.o) return; this.id = id; this.o = o; document.body.classList.add("has", "pre"); $("#start").hidden = true; $("#app").hidden = false; $("#cname").textContent = o.name; $("#csub").innerHTML = o.sub; $("#vit").innerHTML = Ph.vh = o.vit; $("#face").hidden = true; const v = location.hash.slice(1); this.go(o.w[v] ? v : "play");
  },
  go(v) { const o = this.o; if (!o.w[v]) return toast("One moment, the rules are still loading."); S.view = v; $$("#nav button[data-v]").forEach((b) => b.setAttribute("aria-current", b.dataset.v === "summary" ? "page" : "false")); try { history.replaceState(null, "", "#" + v); } catch (e) {} const m = $("#view"); m.className = "v-" + v; m.innerHTML = o.w[v]; $$(".sum>*:not(.panel),.pbody", m).forEach((e) => { e.inert = true; }); $$("#vit>*").forEach((e) => { e.inert = true; }); Ph.bar(); scrollTo(0, 0); },
  end() { if (!this.o) return; this.o = null; document.body.classList.remove("pre"); Ph.vh = ""; UI.last = null; }
};
document.addEventListener("click", (e) => { if (!Pre.o) return; const b = e.target.closest(".tabs [data-v],#nav [data-v],#bbar [data-v]"); if (b) return Pre.go(b.dataset.v === "summary" ? "play" : b.dataset.v); if (!e.target.closest("dialog,#toast")) toast("One moment, the rules are still loading."); });

// two fingers to zoom the PDF page
(() => {
  let p = null; const D = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), M = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  document.addEventListener("touchstart", (e) => { const w = e.touches.length === 2 && e.target.closest && e.target.closest(".pgw"); if (!w) return; const m = M(e.touches), g = $("#pg"), r = g.getBoundingClientRect(); p = { d: D(e.touches), z: Sheet.scale(), k: 1, w, g, x: m[0] - r.left, y: m[1] - r.top, m }; g.style.transformOrigin = p.x + "px " + p.y + "px"; }, { passive: true });
  document.addEventListener("touchmove", (e) => { if (!p || e.touches.length !== 2) return; e.preventDefault(); p.k = Math.max(0.5 / p.z, Math.min(4 / p.z, D(e.touches) / p.d)); p.g.style.transform = "scale(" + p.k + ")"; }, { passive: false });
  const end = () => { if (!p) return; const q = p; p = null; q.g.style.transform = ""; if (Math.abs(q.k - 1) > 0.04) Sheet.zoomTo(q.z * q.k, q.x, q.y, q.m); }; document.addEventListener("touchend", end); document.addEventListener("touchcancel", end);
})();
document.addEventListener("DOMContentLoaded", () => {
  $("#bbar").onclick = (e) => { const b = e.target.closest("button"); if (!b || !S.ready) return; if (b.id === "bdice") return $("#dbtn").click(); $("#dice").classList.remove("show"); if (b.id === "bmore") return ACT.more(); const v = Ph.to(b.dataset.v); if (v === S.view) return scrollTo({ top: 0, behavior: "smooth" }); UI.go(v); };
  PHQ.addEventListener("change", () => { Ph.shut(); if (S.ready) { UI.last = null; UI.go(S.view); } });
  Ph.size(); addEventListener("resize", () => Ph.size()); if (window.visualViewport) visualViewport.addEventListener("resize", () => Ph.size()); document.addEventListener("focusin", () => setTimeout(() => Ph.size(), 350));
});
