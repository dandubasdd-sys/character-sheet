/* dialogs.js: shows the sheet's own dialogs, alerts and menus, plus this app's small prompts. */
"use strict";
// boxes that bring up the keyboard: on a phone, a dialog with one sits at the top, clear of it
const TXT = "textarea,input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=hidden]):not([inputmode=none]):not([type=search])";
const Dlg = {
  stack: [], live: null,
  open(html, cls, onEsc) {
    const d = document.createElement("dialog"); d.className = "dlg " + (cls || ""); d.innerHTML = html; document.body.append(d); const h = $("h2", d); if (h && !$(".rep", d)) Log.add("dialog", h.textContent);
    d.addEventListener("cancel", (e) => { e.preventDefault(); onEsc && onEsc(); });
    // the Back button of a phone can close a dialog without asking first; bring it back and treat it as Cancel, so nothing is left waiting
    d.addEventListener("close", () => { if (!d.isConnected) return; try { if (!d.open) d.showModal(); } catch (e) {} onEsc && onEsc(); }); d.tabIndex = -1; try { d.showModal(); } catch (e) { d.setAttribute("open", ""); }
    if (Ph.on) { if ($(TXT, d)) d.classList.add("top"); if (onEsc && !/wide|mgr/.test(cls || "")) d.addEventListener("click", (e) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if ((e.clientY < r.top || e.clientY > r.bottom) && !$$(TXT, d).some((i) => i.value !== i.defaultValue)) onEsc(); }); } return d;
  },
  shut(d) { if (d) { try { d.close(); } catch (e) {} d.remove(); } },
  // ask a question with buttons; resolves with the index of the button (or -1)
  ask(title, body, btns, x) {
    return new Promise((ok) => {
      const d = this.open('<h2>' + rich(title) + '</h2><div class="body">' + (x && x.html ? body : '<p class="msg">' + rich(body) + "</p>") + '</div><footer>' + btns.map((b, i) => '<button type="button" data-i="' + i + '" class="' + (i === 0 ? "main" : "") + '">' + esc(b) + "</button>").join("") + "</footer>", x && x.cls, x && x.must ? null : () => end(btns.length > 1 ? btns.length - 1 : 0));
      const end = (i) => { const r = { b: i, d }; if (x && x.read) r.v = x.read(d); this.shut(d); ok(r); }; d.addEventListener("click", (e) => { const b = e.target.closest("footer button[data-i]"); if (b) end(Number(b.dataset.i)); }); if (x && x.ready) x.ready(d, end);
      const f = $("[autofocus]", d) || (Ph.on ? d : $("footer .main", d)); f && f.focus();
    });
  },
  note(t, m) { return this.ask(t, m, ["OK"]); },
  async saveFile(name, blob) {
    // offered on a click, because browsers only allow downloads from one
    for (;;) {
      const r = await this.ask("Your file is ready", name + " (" + (blob.size / 1048576).toFixed(1) + " MB)", ["Save file", "Cancel"]); if (r.b !== 0) return;
      try { await download(name, blob); toast("Saved " + name); return; } catch (e) { if (e && e.code === "declined") return; const again = await this.ask("The file was not saved", (e && e.message) || "Saving is not available here. Open this page in a browser on a computer and export again.", ["Try again", "Close"]); if (again.b !== 0) return; }
    }
  },
  async handle(o) {
    if (o.t === "alert") {
      const B = [["OK"], ["OK", "Cancel"], ["Yes", "No"], ["Yes", "No", "Cancel"]][o.type] || ["OK"], R = [[1], [1, 2], [4, 3], [4, 3, 2]][o.type] || [1];
      const r = await this.ask(o.title, '<p class="msg">' + rich(o.msg) + "</p>" + (o.check ? '<label class="ck"><input type="checkbox" id="alck"' + (o.check.on ? " checked" : "") + "> <span>" + rich(o.check.label) + "</span></label>" : ""), B, { html: 1, read: (d) => { const c = $("#alck", d); return c && c.checked; } });
      return { b: R[r.b], check: r.v };
    }
    if (o.t === "menu") return this.menu(o.items);
    if (o.t === "dialog" || o.t === "dialogmore") return this.sheet(o);
    if (o.t === "dialogend") { const L = this.stack.pop(); this.shut(L && L.el); return null; }
    if (o.t === "response") { const r = await this.ask(o.title || "Question", '<label class="fl">' + rich(o.q) + '<input id="rsp" autofocus value="' + esc(o.dflt) + '"></label>', ["OK", "Cancel"], { html: 1, read: (d) => $("#rsp", d).value }); return r.b === 0 ? { v: r.v } : null; }
    if (o.t === "url") { const ok = /^https?:\/\//.test(o.url); await this.ask("Open a website", ok ? '<p class="msg">The sheet links to this page:</p><p><a href="' + esc(o.url) + '" target="_blank" rel="noopener">' + esc(o.url) + "</a></p>" : '<p class="msg">' + esc(o.url) + "</p>", ["Close"], { html: 1 }); return null; }
    if (o.t === "file" || o.t === "image") return this.file(o);
    if (o.t === "savetext") { await this.saveFile(o.name + ".txt", new Blob([o.text], { type: "text/plain" })); return null; }
    if (o.t === "export") { setTimeout(exportPdf, 50); return null; }
    return null;
  },
  async file(o) {
    const img = o.t === "image"; let got = null;
    await this.ask(img ? "Choose a picture" : "Choose a file", '<p class="msg">' + (img ? "PNG or JPEG. It is placed on the sheet and saved in the exported PDF." : "For add-on scripts, choose the .js file. Only use scripts from people you trust: they can change anything on the sheet.") + '</p><input type="file" id="pick" accept="' + (img ? "image/png,image/jpeg" : o.accept || "") + '">', ["Use this file", "Cancel"], { html: 1, ready: (d, end) => { $("#pick", d).onchange = (e) => { got = e.target.files[0]; end(0); }; } }).then((r) => { if (r.b !== 0) got = null; });
    if (!got) return null;
    if (!img) return { name: got.name, text: await got.text() };
    const bytes = new Uint8Array(await got.arrayBuffer()), id = "img" + Date.now(), type = bytes[0] === 0x89 ? "image/png" : "image/jpeg"; (S.rec.images || (S.rec.images = {}))[id] = { type, bytes }; return { id };
  },
  menu(items) {
    return new Promise((ok) => {
      const d = this.open('<h2 id="mt"></h2><div class="body menu" role="menu"></div><footer><button type="button" class="bk" hidden>Back</button><button type="button" class="cx">Cancel</button></footer>', "narrow", () => end(null)), path = [];
      const end = (id) => { this.shut(d); ok(id === null ? null : { id }); };
      const draw = () => {
        let l = items, t = "Choose an action"; path.forEach((i) => { t = l[i].n; l = l[i].s; }); $("#mt", d).innerHTML = rich(t.replace(/^\W+/, "")); $(".bk", d).hidden = !path.length;
        const find = l.length > 14 ? '<input type="search" placeholder="Filter this list" aria-label="Filter this list">' : "";
        $(".menu", d).innerHTML = find + l.map((it, i) => /^-+$/.test(it.n) ? "<hr>" : '<button type="button" role="menuitem" data-i="' + i + '"' + (it.d ? " disabled" : "") + ' class="' + (it.m ? "on" : "") + '"><span>' + rich(it.n.trim()) + "</span>" + (it.s ? "<i>›</i>" : it.m ? "<i>✓</i>" : "") + "</button>").join("");
        const q = $("input[type=search]", d); if (q) q.oninput = () => $$(".menu button", d).forEach((b) => { b.hidden = !b.textContent.toLowerCase().includes(q.value.toLowerCase()); }); else { const f = Ph.on ? d : $(".menu button:not(:disabled)", d); f && f.focus(); }
      };
      d.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.classList.contains("cx")) return end(null); if (b.classList.contains("bk")) { path.pop(); return draw(); } if (b.dataset.i === undefined) return; let l = items; path.forEach((i) => { l = l[i].s; }); const it = l[b.dataset.i]; if (it.s) { path.push(Number(b.dataset.i)); draw(); } else end(it.id); });
      draw();
    });
  },
  // a full dialog that the sheet described
  sheet(o) {
    let L;
    if (o.t === "dialog") {
      L = { v: {}, lists: {}, els: {}, pend: {}, queue: [], ans: null, groups: {} };
      const t = o.tree; L.def = t; let hasOk = false; const html = this.node(t, L, true); hasOk = L.ok;
      L.el = this.open('<h2>' + rich((t.name || "Options").replace(/^[A-Z' ]+$/, (m) => m.charAt(0) + m.slice(1).toLowerCase())) + '</h2><form class="body sd" autocomplete="off">' + html + "</form>" + (hasOk ? "" : '<footer><button type="button" data-end="ok" class="main">OK</button></footer>'), "wide" + (/st (ti|he)/.test(html) ? " noh" : ""), () => { if (L.cancel) this.fire(L, "cancel"); }); { const c = $$("button", L.el).filter((b) => b.textContent.trim() === "Close"), m = c.filter((b) => b.dataset.end === "ok").pop(); if (m) c.forEach((b) => { if (b !== m) b.hidden = true; }); } // three buttons that all say Close
      $("form", L.el).onsubmit = (e) => { e.preventDefault(); }; this.stack.push(L); this.bind(L);
    } else L = this.stack[this.stack.length - 1];
    if (!L) return Promise.resolve(null);
    this.patch(L, o.p);
    return new Promise((ok) => { L.ans = ok; if (L.queue.length) this.flush(L); });
  },
  fire(L, id) { L.queue.push(id); this.flush(L); },
  flush(L) { if (!L.ans || !L.queue.length) return; const id = L.queue.shift(), a = L.ans, v = L.pend; L.ans = null; L.pend = {}; a({ id, v }); },
  node(e, L, top) {
    const id = e.item_id, kids = (e.elements || []).map((k) => this.node(k, L)).join(""), at = id !== undefined ? ' data-id="' + esc(id) + '"' : "", nm = e.name ? String(e.name).replace(/&&/g, "\u0001").replace(/&(?=\w)/g, "").replace(/\u0001/g, "&") : "", ch = e.char_width || (e.width ? Math.round(e.width / 7) : 0);
    const mw = ch ? ' style="--ch:' + Math.min(90, ch) + '"' : "", row = /row|distribute|top/.test(e.align_children || "") ? " row" + ((e.elements || []).filter((k) => k && k.type === "view").length > 4 ? " many" : "") : "", al = /align_(right|center|fill|left)/.exec(e.alignment || ""), ac = al ? " a-" + al[1] : "";
    switch (e.type) {
      case "cluster": return '<fieldset class="' + row + ac + '"' + at + ">" + (nm ? "<legend>" + rich(nm) + "</legend>" : "") + kids + "</fieldset>";
      case "static_text": return '<div class="st ' + (e.font === "title" ? "ti" : e.font === "heading" ? "he" : "") + (e.bold ? " bo" : "") + ac + (e.wrap_name || /\n/.test(nm) || nm.length > 60 ? " wr" : "") + '"' + at + mw + ">" + rich(nm) + "</div>";
      case "image": return '<canvas class="im" width="' + (e.width || 20) + '" height="' + (e.height || 20) + '"' + at + "></canvas>";
      case "gap": return '<div class="gap"></div>';
      case "edit_text": if (e.PopupEdit) return '<span class="pop"' + at + mw + ' data-pe="1"></span>'; return e.multiline ? '<textarea' + at + mw + ' rows="' + Math.min(18, Math.max(3, Math.round((e.height || (e.char_height || 4) * 15) / 18))) + '"' + (e.readonly ? " readonly" : "") + "></textarea>" : '<input type="text"' + at + mw + (e.readonly ? " readonly" : "") + (e.SpinEdit ? ' inputmode="numeric" class="spin"' : "") + ">";
      case "check_box": return '<label class="ck' + ac + '"><input type="checkbox"' + at + "> <span>" + rich(nm) + "</span></label>";
      case "radio": return '<label class="ck' + ac + '"><input type="radio" name="g' + esc(e.group_id || "0") + "_" + this.stack.length + '"' + at + "> <span>" + rich(nm) + "</span></label>";
      case "button": return '<button type="button"' + at + ' class="' + ac + '">' + rich(nm || "…") + "</button>";
      case "popup": return '<span class="pop"' + at + mw + "></span>";
      case "list_box": case "hier_list_box": return '<div class="lb"' + at + ' style="--h:' + Math.max(90, Math.min(340, e.height || (e.char_height || 10) * 15)) + 'px" role="listbox" tabindex="0"></div>';
      case "ok": case "ok_cancel": case "ok_cancel_other": case "ok_other": case "cancel": L.ok = true; if (/cancel/.test(e.type)) L.cancel = true;
        return '<div class="okr">' + (e.type === "cancel" ? "" : '<button type="button" class="main" data-end="ok">' + rich(e.ok_name || "OK") + "</button>") + (/other/.test(e.type) ? '<button type="button" data-end="other">' + rich(e.other_name || "Other") + "</button>" : "") + (/cancel/.test(e.type) ? '<button type="button" data-end="cancel">' + rich(e.cancel_name || "Cancel") + "</button>" : "") + "</div>";
      default: return top ? kids : '<div class="vw' + row + ac + '"' + at + ">" + kids + "</div>";
    }
  },
  bind(L) {
    const hd = {}; (function w(e) { if (e.h) hd[e.item_id] = 1; (e.elements || []).forEach(w); })(L.def); L.hd = hd;
    $$("[data-id]", L.el).forEach((el) => { L.els[el.dataset.id] = el; });
    const put = (id, v) => { L.v[id] = v; L.pend[id] = v; };
    L.el.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.end) return this.fire(L, b.dataset.end);
      if (b.dataset.lx !== undefined) { const box = b.closest("[data-id]"), id = box.dataset.id, path = JSON.parse(b.dataset.lx), off = b.classList.contains("on") && false; put(id, { pick: path, off }); $$(".on", box).forEach((x) => x.classList.remove("on")); b.classList.add("on"); if (hd[id]) this.fire(L, id); return; }
      if (b.dataset.pk !== undefined) return this.pick(L, b.dataset.pk);
      if (b.dataset.id !== undefined) this.fire(L, b.dataset.id);
    });
    let tm = 0;
    L.el.addEventListener("input", (e) => { const el = e.target, id = el.dataset.id; if (id === undefined || el.type === "checkbox" || el.type === "radio" || el.tagName === "SELECT") return; put(id, el.value); L.typing = id; if (hd[id]) { clearTimeout(tm); tm = setTimeout(() => this.fire(L, id), 450); } });
    L.el.addEventListener("change", (e) => {
      const el = e.target; if (el.tagName === "SELECT") { const id = el.closest(".pop").dataset.id; put(id, { pick: [el.options[el.selectedIndex].textContent] }); const l = L.v[id]; if (hd[id]) this.fire(L, id); return; }
      const id = el.dataset.id; if (id === undefined) return;
      if (el.type === "checkbox") put(id, el.checked); else if (el.type === "radio") $$('input[name="' + el.name + '"]', L.el).forEach((r) => put(r.dataset.id, r.checked)); else return; if (hd[id]) this.fire(L, id);
    });
    L.el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && !hd[e.target.dataset.id]) { e.preventDefault(); this.fire(L, "ok"); } });
  },
  names(L, v) { return v.l !== undefined ? L.lists[v.l] : null; },
  patch(L, p) {
    if (!p) return; Object.assign(L.lists, p.lists || {});
    for (const id in p.v) {
      const el = L.els[id], v = p.v[id]; if (!el) continue; L.v[id] = v;
      if (el.classList.contains("pop")) this.popup(L, id, el, v);
      else if (el.classList.contains("lb")) this.list(L, id, el, v);
      else if (el.type === "checkbox" || el.type === "radio") el.checked = !!v;
      else if (el.tagName === "CANVAS") icon(el, v && v.icon);
      else if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") { if (!(document.activeElement === el && L.pend[id] !== undefined)) el.value = v == null ? "" : typeof v === "object" ? "" : String(v).replace(/\r\n?/g, "\n"); }
      else if (el.tagName === "FIELDSET") { const g = $("legend", el); if (g) g.innerHTML = rich(v); }
      else if (typeof v !== "object") el.innerHTML = rich(String(v).replace(/&&/g, "&"));
    }
    for (const id in p.en) { const el = L.els[id]; if (el) { if ("disabled" in el) el.disabled = !p.en[id]; else { el.classList.toggle("off", !p.en[id]); $$("button,select", el).forEach((x) => { x.disabled = !p.en[id]; }); } } }
    for (const id in p.vis) { const el = L.els[id]; if (el) (el.closest("label.ck") && el.tagName === "INPUT" ? el.closest("label") : el).hidden = !p.vis[id]; }
    for (const id in p.red) L.els[id] && L.els[id].classList.add("red");
    if (p.focus && L.els[p.focus] && !(Ph.on && L.els[p.focus].matches("input,textarea"))) { const f = L.els[p.focus]; (f.matches("input,textarea,button") ? f : $("button,select", f) || f).focus(); }
  },
  popup(L, id, el, v) {
    const big = v.l !== undefined; if (big) { const n = L.lists[v.l], s = v.s; el.innerHTML = '<button type="button" class="pk" data-pk="' + esc(id) + '"' + (el.classList.contains("off") ? " disabled" : "") + '><span>' + (rich(v.x !== undefined ? v.x : s >= 0 ? n[s] : "") || "&nbsp;") + "</span><i>▾</i></button>"; return; }
    const it = v.list || []; el.innerHTML = "<select>" + it.map((x) => "<option" + (x.s ? " selected" : "") + ">" + esc(plain(x.n)) + "</option>").join("") + "</select>"; const sel = $("select", el); it.forEach((x, i) => { if (plain(x.n) !== x.n) sel.options[i].textContent = x.n; }); if (!it.some((x) => x.s)) sel.selectedIndex = -1;
  },
  list(L, id, el, v) {
    const it = v.l !== undefined ? L.lists[v.l].map((n, i) => ({ n, s: i === v.s })) : v.list || [], open = new Set($$("details[open]", el).map((d) => d.dataset.k)), top = el.scrollTop;
    const draw = (l, path) => l.map((x) => { const p = path.concat(x.n), k = JSON.stringify(p); if (x.c) { const inn = draw(x.c, p); return "<details" + (open.has(k) || / class="on"/.test(inn) ? " open" : "") + ' data-k="' + esc(k) + '"><summary>' + rich(x.n) + "</summary>" + inn + "</details>"; } return '<button type="button" data-lx="' + esc(k) + '"' + (x.s ? ' class="on"' : "") + ">" + rich(x.n) + "</button>"; }).join("");
    el.innerHTML = draw(it, []); el.scrollTop = top;
  },
  pick(L, id) {
    const v = L.v[id], n = L.lists[v.l]; if (!n) return;
    const d = this.open('<h2>Choose from the list</h2><div class="body"><input type="search" placeholder="Search" aria-label="Search"' + (Ph.on ? "" : " autofocus") + '><div class="lb tall"></div></div><footer><button type="button" class="cx">Cancel</button></footer>', "narrow", () => this.shut(d)), q = $("input", d), box = $(".lb", d);
    const draw = () => { const s = q.value.trim().toLowerCase(); let c = 0; box.innerHTML = n.map((x, i) => (!s || plain(x).toLowerCase().includes(s)) && (x.trim() || !s) && c++ < 400 ? '<button type="button" data-i="' + i + '"' + (i === v.s ? ' class="on"' : "") + ">" + (rich(x.trim()) || "<em>None</em>") + "</button>" : "").join(""); const o = $(".on", box); if (o && !s) o.scrollIntoView({ block: "center" }); };
    q.oninput = draw; draw(); (Ph.on ? d : q).focus(); q.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); const f = $("[data-i]", box); f && f.click(); } };
    d.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.i !== undefined) { const i = Number(b.dataset.i), pe = L.els[id].dataset.pe; L.v[id] = { l: v.l, s: i }; L.pend[id] = pe ? n[i] : { pick: [n[i]] }; this.popup(L, id, L.els[id], L.v[id]); if (L.hd[id]) this.fire(L, id); } this.shut(d); });
  }
};
// 20 by 20 pixel toolbar icons, stored in the sheet as ARGB hex
function icon(cv, name) {
  const h = S.icons && S.icons[name]; if (!h) { cv.hidden = true; return; } cv.hidden = false; cv.width = cv.height = 20;
  const im = new ImageData(20, 20); for (let i = 0; i < 400; i++) { const c = parseInt(h.substr(i * 8, 8), 16) >>> 0; im.data[i * 4] = c >>> 16 & 255; im.data[i * 4 + 1] = c >>> 8 & 255; im.data[i * 4 + 2] = c & 255; im.data[i * 4 + 3] = c >>> 24; } cv.getContext("2d").putImageData(im, 0, 0);
}
