/* acro.js: a stand-in for Acrobat's JavaScript API, so an MPMB sheet's own scripts can run outside Acrobat.
   Runs inside the script sandbox. The only way out is __host(json), which blocks until the page answers. */
(function (G) {
  var NUM = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
  var fields = Object.create(null), names = [], groups = null, order = [], src = [], compiled = [], pages = [], templates = {}, tplFields = {};
  var dirty = {}, saved = {}, removed = {}, added = {}, pagesDirty = false, pagesEver = false, logs = [], timers = [], tid = 0, pend = false, inCalc = false, depth = 0, focusReq = null, box = [0, 0, 612, 792];
  var V = 1, L = 2, A = 4, I = 8, R = 16, S = 32;            // value, look, action, icon, rect, settings (tooltip, submit name, list)
  function ask(o) { var r = __host(JSON.stringify(o)); return r === undefined || r === "" ? null : JSON.parse(r); }
  function log(s) { s = String(s); logs.push(s.length > 1500 ? s.slice(0, 1500) + "…" : s); if (logs.length > 200) logs.shift(); }
  function mark(f, bit) { dirty[f.name] = (dirty[f.name] || 0) | bit; saved[f.name] = (saved[f.name] || 0) | bit; }
  function hide(o, k, v) { Object.defineProperty(o, k, { value: v, writable: true, enumerable: false, configurable: true }); }

  // ---------- SpiderMonkey extras the sheet relies on ----------
  function src1(o, top) {
    if (o === undefined) return "(void 0)"; if (o === null) return "null";
    var t = typeof o;
    if (t === "string") return JSON.stringify(o).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    if (t === "number" || t === "boolean") return String(o);
    if (t === "function") return "(" + Function.prototype.toString.call(o) + ")";
    if (o instanceof RegExp) return o.toString();
    if (o instanceof Date) return "(new Date(" + o.getTime() + "))";
    if (o instanceof String || o instanceof Number || o instanceof Boolean) return src1(o.valueOf());
    if (o instanceof Error) return "(new " + (o.name || "Error") + "(" + JSON.stringify(String(o.message)) + "))";
    if (Array.isArray(o)) { var a = []; for (var i = 0; i < o.length; i++) a.push(src1(o[i])); return "[" + a.join(", ") + "]"; }
    var p = [], ks = Object.keys(o);
    for (var j = 0; j < ks.length; j++) p.push((/^[A-Za-z_$][\w$]*$/.test(ks[j]) ? ks[j] : JSON.stringify(ks[j])) + ":" + src1(o[ks[j]]));
    var s = "{" + p.join(", ") + "}";
    return top ? "(" + s + ")" : s;
  }
  hide(Object.prototype, "toSource", function () { return src1(this, true); });
  // Acrobat's engine passes "" (not undefined) for groups that did not match when replacing with a function
  var rep0 = String.prototype.replace;
  hide(String.prototype, "replace", function (a, b) { if (typeof b !== "function") return rep0.call(this, a, b); return rep0.call(this, a, function () { var x = arguments; for (var i = 1; i < x.length - 2; i++) if (x[i] === undefined) x[i] = ""; return b.apply(this, x); }); });

  // ---------- fields ----------
  function Field(d) {
    hide(this, "_", d);
    this.name = d.n; this.type = d.ty;
  }
  function eachW(f, fn) { for (var i = 0; i < f._.w.length; i++) fn(f._.w[i], i); }
  function dispOf(F) { return F & 2 ? 1 : F & 32 ? 3 : F & 4 ? 0 : 2; }
  function flagOf(F, v) { F &= ~(2 | 4 | 32); return v === 1 ? F | 2 | 4 : v === 2 ? F : v === 3 ? F | 32 | 4 : F | 4; }
  function acc(k, get, set) { Object.defineProperty(Field.prototype, k, { get: get, set: set || function () {}, enumerable: true, configurable: true }); }
  function parseDA(da) {
    var m = /\/(\S+)\s+([\d.]+)\s+Tf/.exec(da || ""), c = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg|([\d.]+)\s+g\b/.exec(da || "");
    return { font: m ? m[1] : "Helv", size: m ? Number(m[2]) : 0, color: c ? (c[4] !== undefined ? ["G", Number(c[4])] : ["RGB", Number(c[1]), Number(c[2]), Number(c[3])]) : ["G", 0] };
  }
  function look(d) { return d.lk || (d.lk = parseDA(d.da)); }
  function col(a) { return !a || !a.length ? ["T"] : a.length === 1 ? ["G", a[0]] : a.length === 3 ? ["RGB"].concat(a) : ["CMYK"].concat(a); }
  function uncol(c) { return !c || c[0] === "T" ? [] : c.slice(1); }

  acc("value", function () { var s = this._.v; return typeof s === "string" && NUM.test(s) ? Number(s) : s; }, function (x) { setVal(this, x); });
  acc("valueAsString", function () { return String(this._.v); });
  acc("defaultValue", function () { var s = this._.dv; return NUM.test(s) ? Number(s) : s; }, function (x) { this._.dv = String(x); mark(this, S); });
  acc("display", function () { return dispOf(this._.w[0] ? this._.w[0].F : 0); }, function (v) { var ch = false; eachW(this, function (w) { var n = flagOf(w.F, v); if (n !== w.F) { w.F = n; ch = true; } }); if (ch) mark(this, L); });
  acc("hidden", function () { return this.display === 1; }, function (b) { this.display = b ? 1 : 0; });
  acc("print", function () { return this.display !== 2; }, function (b) { this.display = b ? 0 : 2; });
  acc("submitName", function () { return this._.tm; }, function (x) { x = x === undefined || x === null ? "" : String(x); if (x !== this._.tm) { this._.tm = x; mark(this, S); } });
  acc("userName", function () { return this._.tu; }, function (x) { x = x === undefined || x === null ? "" : String(x); if (x !== this._.tu) { this._.tu = x; mark(this, S); } });
  acc("readonly", function () { return !!(this._.ff & 1); }, function (b) { var n = b ? this._.ff | 1 : this._.ff & ~1; if (n !== this._.ff) { this._.ff = n; mark(this, L); } });
  acc("multiline", function () { return !!(this._.ff & 4096); }, function (b) { this._.ff = b ? this._.ff | 4096 : this._.ff & ~4096; mark(this, L); });
  acc("editable", function () { return !!(this._.ff & 262144); }, function (b) { this._.ff = b ? this._.ff | 262144 : this._.ff & ~262144; mark(this, L); });
  acc("doNotScroll", function () { return !!(this._.ff & 8388608); }, function (b) { this._.ff = b ? this._.ff | 8388608 : this._.ff & ~8388608; mark(this, L); });
  acc("doNotSpellCheck", function () { return !!(this._.ff & 4194304); });
  acc("richText", function () { return !!(this._.ff & 33554432); }, function (b) { this._.ff = b ? this._.ff | 33554432 : this._.ff & ~33554432; mark(this, L); });
  acc("richValue", function () { return this._.rv || (this._.v === "" ? [] : [{ text: this._.v }]); }, function (sp) {
    if (!sp || !sp.length) { this._.rv = null; if (typeof sp === "string") { this._.v = ""; mark(this, V); } return; }
    this._.rv = sp; var t = ""; for (var i = 0; i < sp.length; i++) t += sp[i].text; if (t.replace(/\r\n?/g, "\n") !== this._.v.replace(/\r\n?/g, "\n")) { this._.v = t; mark(this, V); }
  });
  acc("textSize", function () { return look(this._).size; }, function (x) { x = Number(x); if (look(this._).size !== x) { this._.lk.size = x; mark(this, L); } });
  acc("textFont", function () { return look(this._).font; }, function (x) { if (x && look(this._).font !== x) { this._.lk.font = String(x); mark(this, L); } });
  acc("textColor", function () { return look(this._).color; }, function (x) { if (x && String(look(this._).color) !== String(x)) { this._.lk.color = x; mark(this, L); } });
  acc("fillColor", function () { return col(this._.w[0] && this._.w[0].bg); }, function (c) { var u = uncol(c), ch = false; eachW(this, function (w) { if (String(w.bg || []) !== String(u)) { w.bg = u; ch = true; } }); if (ch) mark(this, L); });
  acc("strokeColor", function () { return col(this._.w[0] && this._.w[0].bc); }, function (c) { var u = uncol(c), ch = false; eachW(this, function (w) { if (String(w.bc || []) !== String(u)) { w.bc = u; ch = true; } }); if (ch) mark(this, L); });
  acc("alignment", function () { return ["left", "center", "right"][this._.q || 0]; }, function (x) { this._.q = Math.max(0, ["left", "center", "right"].indexOf(x)); mark(this, L); });
  acc("page", function () { var w = this._.w; if (w.length === 1) return w[0].p; return w.map(function (x) { return x.p; }); });
  acc("rect", function () { var r = this._.w[0] ? this._.w[0].r : [0, 0, 0, 0], h = box[3]; return [r[0], r[3], r[2], r[1]]; }, function (r) { if (this._.w[0]) { this._.w[0].r = [r[0], r[3], r[2], r[1]]; mark(this, R); } });
  acc("numItems", function () { return (this._.op || []).length; });
  acc("exportValues", function () { return [this._.w[0] ? this._.w[0].on : "Yes"]; });
  acc("calcOrderIndex", function () { return order.indexOf(this.name); }, function (x) { var i = order.indexOf(this.name); if (i >= 0) order.splice(i, 1); order.splice(Math.max(0, x), 0, this.name); });
  acc("currentValueIndices", function () { var o = this._.op || [], v = this._.v; for (var i = 0; i < o.length; i++) if ((typeof o[i] === "string" ? o[i] : o[i][1]) === v) return i; return -1; },
    function (i) { var o = this._.op || []; if (Array.isArray(i)) i = i[0]; if (o[i] !== undefined) setVal(this, typeof o[i] === "string" ? o[i] : o[i][1]); });
  var FP = Field.prototype;
  FP.setItems = function (a) {
    var o = []; for (var i = 0; i < a.length; i++) o.push(Array.isArray(a[i]) ? [String(a[i][0]), String(a[i][1])] : String(a[i]));
    this._.op = o; mark(this, S);
    if (this.type === "combobox" && !(this._.ff & 262144)) { if (this.currentValueIndices < 0) { this._.v = o.length ? (typeof o[0] === "string" ? o[0] : o[0][1]) : ""; mark(this, V); } }
    else if (this.type === "combobox" && this._.v !== "" && this.currentValueIndices < 0) { /* an editable box keeps typed text */ }
  };
  FP.clearItems = function () { this._.op = []; mark(this, S); };
  FP.insertItemAt = function (n, e, i) { var o = this._.op || (this._.op = []); o.splice(i === undefined ? 0 : i < 0 ? o.length : i, 0, e === undefined ? String(n) : [String(n), String(e)]); mark(this, S); };
  FP.deleteItemAt = function (i) { (this._.op || []).splice(i, 1); mark(this, S); };
  FP.getItemAt = function (i, bExp) { var o = (this._.op || [])[i]; return o === undefined ? "" : typeof o === "string" ? o : bExp === false ? o[0] : o[1]; };
  FP.isBoxChecked = function () { return this._.v !== "Off" && this._.v !== "" ? 1 : 0; };
  FP.isDefaultChecked = function () { return this._.dv !== "Off" && this._.dv !== "" ? 1 : 0; };
  FP.checkThisBox = function (i, b) { var on = this._.w[0] && this._.w[0].on || "Yes", v = b === false || b === 0 ? "Off" : on; if (v !== this._.v) { this._.v = v; mark(this, V); pend = true; } };
  FP.defaultIsChecked = function (i, b) { this._.dv = b === false ? "Off" : this._.w[0].on || "Yes"; };
  FP.getArray = function () { return [this]; };
  FP.setFocus = function () { focusReq = this.name; };
  FP.setAction = function (t, s) {
    var k = { Calculate: "C", Validate: "V", Format: "F", Keystroke: "K", OnBlur: "Bl", OnFocus: "Fo", MouseUp: "U", MouseDown: "D", MouseEnter: "E", MouseExit: "X" }[t]; if (!k) return;
    s = String(s || ""); this._.a[k] = s.trim() ? srcIdx(s) : -1; (this._.ax || (this._.ax = {}))[k] = s; mark(this, A);
    if (k === "C" && s.trim() && order.indexOf(this.name) < 0) order.push(this.name);
  };
  FP.setLock = function () {}; FP.signatureInfo = function () { return {}; };
  FP.buttonGetIcon = function () { var w = this._.w[0]; return w ? { ic: w.ic, ap: w.ap, img: w.img, name: this.name, from: this.name } : null; };
  FP.buttonSetIcon = function (o) { if (!o) return; eachW(this, function (w) { w.ic = o.ic; w.ap = o.ap; w.img = o.img; w.icf = o.from; }); mark(this, I); };
  FP.buttonImportIcon = function () { var r = ask({ t: "image" }); if (!r || !r.id) return -1; eachW(this, function (w) { w.img = r.id; w.icf = ""; w.ic = w.ap = undefined; }); mark(this, I); return 0; };
  FP.buttonGetCaption = function () { return this._.w[0] && this._.w[0].ca || ""; };
  FP.buttonSetCaption = function (s) { eachW(this, function (w) { w.ca = String(s); }); mark(this, L); };
  FP.toString = function () { return "[object Field]"; };
  hide(FP, "toSource", function () { return '({field:"' + this.name + '"})'; });

  function srcIdx(s) { var i = src.indexOf(s); if (i < 0) { i = src.length; src.push(s); } return i; }
  function runSrc(i, ev, where) {
    var fn = compiled[i], prev = G.event;
    G.event = ev;
    try { if (!fn) fn = compiled[i] = (0, eval)("(function(){" + src[i] + "\n})"); fn.call(G); }
    catch (e) { if (e && e.__stop) throw e; log((where || "script") + ": " + e + (e && e.stack ? "\n" + e.stack : "")); ev.failed = true; }
    finally { G.event = prev; }
  }
  function mkEvent(f, nm, val, x) {
    var ev = { target: f, targetName: f ? f.name : "", name: nm, type: "Field", source: null, value: val, rc: true, change: "", changeEx: "", willCommit: false, modifier: false, shift: false, selStart: 0, selEnd: 0, commitKey: 0, fieldFull: false, richValue: [], richChange: [] };
    if (x) for (var k in x) ev[k] = x[k]; return ev;
  }
  function has(f, k) { var i = f._.a[k]; return i !== undefined && i >= 0; }
  function setVal(f, x) {
    x = x === undefined || x === null ? "" : typeof x === "string" ? x : String(x);
    var d = f._;
    if (f.type === "checkbox" || f.type === "radiobutton") { if (x === "") x = "Off"; }
    if (x !== d.v && !d.busy && has(f, "V")) {
      d.busy = true;
      try { var ev = mkEvent(f, "Validate", x, { willCommit: true }); runSrc(d.a.V, ev, f.name + " (validate)"); if (ev.rc === false) return false; x = ev.value === undefined || ev.value === null ? "" : String(ev.value); }
      finally { d.busy = false; }
    }
    if (x !== d.v) { d.v = x; d.rv = null; if (!inCalc) pend = true; }
    mark(f, V); return true;
  }
  function fmt(f) {
    var d = f._;
    if (!has(f, "F")) { if (f.type === "combobox" && d.op) for (var i = 0; i < d.op.length; i++) if (typeof d.op[i] !== "string" && d.op[i][1] === d.v) return d.op[i][0]; return d.v; }
    var ev = mkEvent(f, "Format", d.v, { willCommit: true }); runSrc(d.a.F, ev, f.name + " (format)");
    return ev.failed || ev.value === undefined || ev.value === null ? d.v : String(ev.value);
  }
  function calcNow() {
    if (inCalc) return; inCalc = true; pend = false;
    try {
      var list = order.slice();
      for (var i = 0; i < list.length; i++) {
        var f = fields[list[i]]; if (!f || !has(f, "C")) continue;
        var ev = mkEvent(f, "Calculate", f.value); runSrc(f._.a.C, ev, f.name + " (calculate)");
        if (ev.rc === false || ev.failed) continue;
        var s = ev.value === undefined || ev.value === null ? "" : String(ev.value);
        if (s !== f._.v) setVal(f, s);
      }
    } finally { inCalc = false; }
  }

  // ---------- document ----------
  function buildGroups() { groups = Object.create(null); for (var i = 0; i < names.length; i++) { var p = names[i].split("."); for (var j = 1; j < p.length; j++) { var g = p.slice(0, j).join("."); (groups[g] || (groups[g] = [])).push(names[i]); } } }
  function Group(n) { this.name = n; this.type = undefined; }
  ["display", "readonly", "textColor", "fillColor", "strokeColor", "textSize", "textFont", "value", "userName", "submitName", "hidden", "print", "defaultValue", "multiline", "rect", "page"].forEach(function (k) {
    Object.defineProperty(Group.prototype, k, { get: function () { var a = this.getArray(); return a.length ? a[0][k] : undefined; }, set: function (v) { this.getArray().forEach(function (f) { f[k] = v; }); }, enumerable: true });
  });
  Group.prototype.getArray = function () { return (groups[this.name] || []).filter(function (n) { return fields[n]; }).map(function (n) { return fields[n]; }); };
  Group.prototype.setFocus = function () {};
  var groupObj = Object.create(null);
  function getField(n) {
    n = String(n); var f = fields[n]; if (f) return f;
    if (n.indexOf("..") >= 0) return getField(n.replace(/\.{2,}/g, "."));   // Acrobat ignores empty name parts
    if (!groups) buildGroups();
    if (groups[n]) { if ((groups[n] = groups[n].filter(function (x) { return fields[x]; })).length) return groupObj[n] || (groupObj[n] = new Group(n)); }
    var m = /^(.*)\.(\d+)$/.exec(n);
    if (m && (f = fields[m[1]]) && f._.w[m[2]]) {
      var i = Number(m[2]), W = Object.create(f), w = f._.w[i];
      Object.defineProperty(W, "page", { get: function () { return w.p; } });
      Object.defineProperty(W, "rect", { get: function () { return [w.r[0], w.r[3], w.r[2], w.r[1]]; }, set: function (r) { w.r = [r[0], r[3], r[2], r[1]]; mark(f, R); } });
      Object.defineProperty(W, "display", { get: function () { return dispOf(w.F); }, set: function (v) { w.F = flagOf(w.F, v); mark(f, L); } });
      W.setFocus = function () { focusReq = f.name; };
      return W;
    }
    return null;
  }
  function addField(d) { var f = new Field(d); fields[d.n] = f; names.push(d.n); groups = null; return f; }
  function dropField(n) { if (!fields[n]) return; delete fields[n]; names.splice(names.indexOf(n), 1); var i = order.indexOf(n); if (i >= 0) order.splice(i, 1); groups = null; delete dirty[n]; delete saved[n]; if (added[n]) delete added[n]; else removed[n] = 1; goneNow.push(n); }
  var goneNow = [];
  function shiftPages(from, by) { for (var i = 0; i < names.length; i++) { var w = fields[names[i]]._.w; for (var j = 0; j < w.length; j++) if (w[j].p >= from) w[j].p += by; } }
  function spawn(tn, at, rename) {
    if (at === undefined) at = pages.length; at = Math.max(0, Math.min(at, pages.length));
    shiftPages(at, 1);
    var pre = rename ? "P" + at + "." + tn + "." : "", uid = "s" + (++spawnId) + "_" + tn;
    pages.splice(at, 0, { t: tn, pre: pre, id: uid }); pagesDirty = pagesEver = true;
    var list = tplFields[tn] || [], nOrd = [];
    list.forEach(function (n) {
      var f = fields[n]; if (!f) return;
      if (!rename) { eachWt(f, tn, function (w, i) { var c = JSON.parse(JSON.stringify(w)); c.p = at; c.sp = uid; c.of = i; f._.w.push(c); }); mark(f, L); }
      else {
        var d = f._, nd = { n: pre + n, ty: d.ty, ff: d.ff, v: d.v, dv: d.dv, tu: d.tu, tm: d.tm, da: d.da, q: d.q, ml: d.ml, op: d.op ? JSON.parse(JSON.stringify(d.op)) : undefined, a: {}, rt: d.rt, w: [] };
        for (var k in d.a) nd.a[k] = d.a[k]; if (d.lk) nd.lk = JSON.parse(JSON.stringify(d.lk));
        eachWt(f, tn, function (w, i) { var c = JSON.parse(JSON.stringify(w)); c.p = at; c.sp = uid; c.of = i; nd.w.push(c); });
        if (fields[nd.n]) dropField(nd.n);
        var nf = addField(nd); added[nd.n] = n; mark(nf, V | L);
      }
    });
    if (rename) { order.slice().forEach(function (n) { if (list.indexOf(n) >= 0 && fields[pre + n]) nOrd.push(pre + n); }); order = order.filter(function (n) { return nOrd.indexOf(n) < 0; }).concat(nOrd); }
    return null;
  }
  var spawnId = 0;
  function eachWt(f, tn, fn) { eachW(f, function (w, i) { if (w.p === -1 && w.t === tn) fn(w, i); }); }
  function deletePages(a, b) {
    var s = 0, e; if (a && typeof a === "object") { s = a.nStart || 0; e = a.nEnd === undefined ? s : a.nEnd; } else { s = a || 0; e = b === undefined ? s : b; }
    if (s < 0) throw new Error("RangeError: Invalid argument value.");
    for (var p = e; p >= s; p--) {
      names.slice().forEach(function (n) { var f = fields[n], w = f._.w, k = w.filter(function (x) { return x.p !== p; }); if (k.length !== w.length) { if (!k.length) dropField(n); else { f._.w = k; mark(f, L); } } });
      pages.splice(p, 1); shiftPages(p + 1, -1);
    }
    pagesDirty = pagesEver = true;
  }
  function Template(n) { this.name = n; this.hidden = true; }
  Template.prototype.spawn = function (p, r) { if (p && typeof p === "object") { r = p.bRename; p = p.nPage; } return spawn(this.name, p, r !== false); };

  function doc(D) {
    G.getField = getField;
    G.getNthFieldName = function (i) { return names[i]; };
    Object.defineProperty(G, "numFields", { get: function () { return names.length; }, configurable: true });
    Object.defineProperty(G, "numPages", { get: function () { return pages.length; }, configurable: true });
    Object.defineProperty(G, "templates", { get: function () { return Object.keys(templates).map(function (k) { return templates[k]; }); }, configurable: true });
    G.pageNum = 0; G.dirty = false; G.calculate = true; G.delay = false; G.path = "/sheet.pdf"; G.documentFileName = "sheet.pdf"; G.external = false; G.pane = "none"; G.zoom = 100; G.URL = ""; G.hostContainer = null; G.layout = "SinglePage"; G.security = {}; G.securityHandler = null;
    G.info = {}; ["Title", "Author", "Subject", "Keywords", "SheetVersion", "SheetType", "SheetVersionType", "SheetVersionBuild", "SpellsOnly", "AdvLogOnly"].forEach(function (k) { G.info[k] = ""; });
    for (var k in D.info) G.info[k] = D.info[k];
    G.getTemplate = function (n) { return templates[n] || null; };
    G.deletePages = deletePages;
    G.removeField = function (n) { if (fields[n]) return dropField(n); if (!groups) buildGroups(); (groups[n] || []).slice().forEach(dropField); };
    G.addField = function () { throw new Error("Adding new fields is not supported here."); };
    G.resetForm = function (a) {
      var l = []; if (!groups) buildGroups();
      if (!a) l = names.slice(); else (Array.isArray(a) ? a : [a]).forEach(function (n) { if (fields[n]) l.push(n); else if (groups[n]) l = l.concat(groups[n]); });
      l.forEach(function (n) { var f = fields[n]; if (f && f.type !== "button" && f._.v !== f._.dv) { f._.v = f._.dv; f._.rv = null; delete f.valueCalculated; mark(f, V); } }); pend = true;
    };
    G.calculateNow = function () { if (depth && !inCalc) calcNow(); };
    G.closeDoc = function () {}; G.addScript = function () {}; G.removeScript = function () {}; G.bringToFront = function () {}; G.saveAs = function () { ask({ t: "export" }); };
    G.getPageBox = function () { return [box[0], box[3], box[2], box[1]]; }; G.getPageRotation = function () { return 0; };
    G.getPrintParams = function () { return { constants: { interactionLevel: {}, flagValues: {}, handling: {}, duplexTypes: {} }, pageHandling: 0, flags: 0 }; };
    G.print = function () { alert2("To print, export the PDF and print it from your PDF reader.", "Print"); };
    G.extractPages = G.insertPages = G.importDataObject = function () {};
    G.exportDataObject = function (o) { alert2("The attachment “" + (o && o.cName) + "” can be opened from the original PDF in Acrobat.", "Attachment"); };
    G.exportAsXFDFStr = function (o) { return xfdf(o); };
    G.exportAsXFDF = function (o) { ask({ t: "savetext", name: "character.xfdf", text: xfdf(o) }); };
    G.importAnXFDF = function () { var r = ask({ t: "file", accept: ".xfdf,.xml" }); if (r && r.text) inXfdf(r.text); };
    G.importAnFDF = G.importAnXFDF;
    G.syncAnnotScan = function () {}; G.getAnnots = function () { return null; };
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function xfdf(o) {
    o = o || {}; var l = []; if (!groups) buildGroups();
    if (o.aFields) (Array.isArray(o.aFields) ? o.aFields : [o.aFields]).forEach(function (n) { if (fields[n]) l.push(n); else if (groups[n]) l = l.concat(groups[n]); }); else l = names;
    return '<?xml version="1.0" encoding="UTF-8"?>\n<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve"><fields>' + l.map(function (n) { var f = fields[n]; return f.type === "button" || (!o.bAllFields && f._.v === "") ? "" : '<field name="' + esc(n) + '"><value>' + esc(f._.v) + "</value></field>"; }).join("") + "</fields></xfdf>";
  }
  function inXfdf(t) {
    var un = function (s) { return s.replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }).replace(/&#(\d+);/g, function (m, h) { return String.fromCharCode(Number(h)); }).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&"); };
    var stack = [], re = /<field\s+name="([^"]*)"\s*(\/?)>|<\/field>|<value(?:-richtext)?>([\s\S]*?)<\/value(?:-richtext)?>/g, m;
    while ((m = re.exec(t))) { if (m[0] === "</field>") stack.pop(); else if (m[1] !== undefined) { if (!m[2]) stack.push(un(m[1])); } else { var f = fields[stack.join(".")]; if (f) setVal(f, un(m[3].replace(/<[^>]+>/g, ""))); } }
  }

  // ---------- app, dialogs, menus ----------
  function alert2(msg, title) { return app.alert({ cMsg: msg, cTitle: title || "Character sheet", nIcon: 3 }); }
  var app = {
    viewerVersion: "24.005", viewerType: "Reader", viewerVariation: "Reader", platform: "WIN", language: "ENU", calculate: true, runtimeHighlight: true, runtimeHighlightColor: ["RGB", 0.8, 0.85, 1], toolbar: {}, plugIns: [], formsVersion: 24, focusRect: true, fs: {}, constants: {},
    monitors: { primary: function () { return [{ rect: [0, 0, 1920, 1080], workRect: [0, 0, 1920, 1040] }]; } },
    thermometer: { value: 0, duration: 100, text: undefined, cancelled: false, begin: function () {}, end: function () { this.text = undefined; } },
    alert: function (m, icon, type, title) {
      var o = m && typeof m === "object" ? m : { cMsg: m, nIcon: icon, nType: type, cTitle: title };
      var r = ask({ t: "alert", msg: String(o.cMsg), title: o.cTitle || "Character sheet", icon: o.nIcon || 0, type: o.nType || 0, check: o.oCheckbox ? { label: o.oCheckbox.cMsg || "Do not show this message again", on: !!o.oCheckbox.bInitialValue } : null }) || { b: 1 };
      if (o.oCheckbox) o.oCheckbox.bAfterValue = !!r.check;
      return r.b;
    },
    beep: function () {},
    launchURL: function (u) { ask({ t: "url", url: String(u) }); },
    setTimeOut: function (c, ms) { var t = { id: ++tid, code: c, ms: ms || 0 }; timers.push(t); return t; },
    clearTimeOut: function (t) { if (t) timers = timers.filter(function (x) { return x.id !== t.id; }); },
    setInterval: function () { return {}; }, clearInterval: function () {},
    addToolButton: function (o) { tools[o.cName] = { name: o.cName, label: o.cLabel || o.cName, tip: o.cTooltext || "", exec: o.cExec, icon: o.oIcon && o.oIcon.name, pos: o.nPos, marked: o.cMarked }; },
    removeToolButton: function (o) { delete tools[o && o.cName || o]; },
    addMenuItem: function () {}, addSubMenu: function () {}, hideMenuItem: function () {}, listMenuItems: function () { return []; },
    execMenuItem: function (n) { if (n === "SaveAs" || n === "Save") ask({ t: "export" }); },
    openDoc: function () { throw new Error("Opening a second sheet is not supported here. Open the older PDF on its own instead."); },
    trustedFunction: function (f) { return f; }, beginPriv: function () {}, endPriv: function () {},
    response: function (q, t, d) { if (q && typeof q === "object") { t = q.cTitle; d = q.cDefault; q = q.cQuestion; } var r = ask({ t: "response", q: String(q || ""), title: t || "", dflt: d || "" }); return r ? r.v : null; },
    browseForDoc: function () { return null; }, newDoc: function () { throw new Error("Not supported here."); },
    popUpMenuEx: function () {
      var ids = [];
      function it(o) { if (typeof o === "string") o = { cName: o }; var id = ids.length; ids.push(o.cReturn === undefined || o.cReturn === null ? o.cName : o.cReturn); var sub = o.oSubMenu; return { id: id, n: String(o.cName), m: !!o.bMarked, d: o.bEnabled === false, s: sub ? (Array.isArray(sub) ? sub : [sub]).map(it) : null }; }
      var list = Array.prototype.slice.call(arguments).filter(Boolean).map(it), r = ask({ t: "menu", items: list });
      return r && r.id !== undefined && r.id !== null ? ids[r.id] : null;
    },
    popUpMenu: function () { var a = Array.prototype.slice.call(arguments), r = ask({ t: "menu", items: a.flat(3).map(function (x, i) { return { id: i, n: String(x) }; }) }); return r && r.id != null ? a.flat(3)[r.id] : null; },
    execDialog: function (o) { return dialog(o); }
  };
  var tools = {};
  G.app = app;

  function clean(e, out) {
    // copy only plain data out of a dialog element
    var o = {}; for (var k in e) { var v = e[k]; if (k !== "elements" && typeof v !== "function" && typeof v !== "object") o[k] = v; }
    if (e.elements) o.elements = e.elements.filter(Boolean).map(function (x) { return clean(x, out); });
    out.push(o); return o;
  }
  function dialog(def) {
    var els = [], tree = clean(def.description, els); els.forEach(function (e) { if (e.item_id !== undefined && typeof def[e.item_id] === "function") e.h = 1; });
    var st = {}, en = {}, vis = {}, col = {}, done = null, foc = null, touched = {}, nauto = 0, pe = {}, pl = {};
    els.forEach(function (e) { var id = e.item_id; if (e.type === "ok" || e.type === "ok_cancel" || e.type === "ok_cancel_other" || e.type === "ok_other") return; if (id === undefined && /edit_text|check_box|radio|popup|list_box/.test(e.type)) id = e.item_id = "~" + (nauto++); if (id !== undefined) { if (e.type === "check_box" || e.type === "radio") st[id] = false; else if (e.type === "edit_text") { st[id] = ""; if (e.PopupEdit) pe[id] = 1; } else if (/popup|list_box/.test(e.type)) st[id] = {}; } });
    function isList(v) { return v && typeof v === "object" && typeof v.read !== "function" && !v.ic && !v.ap; }
    function cp(v) { if (!isList(v)) return v; var o = {}; for (var k in v) o[k] = cp(v[k]); return o; }
    function lst(v) { return Object.keys(v).map(function (k) { return isList(v[k]) ? { n: k, c: lst(v[k]) } : { n: k, s: v[k] > 0 }; }); }
    var lt = {}, ln = 0, newL = {};
    function wire(id) {
      var v = st[id];
      if (pe[id] && pl[id]) { var pk = Object.keys(pl[id]), key0 = pk.join("\u0001"), l0 = lt[key0]; if (l0 === undefined) { l0 = lt[key0] = ++ln; newL[l0] = pk; } return { l: l0, s: pk.indexOf(v), x: String(v) }; }
      if (isList(v)) {
        var ks = Object.keys(v); if (ks.length < 25) return { list: lst(v) };
        var flat = true, sel = -1; for (var i = 0; i < ks.length; i++) { if (isList(v[ks[i]])) { flat = false; break; } if (v[ks[i]] > 0 && sel < 0) sel = i; } if (!flat) return { list: lst(v) };
        var key = ks.join("\u0001"), li = lt[key]; if (li === undefined) { li = lt[key] = ++ln; newL[li] = ks; } return { l: li, s: sel };
      } if (v && typeof v === "object") return { icon: v.name || v.from || "" }; return typeof v === "string" ? v : v; }
    var dlg = {
      load: function (o) { for (var k in o) { if (o[k] === undefined) continue; if (pe[k] && isList(o[k])) { pl[k] = o[k]; st[k] = ""; for (var j in o[k]) if (o[k][j] > 0) { st[k] = j; break; } } else st[k] = cp(o[k]); touched[k] = 1; } },
      store: function () { var o = {}; for (var k in st) o[k] = cp(st[k]); return o; },
      enable: function (o) { for (var k in o) { en[k] = !!o[k]; touched[k] = 1; } },
      visible: function (o) { for (var k in o) { vis[k] = !!o[k]; touched[k] = 1; } },
      end: function (r) { done = r === undefined ? "ok" : r; },
      focus: function (id) { foc = id; },
      setForeColorRed: function (id) { col[id] = 1; touched[id] = 1; },
      insertEntryInList: function (o) { for (var k in o) { if (!isList(st[k])) st[k] = {}; for (var j in o[k]) st[k][j] = cp(o[k][j]); touched[k] = 1; } },
      removeAllEntriesFromList: function (id) { st[id] = {}; touched[id] = 1; }
    };
    function patch() { var p = { v: {}, en: {}, vis: {}, red: {}, focus: foc }; for (var k in touched) { if (k in st) p.v[k] = wire(k); if (k in en) p.en[k] = en[k]; if (k in vis) p.vis[k] = vis[k]; if (col[k]) p.red[k] = 1; } touched = {}; foc = null; p.lists = newL; newL = {}; return p; }
    function call(k) { if (typeof def[k] === "function") { try { return def[k](dlg); } catch (e) { if (e && e.__stop) throw e; log("dialog " + k + ": " + e + "\n" + (e && e.stack)); } } }
    call("initialize");
    var grp = {}; els.forEach(function (e) { if (e.type === "radio") { var g = e.group_id || "0"; (grp[g] || (grp[g] = [])).push(e.item_id); } });
    for (var gk in grp) if (!grp[gk].some(function (i) { return st[i]; })) { st[grp[gk][0]] = true; touched[grp[gk][0]] = 1; }   // as in Acrobat, a group starts on its first option
    if (done === null) {
      var first = true;
      while (done === null) {
        var r = ask(first ? { t: "dialog", tree: tree, p: patch() } : { t: "dialogmore", p: patch() }); first = false;
        if (!r) { done = "cancel"; break; }
        // take over what the person changed
        if (r.v) for (var id in r.v) { var nv = r.v[id]; if (nv && typeof nv === "object" && nv.pick) pickIn(st, id, nv.pick, nv.off); else st[id] = nv; }
        if (r.id === "ok") { if (typeof def.validate === "function" && call("validate") === false) continue; call("ok"); call("commit"); if (done === null) done = "ok"; }
        else if (r.id === "cancel") { if (typeof def.cancel === "function") call("cancel"); done = "cancel"; }
        else if (r.id === "other") { if (typeof def.other === "function") call("other"); else done = "other"; }
        else if (r.id !== undefined && r.id !== null && typeof def[r.id] === "function") call(r.id);
        if (done === "ok" && r.id !== "ok" && !r.id) call("commit");
      }
      ask({ t: "dialogend" });
    }
    if (typeof def.destroy === "function") call("destroy");
    return done === "cancel" || done === "other" || done === "ok" ? done : done;
  }
  function pickIn(st, id, path, off) {
    // one selected entry per list, as in Acrobat; sign carries the selection
    var root = st[id];
    (function clr(o) { for (var k in o) { if (o[k] && typeof o[k] === "object") clr(o[k]); else o[k] = -Math.abs(o[k] || 1); } })(root);
    if (off) return;
    var o = root; for (var i = 0; i < path.length - 1; i++) o = o[path[i]]; var l = path[path.length - 1]; if (o && l in o && typeof o[l] !== "object") o[l] = Math.abs(o[l] || 1);
  }

  // ---------- other globals ----------
  G.console = { println: function (s) { log(s); }, show: function () {}, hide: function () {}, clear: function () {} };
  G.display = { visible: 0, hidden: 1, noPrint: 2, noView: 3 };
  G.color = { transparent: ["T"], black: ["G", 0], white: ["G", 1], red: ["RGB", 1, 0, 0], green: ["RGB", 0, 1, 0], blue: ["RGB", 0, 0, 1], cyan: ["CMYK", 1, 0, 0, 0], magenta: ["CMYK", 0, 1, 0, 0], yellow: ["CMYK", 0, 0, 1, 0], dkGray: ["G", 0.25], gray: ["G", 0.5], ltGray: ["G", 0.75], equal: function (a, b) { return String(a) === String(b); }, convert: function (c, s) { return c; } };
  G.font = { Times: "Times-Roman", TimesB: "Times-Bold", Helv: "Helvetica", HelvB: "Helvetica-Bold", Cour: "Courier", CourB: "Courier-Bold", Symbol: "Symbol", ZapfD: "ZapfDingbats", KaGo: "KaGo", KaMi: "KaMi" };
  G.border = { s: "solid", d: "dashed", b: "beveled", i: "inset", u: "underline" }; G.style = { ch: "check", cr: "cross", di: "diamond", ci: "circle", st: "star", sq: "square" }; G.highlight = { n: "none", i: "invert", p: "push", o: "outline" };
  G.position = { textOnly: 0, iconOnly: 1, iconTextV: 2, textIconV: 3, iconTextH: 4, textIconH: 5, overlay: 6 }; G.scaleHow = { proportional: 0, anamorphic: 1 }; G.scaleWhen = { always: 0, never: 1, tooBig: 2, tooSmall: 3 }; G.zoomtype = {}; G.identity = { name: "", loginName: "", corporation: "", email: "" }; G.global = {}; G.security = {};
  var MON = "January February March April May June July August September October November December".split(" "), DAY = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
  function p2(n) { return ("0" + n).slice(-2); }
  function printd(f, d) {
    if (typeof f === "number") f = ["D:yyyymmddHHMMss", "yyyy.mm.dd HH:MM:ss", "m/d/yy h:MM:ss tt"][f] || "yyyy.mm.dd";
    var h = d.getHours();
    return f.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|HH|H|hh|h|MM|M|ss|s|tt|t/g, function (k) {
      switch (k) { case "yyyy": return d.getFullYear(); case "yy": return p2(d.getFullYear() % 100); case "mmmm": return MON[d.getMonth()]; case "mmm": return MON[d.getMonth()].slice(0, 3); case "mm": return p2(d.getMonth() + 1); case "m": return d.getMonth() + 1; case "dddd": return DAY[d.getDay()]; case "ddd": return DAY[d.getDay()].slice(0, 3); case "dd": return p2(d.getDate()); case "d": return d.getDate(); case "HH": return p2(h); case "H": return h; case "hh": return p2(h % 12 || 12); case "h": return h % 12 || 12; case "MM": return p2(d.getMinutes()); case "M": return d.getMinutes(); case "ss": return p2(d.getSeconds()); case "s": return d.getSeconds(); case "tt": return h < 12 ? "am" : "pm"; case "t": return h < 12 ? "a" : "p"; } return k; });
  }
  function scand(f, s) {
    s = String(s); if (!s) return new Date();
    var n = s.match(/\d+/g) || [], w = (s.match(/[A-Za-z]{3,}/) || [""])[0].slice(0, 3).toLowerCase(), mi = w ? MON.map(function (x) { return x.slice(0, 3).toLowerCase(); }).indexOf(w) : -1, o = f.match(/y+|m+|d+/gi) || [], y, m = mi >= 0 ? mi : undefined, d = 1, i = 0;
    o.forEach(function (k) { var c = k[0].toLowerCase(); if (c === "m" && k.length > 2 && mi >= 0) return; var v = Number(n[i++]); if (isNaN(v)) return; if (c === "y") y = v < 100 ? 2000 + v : v; else if (c === "m") { if (m === undefined) m = v - 1; } else if (k.length < 3) d = v; });
    if (y === undefined) y = new Date().getFullYear(); if (m === undefined || m < 0 || m > 11 || d < 1 || d > 31) return null;
    return new Date(y, m, d);
  }
  G.util = { printd: printd, scand: scand, printf: function (f) {
      var a = arguments, i = 1;
      return String(f).replace(/%(,[0-3])?([+ 0#]*)(\d+)?(?:\.(\d+))?([dfsx%])/g, function (m, sep, fl, wd, pr, t) {
        if (t === "%") return "%"; var v = a[i++], s;
        if (t === "s") s = String(v); else if (t === "x") s = Number(v).toString(16);
        else {
          v = Number(v); s = Math.abs(t === "d" ? Math.trunc(v) : v).toFixed(t === "d" ? 0 : pr === undefined ? 6 : Number(pr));
          var k = sep ? Number(sep[1]) : 1, p = s.split("."); if (k === 0 || k === 2) p[0] = p[0].replace(/\B(?=(\d{3})+$)/g, k === 0 ? "," : "."); s = p.join(k >= 2 ? "," : ".");
          s = (v < 0 ? "-" : fl.indexOf("+") >= 0 ? "+" : fl.indexOf(" ") >= 0 ? " " : "") + s;
        }
        while (wd && s.length < Number(wd)) s = (fl.indexOf("0") >= 0 ? "0" : " ") + s; return s;
      });
    }, printx: function (f, s) { return s; },
    iconStreamFromIcon: function (i) { return i; }, stringFromStream: function (s) { return s && s.text !== undefined ? s.text : String(s); }, streamFromString: function (s) { return { text: s, read: function () { return ""; } }; },
    readFileIntoStream: function () { var r = ask({ t: "file", accept: ".js,.txt" }); if (!r || r.text === undefined) return null; lastFile = r.name; return { text: r.text, name: r.name, read: function () { return ""; } }; } };
  var lastFile = "";
  G.AFRange_Validate = function (g, lo, l, hi) { var v = Number(event.value); if (event.value === "") return; if ((g && v < lo) || (l && v > hi)) { alert2("Enter a number " + (g && l ? "from " + lo + " to " + hi : g ? "of at least " + lo : "of at most " + hi) + ".", "Value out of range"); event.rc = false; } };
  G.AFDate_Format = function (n) { if (!event.value) return; var fs = ["m/d", "m/d/yy", "mm/dd/yy", "mm/yy", "d-mmm", "d-mmm-yy", "dd-mmm-yy", "yy-mm-dd", "mmm-yy", "mmmm-yy", "mmm d, yyyy", "mmmm d, yyyy", "m/d/yy h:MM tt", "m/d/yy HH:MM"], d = scand(fs[n], event.value); if (d) event.value = printd(fs[n], d); };
  G.AFNumber_Format = function (nDec, sep, neg, cur, str, pre) {
    var s = String(event.value).trim(); if (s === "") return; s = s.replace(/[^\d.,eE+-]/g, ""); if (sep >= 2 && sep <= 3 && s.indexOf(".") < 0) s = s.replace(",", "."); else s = s.indexOf(".") < 0 && /^[^,]*,\d+$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
    var v = Number(s); if (isNaN(v)) { event.value = ""; return; }
    var r = Math.abs(v).toFixed(Math.max(0, nDec)), p = r.split("."); if (sep === 0 || sep === 2 || sep === 4) p[0] = p[0].replace(/\B(?=(\d{3})+$)/g, sep === 0 ? "," : sep === 2 ? "." : "'");
    event.value = (v < 0 && Number(r) !== 0 ? "-" : "") + (pre ? str : "") + p.join(sep === 2 || sep === 3 ? "," : ".") + (pre ? "" : str || "");
  };
  G.AFNumber_Keystroke = G.AFDate_Keystroke = G.AFSpecial_Format = G.AFSpecial_Keystroke = function () {};
  G.Collab = {}; G.SOAP = {}; G.spell = {}; G.Net = {}; G.event = mkEvent(null, "Open", ""); G.event.type = "Doc";

  // ---------- bookmarks ----------
  function Mark(d, par) { this.name = d.n; this.open = false; this.color = ["G", 0]; this.style = 0; hide(this, "parent", par); this.js = d.js; var me = this; this.children = (d.c || []).map(function (c) { return new Mark(c, me); }); if (!this.children.length) this.children = null; }
  Mark.prototype.execute = function () { runMark(this); };
  Mark.prototype.setAction = function (s) { this.js = s; };
  Mark.prototype.createChild = function (o) { if (!this.children) this.children = []; this.children.splice(o.nIndex || 0, 0, new Mark({ n: o.cName, js: o.cExpr || "" }, this)); };
  Mark.prototype.insertChild = function () {}; Mark.prototype.remove = function () { var c = this.parent && this.parent.children; if (c) c.splice(c.indexOf(this), 1); };
  function runMark(b) { if (!b.js || !b.js.trim()) return; var ev = mkEvent(null, "Mouse Up", ""); ev.type = "Bookmark"; ev.target = b; runSrc(srcIdx(b.js), ev, "bookmark " + b.name); }

  // ---------- entry points used by the page ----------
  function settle() {
    for (var g = 0; g < 60; g++) {
      if (pend && app.calculate !== false && G.calculate !== false) calcNow();
      timers.sort(function (a, b) { return a.ms - b.ms; });
      if (!timers.length || timers[0].ms > 5000) break;
      var t = timers.shift(), ev = mkEvent(null, "Timer", ""); ev.type = "App"; ev.target = G; runSrc(srcIdx(String(t.code)), ev, "timer");
    }
  }
  function pub(n, bits) {
    var f = fields[n], d = f._, o = { n: n };
    if (bits & (V | L | S)) { o.v = d.v; o.x = fmt(f); if (d.rt || d.rv) o.rv = d.rv || null; if (bits === V && d.lastX === o.x && d.lastV === o.v && !d.force) return null; d.lastX = o.x; d.lastV = o.v; d.force = 0; }
    if (bits & (L | R)) { o.w = d.w.map(function (w) { return { p: w.p, r: w.r, F: w.F, bg: w.bg, ca: w.ca }; }); o.ff = d.ff; o.lk = look(d); o.q = d.q || 0; }
    if (bits & I) o.ic = d.w.map(function (w) { return { ic: w.ic, ap: w.ap, img: w.img }; });
    if (bits & S) { o.tu = d.tu; o.tm = d.tm.length > 400 ? "" : d.tm; if (d.op) o.op = d.op; }
    return o;
  }
  function changes() {
    var out = [], k, at = {}; // a format script may set other fields (the bag subtotals do), so go on until nothing new changed
    for (var g = 0; g < 5; g++) { if (g && pend && app.calculate !== false && G.calculate !== false) calcNow(); var now = dirty, any = false; dirty = {}; for (k in now) if (fields[k]) { any = true; var u = pub(k, now[k]); if (u) { if (at[k] === undefined) { at[k] = out.length; out.push(u); } else Object.assign(out[at[k]], u); } } if (!any) break; }
    dirty = {};
    var r = { f: out, log: logs, focus: focusReq, gone: goneNow }; logs = []; focusReq = null; goneNow = [];
    if (pagesDirty) { r.pages = pages; pagesDirty = false; r.added = Object.keys(added); }
    if (toolsN !== JSON.stringify(tools).length) { toolsN = JSON.stringify(tools).length; r.tools = Object.keys(tools).map(function (x) { return tools[x]; }).sort(function (a, b) { return a.pos - b.pos; }); }
    return r;
  }
  var toolsN = 0;
  function top(fn) { depth++; try { fn(); if (depth === 1) settle(); } finally { depth--; } return JSON.stringify(changes()); }
  function whole(n) { var f = fields[n], d = f._, o = pub(n, V | L | S | I); o.ty = d.ty; o.a = {}; for (var k in d.a) if (d.a[k] >= 0) o.a[k] = 1; if (d.ml) o.ml = d.ml; o.w = d.w.map(function (w) { return { p: w.p, t: w.t, r: w.r, F: w.F, bg: w.bg, bc: w.bc, ca: w.ca, ap: w.ap, ic: w.ic, img: w.img, apOn: w.apOn, apOff: w.apOff, tp: w.tp, da: w.da }; }); o.da = d.da; return o; }

  Object.defineProperty(G, "__acro_order", { get: function () { return order; } });
  G.__acro = {
    init: function (D, delta) {
      src = D.src; order = D.order.slice(); box = D.box; pages = D.pages.map(function (t, i) { return { t: t, id: "o" + i }; });
      D.templates.forEach(function (t) { templates[t] = new Template(t); tplFields[t] = []; });
      D.fields.forEach(function (d) { addField(d); d.w.forEach(function (w) { if (w.p === -1 && tplFields[w.t] && tplFields[w.t].indexOf(d.n) < 0) tplFields[w.t].push(d.n); }); });
      doc(D); G.bookmarkRoot = new Mark({ n: "Root", c: D.marks }, null); if (!G.bookmarkRoot.children) G.bookmarkRoot.children = [];
      if (delta) G.__acro.restore(delta);
      dirty = {};
    },
    // run one of the sheet's document-level scripts
    script: function (name, code) { try { (0, eval)(code); } catch (e) { if (e && e.__stop) throw e; log("loading " + name + ": " + e + "\n" + (e && e.stack)); return String(e); } return ""; },
    tune: function () {
      // same result as the sheet's newObj (which prints an object to text and evaluates it again), only much faster
      if (typeof G.newObj === "function") G.newObj = function cl(o) { if (o === null || typeof o !== "object") return o; if (Array.isArray(o)) { var a = new Array(o.length); for (var i = 0; i < o.length; i++) a[i] = cl(o[i]); return a; } if (o instanceof RegExp) return new RegExp(o.source, o.flags); if (o instanceof Date) return new Date(o.getTime()); var r = {}, k = Object.keys(o); for (var j = 0; j < k.length; j++) r[k[j]] = cl(o[k[j]]); return r; };
    },
    ready: function () { return top(function () { pend = true; }); }, // one round of the sheet's own sums, so boxes that show a worked-out bonus are right from the start
    all: function () { dirty = {}; pagesDirty = false; return JSON.stringify({ fields: names.map(whole), pages: pages, tools: Object.keys(tools).map(function (x) { return tools[x]; }).sort(function (a, b) { return a.pos - b.pos; }), log: logs.splice(0) }); },
    some: function (list) { return JSON.stringify(list.filter(function (n) { return fields[n]; }).map(whole)); },
    // the person typed a value and left the field
    commit: function (n, v, x) {
      return top(function () {
        var f = fields[n]; if (!f) return; var d = f._; v = String(v);
        if (f._.w[0]) hide(f, "temp0", d.v);
        if (has(f, "Fo") && !(x && x.focused)) runSrc(d.a.Fo, mkEvent(f, "Focus", d.v), n + " (focus)");
        if (v !== d.v) {
          var ok = true;
          if (has(f, "K")) { var ev = mkEvent(f, "Keystroke", v, { willCommit: true, changeEx: x && x.pick ? v : "" }); runSrc(d.a.K, ev, n + " (keystroke)"); ok = ev.rc !== false; if (ok) v = String(ev.value); }
          if (ok) { setVal(f, v); } else { mark(f, V); logs.push("rejected"); }
        }
        if (fields[n] && has(f, "Bl")) runSrc(d.a.Bl, mkEvent(f, "Blur", d.v), n + " (blur)");
        pend = true; mark2(f);
      });
    },
    toggle: function (n, mods) {
      return top(function () {
        var f = fields[n]; if (!f) return; var d = f._;
        if (has(f, "D")) runSrc(d.a.D, mkEvent(f, "Mouse Down", d.v, mods), n + " (down)");
        d.v = f.isBoxChecked() ? "Off" : d.w[0].on || "Yes"; mark(f, V); pend = true;
        if (has(f, "U")) runSrc(d.a.U, mkEvent(f, "Mouse Up", d.v, mods), n + " (click)");
        mark2(f);
      });
    },
    click: function (n, mods) { return top(function () { var f = fields[n]; if (!f) return; if (has(f, "D")) runSrc(f._.a.D, mkEvent(f, "Mouse Down", f._.v, mods), n + " (down)"); if (fields[n] && has(f, "U")) runSrc(f._.a.U, mkEvent(f, "Mouse Up", f._.v, mods), n + " (click)"); }); },
    setMany: function (list) { return top(function () { list.forEach(function (e) { var f = fields[e[0]]; if (f) { if (f.type === "checkbox") f.checkThisBox(0, !!e[1]); else setVal(f, e[1]); mark2(f); } }); pend = true; }); },
    hp: function (o) { var r = null, j = top(function () { r = hpStep(o); pend = true; }); return j.slice(0, -1) + ",\"hp\":" + JSON.stringify(r) + "}"; },
    // what each of these would do, one after another, starting from the sheet as it is. Changes nothing
    hpTry: function (o, l) { var s = hpLook(o); return JSON.stringify(l.map(function (x) { for (var k in o) if (x[k] === undefined) x[k] = o[k]; return hpWork(s, x); })); },
    exec: function (code) { return top(function () { runSrc(srcIdx(code), mkEvent(null, "Menu", ""), "menu"); }); },
    mark: function (path) { return top(function () { var b = G.bookmarkRoot; path.forEach(function (i) { b = b && b.children && b.children[i]; }); if (b) runMark(b); }); },
    query: function (code) { return JSON.stringify((0, eval)(code)); },
    // everything that differs from the PDF that was opened
    delta: function () {
      var o = { v: 1, f: {}, gone: Object.keys(removed), added: added, sid: spawnId };
      if (pagesEver) o.pages = pages;
      for (var n in saved) if (fields[n]) { var d = fields[n]._, b = saved[n], e = o.f[n] = { b: b, v: d.v }; if (d.v.length > 200000) { if (d.bigV !== d.v) { d.bigV = d.v; for (var h = 5381, q = 0; q < d.v.length; q += 7) h = (h * 33 ^ d.v.charCodeAt(q)) | 0; d.bigK = d.v.length + "_" + (h >>> 0); } (o.big || (o.big = {}))[n] = d.bigK; delete e.v; } if (b & S) { e.tu = d.tu; e.tm = d.tm; e.dv = d.dv; if (d.op) e.op = d.op; } if (b & (L | R | I)) { e.w = d.w; e.ff = d.ff; e.lk = look(d); e.q = d.q; } if (b & A) e.ax = d.ax; if (d.rv) e.rv = d.rv; if (e.v !== undefined) e.x = fmt(fields[n]); }
      if (pagesEver) o.order = order;
      return JSON.stringify(o);
    },
    value: function (n) { return fields[n] ? String(fields[n]._.v) : ""; },
    restore: function (o) {
      // pages that were removed and made again use the same field names, so take the old ones away first
      (o.gone || []).forEach(function (n) { dropField(n); });
      for (var n in o.added) if (!fields[n] && fields[o.added[n]]) { var d = fields[o.added[n]]._, nd = { n: n, ty: d.ty, ff: d.ff, v: d.v, dv: d.dv, tu: d.tu, tm: d.tm, da: d.da, q: d.q, ml: d.ml, op: d.op, rt: d.rt, a: {}, w: [] }; for (var k in d.a) nd.a[k] = d.a[k]; addField(nd); added[n] = o.added[n]; }
      for (n in o.f) { var f = fields[n], e = o.f[n]; if (!f) continue; var t = f._; if (e.v !== undefined) t.v = e.v; if (e.tu !== undefined) t.tu = e.tu; if (e.tm !== undefined) t.tm = e.tm; if (e.dv !== undefined) t.dv = e.dv; if (e.op) t.op = e.op; if (e.w) { t.w = e.w; t.ff = e.ff; t.lk = e.lk; t.q = e.q; } if (e.rv) t.rv = e.rv; if (e.ax) { t.ax = e.ax; for (k in e.ax) t.a[k] = e.ax[k].trim() ? srcIdx(e.ax[k]) : -1; } saved[n] = e.b; }
      if (o.pages) {
        var mp = {}; o.pages.forEach(function (p, i) { if (p.id.charAt(0) === "o") mp[p.id.slice(1)] = i; });
        for (n in fields) if (!(o.f[n] && o.f[n].w) && !added[n]) fields[n]._.w = fields[n]._.w.filter(function (w) { if (w.p < 0) return true; if (mp[w.p] === undefined) return false; w.p = mp[w.p]; return true; });
        pages = o.pages; pagesEver = true;
      } if (o.order) order = o.order; spawnId = o.sid || 0; goneNow = [];
    }
  };
  // Hit points are read, worked out and written here in one step. The engine does one thing at a time, so two changes at the same moment both count.
  // o: {c, t: the fields for current and temporary, max, ds: has death saves, and one of hit (with crit), heal, temp (with keep: the larger of the two), up (with base), cap, fail, back}
  var DS = [1, 2, 3].reduce(function (l, i) { return l.concat("Death Save Success" + i, "Death Save Fail" + i); }, []);
  function hpLook(o) {
    var C = fields[o.c], T = fields[o.t], nv = function (f) { return Math.max(0, parseFloat(f ? String(f._.v).replace(",", ".") : "") || 0); }, s = { blank: !C || String(C._.v) === "", h: nv(C), t: nv(T), b: {} };
    DS.forEach(function (n) { if (fields[n]) s.b[n] = !!fields[n].isBoxChecked(); }); return s;
  }
  // works one change out on s, which is what hpLook read. It touches no field, so it can also say beforehand what a change would do. s.v: what the box for hit points has to say, if that changes
  function hpWork(s, o) {
    var max = o.max || 0, blank = s.blank, h = blank ? max : s.h, t = s.t, h1 = h, t1 = t, on = [], off = [], over = 0, D = "Death Save ", r = { h0: h, t0: t, blank: blank, none: blank && !max };
    var put = function (n, v) { if (s.b[n] === undefined || s.b[n] === v) return; s.b[n] = v; s.puts.push([n, v]); (v ? on : off).push(n); }, clear = function () { if (o.ds) [1, 2, 3].forEach(function (i) { put(D + "Success" + i, false); put(D + "Fail" + i, false); }); };
    var fail = function (k) { if (o.ds) for (var i = 1; i <= 3 && k; i++) if (!s.b[D + "Fail" + i]) { put(D + "Fail" + i, true); k--; } }; s.puts = []; s.v = undefined;
    if (o.hit) {
      var a = Math.min(t, o.hit), rest = o.hit - a; t1 = t - a; h1 = Math.max(0, h - rest); r.rest = rest;
      if (max && rest) { over = rest - h; r.dies = over >= max; if (r.dies) fail(3); else if (!h && !s.b[D + "Fail3"]) { if (s.b[D + "Success3"]) clear(); fail(o.crit ? 2 : 1); r.fail = 1; } }
    }
    if (o.fail) fail(o.fail);
    if (o.heal) { h1 = Math.min(max || 9999, h + o.heal); if (!h && h1) clear(); }
    if (o.temp !== undefined) t1 = o.keep ? Math.max(t, o.temp) : o.temp;
    if (o.up) { h1 = (blank ? o.base : h) + o.up; if (!h && h1) clear(); }
    if (o.cap !== undefined && !blank) h1 = Math.min(h, o.cap);
    if (o.back) { // undo: gives back what one change took, whatever has happened since
      var b = o.back; h1 = Math.max(0, Math.min(max || 9999, h + (b.hp || 0))); if (b.t0 !== b.t1) t1 = t <= b.t1 ? Math.max(0, t + b.t0 - b.t1) : Math.max(t, b.t0);
      (b.on || []).forEach(function (n) { put(n, false); }); if (h1) clear(); else (b.off || []).forEach(function (n) { put(n, true); });
    }
    if (h1 !== h || (blank && o.up)) { s.v = o.back && o.back.blank && h1 === max ? "" : String(h1); s.blank = s.v === ""; s.h = h1; }
    s.t = t1; r.h1 = h1; r.t1 = t1; r.hp = h1 - h; r.on = on; r.off = off; r.dead = !!o.ds && !!s.b[D + "Fail3"]; return r;
  }
  function hpStep(o) {
    var s = hpLook(o), t = s.t, r = hpWork(s, o); s.puts.forEach(function (p) { fields[p[0]].checkThisBox(0, p[1]); mark2(fields[p[0]]); });
    if (s.v !== undefined && fields[o.c]) { setVal(fields[o.c], s.v); mark2(fields[o.c]); } if (s.t !== t && fields[o.t]) { setVal(fields[o.t], s.t || ""); mark2(fields[o.t]); } return r;
  }
  function mark2(f) { f._.force = 1; if (fields[f.name]) dirty[f.name] = (dirty[f.name] || 0) | V; }
})(globalThis);
