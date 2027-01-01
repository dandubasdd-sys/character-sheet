/* report.js: problem reports and suggestions. Both become a text file, or plain text, that the player passes on. Nothing is sent by the app itself.
   The top of a report is for reading. The block at the end holds the sheet's values, the app's state and the record from log.js, zipped, so that the same character can be opened again (Rep.open). */
"use strict";
const REP = { bug: { t: "Problem", a: "What went wrong?", b: "What did you do just before?", pa: "I tapped Damage and the hit points did not change", pb: "Took a long rest, then opened Actions" }, idea: { t: "Suggestion", a: "What would you like the app to do?", b: "When would it help at the table?", pa: "Let me track a familiar's hit points", pb: "In fights, when it takes damage" } };
const Rep = {
  d: null, ctx: "", MARK: "-----DATA FOR FIXING IT-----", END: "-----END OF DATA-----",
  draft() { return this.dr || (this.dr = Object.assign({ kind: "bug", who: "", bug: ["", ""], idea: ["", ""] }, pref.get("rep", null))); },
  app() { const P = typeof Pwa === "undefined" ? null : Pwa; return P ? (P.in() ? "installed app" : "website") : window.claude ? "in Claude" : location.protocol === "file:" ? "offline file" : "web page"; },
  time: (t) => new Date(t).toLocaleTimeString("en-GB"),
  who() { return S.ready ? [plain(txt("PC Name")).trim() || "Unnamed character", [plain(txt("Class and Levels")).trim(), val("Character Level") ? "level " + val("Character Level") : ""].filter(Boolean).join(", "), plain(txt("Race")).trim()].filter(Boolean).join("; ") : ""; },
  page() { return !S.ready ? "Start page" : ({ sheet: "PDF pages", play: "Actions", stats: "Abilities", gear: "Inventory" }[S.view] || S.view[0].toUpperCase() + S.view.slice(1)) + (S.edit ? ", Edit on" : ""); },
  // facts that take a moment, gathered when the form opens
  async facts() {
    const f = {}, wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]).catch(() => null); if (navigator.storage && navigator.storage.estimate) { const e = await wait(navigator.storage.estimate(), 1500); if (e) f.space = (e.usage / 1e6).toFixed(0) + " MB used of " + (e.quota / 1e6).toFixed(0) + " MB"; }
    if (S.ready) { f.eng = await wait(Eng.query("typeof semVers !== 'undefined' ? String(semVers) : typeof sheetVersion !== 'undefined' ? String(sheetVersion) : ''"), 4000); f.delta = (f.eng === null ? null : await wait(Eng.raw("delta"), 6000)) || (S.rec && S.rec.delta) || ""; const b = await Store.get("bases", S.id).catch(() => null); if (b) { f.base = { size: b.byteLength || b.length, sha: (S.rec.c && S.rec.c.base && S.rec.c.base.sha) || (crypto.subtle ? await Zip.sha(new Uint8Array(b)).catch(() => "") : "") }; } } return f;
  },
  // the part a person reads
  text(o, f, short) {
    const D = this.draft(), k = D.kind, R = REP[k], L = [], line = (n, v) => { if (v !== undefined && v !== null && v !== "") L.push((n + ":").padEnd(13) + String(v).replace(/\s*\n\s*/g, " ")); }, head = (t) => L.push("", t.toUpperCase()), row = (x) => this.time(x[0]) + "  " + x[1] + ": " + x[2] + (x[3] ? " (" + x[3] + " times)" : ""); f = f || {};
    L.push("Character Sheet: " + (k === "bug" ? "problem report" : "suggestion")); if (!short) L.push(""); line("From", D.who.trim()); line("Date", new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })); if (o.sheet || k === "bug") line("Character", this.who()); line("Page", this.page()); line("Version", BUILD_ID.slice(7) + ", " + this.app());
    head(R.a); L.push(D[k][0].trim() || "(nothing written)"); if (D[k][1].trim()) { head(R.b); L.push(D[k][1].trim()); } if (k === "idea" && !o.sheet) return L.join("\n"); if (this.ctx) { head("Message shown"); L.push(this.ctx); }
    if (k === "bug") {
      const w = [...Eng.wait.values()].filter((x) => x.t && Date.now() - x.t > 3000), sc = window.screen || {}; head("Device"); line("Browser", navigator.userAgent); line("Screen", innerWidth + " x " + innerHeight + (window.devicePixelRatio !== 1 ? ", " + window.devicePixelRatio.toFixed(2) + " pixels per point" : "") + (sc.width ? ", full screen " + sc.width + " x " + sc.height : "") + (Ph.on ? ", phone layout" : "") + (matchMedia("(prefers-color-scheme:dark)").matches ? ", dark" : "")); line("Language", navigator.language); line("Network", navigator.onLine ? "online" : "offline");
      line("Storage", [Store.db === false ? "this browser keeps nothing" : Save.state === "failed" ? "last change not saved" : "", f.space].filter(Boolean).join(", ")); if (Cloud.on || Cloud.err) line("Account", (Cloud.status() || [""])[0]); line("Engine", (Eng.noWorker ? "in the page" : "in the background") + (w.length ? ", waiting " + Math.round((Date.now() - Math.min(...w.map((x) => x.t))) / 1000) + " s for " + w.map((x) => x.m).join(", ") : "")); if (navigator.deviceMemory) line("Memory", navigator.deviceMemory + " GB or more"); if (Log.crashed()) L.push("The visit before this one ended while the app was on screen, without being closed.");
    }
    if (S.ready) {
      const r = Object.entries(S.x.rules || {}).map(([a, b]) => a + " " + b).join(", "), e = [S.x.conc && "concentrating on " + S.x.conc].concat(S.x.cond, S.x.exh ? ["Exhaustion " + S.x.exh] : [], fxOn().map((x) => x.n + (x.own ? " (own)" : "") + ": " + fxText(x))).filter(Boolean); head("Sheet"); line("MPMB", f.eng); if (f.base) line("PDF", (f.base.size / 1e6).toFixed(1) + " MB, " + (f.base.sha || "no fingerprint").slice(0, 12)); line("Rules", ed()); line("Settings", r); line("Effects", e.join("; "));
      if (k === "bug" && S.errors && S.errors.length) { head("Messages from the sheet"); S.errors.slice(-12).forEach((x) => L.push(String(x).slice(0, 300))); }
    }
    if (k === "bug") { const er = Log.was.slice(-120).concat(Log.now).filter((x) => x[1] === "error" || x[1] === "warning"); if (er.length) { head("Errors"); er.slice(short ? -5 : -20).forEach((x) => L.push(row(x))); } head("Last steps"); Log.now.filter((x) => x[1] !== "error" && x[1] !== "warning").slice(short ? -12 : -60).forEach((x) => L.push(row(x))); }
    return L.join("\n");
  },
  // the part the app reads
  async pack(o, f) {
    const k = this.draft().kind, d = { v: 1, kind: k, app: BUILD_ID, how: this.app(), t: Date.now(), page: S.view }; if (k === "bug") { d.log = Log.now; d.was = Log.was; }
    if (o.sheet && S.ready) { const v = {}; for (const n in S.f) { const x = S.f[n]; if (x.ty !== "button" && x.v !== "" && x.v !== "Off" && x.v !== undefined && String(x.v).length < 60000) v[n] = x.v; } d.sheet = { name: plain(txt("PC Name")), sub: S.rec.sub, mpmb: f.eng, base: f.base, delta: f.delta, x: Object.assign({}, S.x, { live: undefined }), vals: v, pages: S.pages.map((p) => p.t), errors: S.errors }; }
    const j = JSON.stringify(d); let z = ""; if (typeof CompressionStream !== "undefined") try { z = "gzip " + (await Zip.pack(j)).replace(/.{1,120}/g, "$&\n"); } catch (e) {} return this.MARK + "\n" + (z || "json " + j + "\n") + this.END;
  },
  name(ext) { const D = this.draft(), n = new Date(), p = (x) => String(x).padStart(2, "0"), cl = (s) => String(s).replace(/[^\p{L}\p{N} _.-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 40); return [D.kind === "bug" ? "Problem report" : "Suggestion", cl(D.who), S.ready ? cl(plain(txt("PC Name"))) : "", n.getFullYear() + "-" + p(n.getMonth() + 1) + "-" + p(n.getDate()) + " " + p(n.getHours()) + p(n.getMinutes())].filter(Boolean).join(" - ") + ext; },

  // ---------- the form ----------
  ask(kind, ctx) {
    if (this.d && this.d.isConnected) return; Ph.shut(); const D = this.draft(); if (kind) D.kind = kind; this.ctx = ctx || ""; const o = { sheet: null, pdf: false }, id = S.id, phone = matchMedia("(pointer:coarse)").matches; let F = null, P = null, making = 0, stale = 0; const FP = this.facts().then((f) => { F = f; peek(); return f; });
    const canShare = (l) => { try { return !!(navigator.canShare && navigator.canShare({ files: l })); } catch (e) { return false; } }, share = phone && canShare([new File(["x"], "x.txt", { type: "text/plain" })]);
    const d = this.d = Dlg.open('<h2>Report or suggest</h2><div class="body rep"></div><footer></footer>', "top", () => end()), end = () => { keep(); Dlg.shut(d); this.d = null; }, inc = () => S.ready && S.id === id && (o.sheet === null ? D.kind === "bug" : o.sheet);
    const keep = () => { const a = $("#rp-a", d); if (!a) return; D[D.kind] = [a.value, $("#rp-b", d).value]; D.who = $("#rp-w", d).value; pref.set("rep", D); };
    const peek = () => { const p = $("#rp-p", d); if (p && p.closest("details").open) p.textContent = this.text({ sheet: inc() }, F) + (inc() ? "\n\nPlus the numbers and text on the sheet, in a form the app can read." : ""); };
    const draw = () => {
      const R = REP[D.kind], v = D[D.kind], bug = D.kind === "bug", y = $(".body", d).scrollTop;
      $(".body", d).innerHTML = '<div class="chips" role="group" aria-label="Kind">' + Object.keys(REP).map((k) => btn("x", REP[k].t, k === D.kind ? "on" : "", { kind: k }).replace("<button", '<button aria-pressed="' + (k === D.kind) + '"')).join("") + "</div>" + (this.ctx && bug ? '<p class="msg rpx">' + esc(this.ctx.split("\n")[0].slice(0, 200)) + "</p>" : "") + '<label class="fl"><span>' + R.a + '</span><textarea id="rp-a" rows="3" placeholder="' + esc(R.pa) + '">' + esc(v[0]) + '</textarea></label><label class="fl"><span>' + R.b + '</span><textarea id="rp-b" rows="2" placeholder="' + esc(R.pb) + '">' + esc(v[1]) + '</textarea></label><label class="fl"><span>Your name</span><input id="rp-w" maxlength="40" autocomplete="name" value="' + esc(D.who) + '"></label>' +
        (S.ready ? '<label class="ck"><input type="checkbox" id="rp-s"' + (inc() ? " checked" : "") + "> <span>Include what is on my sheet<small>" + (bug ? "Everything written on it, so the problem can be repeated. " : "Everything written on it. Useful if the idea is about this character. ") + "Session notes are left out.</small></span></label>" + (bug ? '<label class="ck"><input type="checkbox" id="rp-f"' + (o.pdf ? " checked" : "") + "> <span>Attach a copy of my PDF too<small>Best for wrong numbers. It is a large file, often about 10 MB.</small></span></label>" : "") : "") +
        '<details><summary>See what it says</summary><pre class="log" id="rp-p"></pre></details><p class="hint">The app sends nothing by itself. ' + (share ? "Share it with" : "Save or copy it, then send it to") + ' the person who gave you this app.</p>' + btn("x", "Open a report someone sent you", "lnk", { r: "open" });
      const txtOnly = !bug && !inc(); $("footer", d).innerHTML = (share ? btn("x", "Share", "main", { r: "share" }) : btn("x", txtOnly ? "Copy" : "Save file", "main", { r: txtOnly ? "copy" : "save" })) + (txtOnly && !share ? btn("x", "Save file", "", { r: "save" }) : btn("x", "Copy as text", "", { r: "copy" })) + btn("x", "Cancel", "", { r: "end" }); $(".body", d).scrollTop = y; $("details", d).ontoggle = peek; busy();
    };
    // the two pieces that take time are made ahead, because a browser only shares or saves straight after a tap
    const busy = () => { const w = making || (inc() && !F); $$('footer [data-r="share"],footer [data-r="save"]', d).forEach((b) => { b.disabled = !!w; }); }, prep = async () => { const n = ++stale; making++; busy(); try { const f = await FP, t = await this.pack({ sheet: inc() }, f); if (n === stale) P = { t, pdf: P && P.pdf }; if (o.pdf && !P.pdf) P.pdf = await makePdf(true); } catch (e) { console.error(e); if (o.pdf && !(P && P.pdf)) { o.pdf = false; toast("The PDF could not be made, so it is left out."); if (d.isConnected) { keep(); draw(); } } } making--; if (d.isConnected) busy(); };
    const files = () => { const t = this.text({ sheet: inc() }, F), l = [new File([t + "\n\n" + (P ? P.t : "") + "\n"], this.name(".txt"), { type: "text/plain" })]; if (o.pdf && P && P.pdf) l.push(new File([P.pdf.blob], P.pdf.name, { type: "application/pdf" })); return l; };
    const done = (m) => { const k = D.kind; D[k] = ["", ""]; pref.set("rep", D); this.dr = null; Log.add("app", (k === "bug" ? "problem report" : "suggestion") + " made"); $(".body", d).innerHTML = '<p class="msg">' + m + "</p>"; $("footer", d).innerHTML = btn("x", "Done", "main", { r: "shut" }); $("footer button", d).focus(); };
    const need = () => { const a = $("#rp-a", d); if (a.value.trim() || (D.kind === "bug" && this.ctx)) return true; a.classList.add("miss"); a.focus(); return false; };
    d.addEventListener("input", (e) => { e.target.classList.remove("miss"); if (e.target.type !== "checkbox") { clearTimeout(this.kt); this.kt = setTimeout(() => { if (d.isConnected) { keep(); peek(); } }, 400); } });
    d.addEventListener("change", (e) => { if (e.target.id === "rp-s") { o.sheet = e.target.checked; keep(); draw(); prep(); } if (e.target.id === "rp-f") { o.pdf = e.target.checked; keep(); prep(); } });
    d.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return; e.stopPropagation(); const r = b.dataset.r; if (b.dataset.kind) { keep(); D.kind = b.dataset.kind; pref.set("rep", D); draw(); prep(); return; } if (r === "shut") { Dlg.shut(d); this.d = null; return; } if (r === "end") return end(); if (r === "open") { end(); return this.pick(); } if (!need()) return; keep();
      if (r === "copy") { const ok = await copyText(this.text({ sheet: inc() }, F, true)); return ok ? done("Copied. Paste it into a message to the person who gave you this app." + (D.kind === "bug" ? " If they need more, come back and send the file: it also holds what is on your sheet." : "")) : toast("Copying is blocked here. Save the file instead."); }
      const l = files(), nm = l.map((x) => "<b>" + esc(x.name) + "</b>").join(" and ");
      if (r === "share") { const plainIdea = D.kind === "idea" && !inc(), T = plainIdea ? { text: this.text({}, F) } : { files: canShare(l) ? l : l.slice(0, 1) }; try { await navigator.share(T); return done("Thank you. If you picked the person who gave you this app, you are done."); } catch (x) { if (x && x.name === "AbortError") return; console.warn("share", x); } }
      try { for (const x of l) await download(x.name, x); done("Saved " + nm + ". Now send " + (l.length > 1 ? "them" : "it") + " to the person who gave you this app."); } catch (x) { if (x && x.code === "declined") return; console.warn("save", x); toast("The file could not be saved here. Use Copy as text."); }
    });
    draw(); prep(); if (!Ph.on) $("#rp-a", d).focus();
  },
  html() { return card("Something wrong, or an idea?", '<p class="hint">Write it down here and pass it on. The report notes what the app was doing, which makes a problem easier to fix.</p><div class="btns">' + btn("rep", "Report a problem", "", { v: "bug" }) + btn("rep", "Suggest something", "", { v: "idea" }) + "</div>", "", "repc"); },

  // ---------- reading a report ----------
  pick() { const i = document.createElement("input"); i.type = "file"; i.accept = ".txt,text/plain"; i.onchange = async () => { const f = i.files[0]; if (f) this.open(await f.text()); }; i.click(); },
  async data(t) { const a = t.indexOf(this.MARK), b = t.indexOf(this.END); if (a < 0 || b < a) return null; const m = /^\s*(gzip|json) ([\s\S]*)$/.exec(t.slice(a + this.MARK.length, b)); return m ? JSON.parse(m[1] === "gzip" ? await Zip.unpack(m[2].replace(/\s+/g, "")) : m[2]) : null; },
  async open(t) {
    if (!/^\uFEFF?Character Sheet: (problem report|suggestion)/.test(t)) return Dlg.note("This is not a report", "Choose the text file that Report or suggest made."); let d = null; try { d = await this.data(t); } catch (e) { console.error(e); }
    const s = d && d.sheet, a = t.indexOf(this.MARK), r = await Dlg.ask(/^\uFEFF?Character Sheet: problem/.test(t) ? "Problem report" : "Suggestion", '<pre class="log rpv">' + esc((a < 0 ? t : t.slice(0, a)).replace(/^.*\n/, "").trim()) + "</pre>" + (s ? '<p class="hint">You can open their character as it was, as a separate copy in your list.</p>' : ""), (s ? ["Open their character"] : []).concat("Close"), { html: 1, cls: "wide" }); if (s && r.b === 0) await this.theirs(d);
  },
  // their changes on top of the PDF they started from
  async theirs(d) {
    const s = d.sheet, want = (s.base && s.base.sha) || "", loc = want ? (await Store.all().catch(() => [])).find((c) => c.c && c.c.base && c.c.base.sha === want) : null; let b = loc ? await Store.get("bases", loc.id) : null;
    if (!b) { const r = await Dlg.ask("Which PDF did they start from?", "Their changes go on top of the PDF that " + (plain(s.name) || "this character") + " was opened from. Choose that PDF. If you do not have it, ask for a report with the PDF attached, and open that PDF instead.", ["Choose the PDF", "Cancel"]); if (r.b !== 0) return; const f = await new Promise((ok) => { const i = document.createElement("input"); i.type = "file"; i.accept = "application/pdf,.pdf"; i.onchange = () => ok(i.files[0]); i.oncancel = () => ok(null); i.click(); }); if (!f) return; b = new Uint8Array(await f.arrayBuffer()); if (want && crypto.subtle && await Zip.sha(new Uint8Array(b)) !== want) return Dlg.note("That is a different PDF", "It is not the file this character was opened from, so the changes would not fit."); }
    if (S.ready) await Save.now(); const id = "c" + rid(), rec = { id, created: Date.now(), t: Date.now(), name: s.name, sub: s.sub || "", delta: s.delta, x: Object.assign(newExtras(), s.x), images: {}, file: "", c: { rev: "", n: 1, p: 0 } }; await Store.put("bases", id, b); await Store.put("chars", id, rec); await openId(id); toast("Opened a copy from the report. Delete it under Characters when you are done.");
  }
};
async function copyText(s) { try { await navigator.clipboard.writeText(s); return true; } catch (x) { const t = document.createElement("textarea"); t.value = s; ($("dialog[open]:last-of-type") || document.body).append(t); t.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (y) {} t.remove(); return ok; } }
Object.assign(ACT, { rep: (d) => Rep.ask(d.v) });
{ const f = Views.settings; Views.settings = () => f() + Rep.html(); }
document.addEventListener("click", (e) => { const b = e.target.closest("[data-rep]"); if (b) Rep.ask(b.dataset.rep); });

// ---------- what the record holds ----------
{ const f = UI.go; UI.go = function (v) { Log.add("page", v); return f.call(UI, v); }; }
// taps by the button's name; in the notes only that something was tapped, since titles there are the player's own words. The bar of a fight says whose turn it is, and names stay out
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("button,summary,[role=tab],label.ck,label.sw"); const dg = b && b.closest("dialog"); if (!b || (dg && $(".rep", dg))) return; const own = b.closest(".v-sessions,.nls,#quick"), t = (b.getAttribute("aria-label") || b.innerText || b.title || "").trim().split("\n")[0].slice(0, 60); Log.add("tap", (own ? "in notes" : b.dataset.pt === "order" ? "Turn order" : b.closest("[data-quiet]") ? "in the fight" : plain(t) || "button") + (b.dataset.a && b.dataset.a !== "x" ? " <" + b.dataset.a + ">" : "")); }, true);
// an error nobody caught: say so, at most once a minute
Log.fault = (e) => { const m = String((e && e.message) || e); if (!e || /engine was restarted|AbortError|Script error/.test(m + (e.name || "")) || Date.now() - (Rep.last || 0) < 60000) return; Rep.last = Date.now(); toast("Something went wrong in the app.", "Report it", () => Rep.ask("bug", "Something went wrong in the app: " + m)); };
document.addEventListener("DOMContentLoaded", () => { Log.up = true; });
