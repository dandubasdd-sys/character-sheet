/* pdfio.js: reads an MPMB character sheet PDF into plain data, and writes changes back into the same PDF.
   Needs the global PDFLib (pdf-lib 1.17). */
var PdfIO = (function () {
  "use strict";
  var P = PDFLib, N = function (s) { return P.PDFName.of(s); };

  function bytesToText(b) {
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder("utf-16be").decode(b.subarray(2));
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder("utf-16le").decode(b.subarray(2));
    if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return new TextDecoder("utf-8").decode(b.subarray(3));
    // PDFDocEncoding: Latin-1 except for a block of typographic characters
    if (!DOCENC) { DOCENC = {}; "\u02D8\u02C7\u02C6\u02D9\u02DD\u02DB\u02DA\u02DC".split("").forEach(function (c, i) { DOCENC[24 + i] = c; });
      "\u2022\u2020\u2021\u2026\u2014\u2013\u0192\u2044\u2039\u203A\u2212\u2030\u201E\u201C\u201D\u2018\u2019\u201A\u2122\uFB01\uFB02\u0141\u0152\u0160\u0178\u017D\u0131\u0142\u0153\u0161\u017E".split("").forEach(function (c, i) { DOCENC[128 + i] = c; }); DOCENC[160] = "\u20AC"; }
    var out = "", part = [];
    for (var i = 0; i < b.length; i++) { part.push(DOCENC[b[i]] || String.fromCharCode(b[i])); if (part.length > 8192) { out += part.join(""); part = []; } }
    return out + part.join("");
  }
  var DOCENC = null;
  function hex(b) { var s = ""; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16); return s; }

  // ---------- reading ----------
  function open(bytes) {
    return P.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, parseSpeed: P.ParseSpeeds.Fastest, throwOnInvalidObject: false });
  }
  function ctxTools(doc) {
    var C = doc.context;
    var T = {
      C: C,
      get: function (d, k) { return d && d.get ? C.lookup(d.get(N(k))) : undefined; },
      raw: function (d, k) { return d.get(N(k)); },
      text: function (o) {
        o = C.lookup(o);
        if (o === undefined || o === P.PDFNull) return "";
        if (o instanceof P.PDFString || o instanceof P.PDFHexString) return bytesToText(o.asBytes());
        if (o instanceof P.PDFName) return o.decodeText();
        if (o instanceof P.PDFRawStream) return bytesToText(P.decodePDFRawStream(o).decode());
        if (o instanceof P.PDFNumber) return String(o.asNumber());
        if (o instanceof P.PDFArray) return o.size() ? T.text(o.get(0)) : "";
        return "";
      },
      num: function (o, dflt) { o = C.lookup(o); return o instanceof P.PDFNumber ? o.asNumber() : dflt; },
      nums: function (o) { o = C.lookup(o); var r = []; if (o instanceof P.PDFArray) for (var i = 0; i < o.size(); i++) r.push(T.num(o.get(i), 0)); return r; },
      nameTree: function (n) {
        var out = [];
        (function rec(d) {
          d = C.lookup(d); if (!d) return;
          var k = T.get(d, "Kids"), a = T.get(d, "Names"), i;
          if (k) for (i = 0; i < k.size(); i++) rec(k.get(i));
          if (a) for (i = 0; i < a.size(); i += 2) out.push([T.text(a.get(i)), a.get(i + 1)]);
        })(n);
        return out;
      }
    };
    return T;
  }
  var EV = { K: "K", F: "F", V: "V", C: "C", Bl: "Bl", Fo: "Fo", E: "E", X: "X", D: "D", U: "U" };

  async function read(bytes, progress) {
    progress && progress("Opening the PDF");
    var doc = await open(bytes), T = ctxTools(doc), C = T.C, cat = doc.catalog;
    var AF = T.get(cat, "AcroForm");
    if (!AF) throw new Error("This PDF has no form fields, so it is not a fillable character sheet.");
    var names = T.get(cat, "Names"), i, j;
    var js = names && T.get(names, "JavaScript") ? T.nameTree(names.get(N("JavaScript"))) : [];
    if (!js.length) throw new Error("This PDF has no built-in scripts. Only MorePurpleMoreBetter (MPMB) character sheets saved as a normal PDF can be opened.");
    progress && progress("Reading the sheet's scripts");
    var scripts = js.map(function (e) { return { name: e[0], src: T.text(T.get(C.lookup(e[1]), "JS")).replace(/\r\n?/g, "\n") }; });
    // pages and hidden templates
    var pages = doc.getPages().map(function (p) { var t = T.get(p.node, "TemplateInstantiated"); return { ref: p.ref, node: p.node, tpl: t ? T.text(t) : "" }; });
    var templates = names && T.get(names, "Templates") ? T.nameTree(names.get(N("Templates"))).map(function (e) { return { name: e[0], ref: e[1], node: C.lookup(e[1]) }; }) : [];
    var where = new Map();
    function mark(node, info) { var a = T.get(node, "Annots"); if (a) for (var q = 0; q < a.size(); q++) { var r = a.get(q); if (r instanceof P.PDFRef) where.set(r.toString(), info); } }
    pages.forEach(function (p, x) { mark(p.node, { page: x, tpl: p.tpl }); });
    templates.forEach(function (t) { mark(t.node, { page: -1, tpl: t.name }); });
    // fields
    progress && progress("Reading the form fields");
    var fields = [], src = [], srcIdx = new Map(), refs = new Map();
    function script(s) { if (!s.trim()) return -1; if (!srcIdx.has(s)) { srcIdx.set(s, src.length); src.push(s); } return srcIdx.get(s); }
    function aa(d, into) {
      var A = T.get(d, "AA"), a;
      if (A) A.entries().forEach(function (e) { var k = e[0].decodeText(); if (EV[k]) { var s = C.lookup(e[1]); if (s && T.get(s, "JS")) into[k] = script(T.text(s.get(N("JS")))); } });
      a = T.get(d, "A"); if (a && T.get(a, "JS")) into.U = script(T.text(a.get(N("JS"))));
    }
    function inh(d, k) { var g = 0; while (d && g++ < 30) { var v = d.get(N(k)); if (v !== undefined) return v; d = T.get(d, "Parent"); } }
    function widget(ref, d) {
      var w = where.get(ref ? ref.toString() : "") || { page: -2, tpl: "" }, mk = T.get(d, "MK"), o = { p: w.page, t: w.tpl, r: T.nums(d.get(N("Rect"))), F: T.num(d.get(N("F")), 0) };
      if (mk) {
        var bg = T.nums(mk.get(N("BG"))), bc = T.nums(mk.get(N("BC"))), ca = T.get(mk, "CA"), ic = mk.get(N("I"));
        if (bg.length) o.bg = bg; if (bc.length) o.bc = bc; if (ca) o.ca = T.text(ca); if (ic instanceof P.PDFRef) o.ic = ic.toString();
        var tp = T.num(mk.get(N("TP")), 0); if (tp) o.tp = tp;
      }
      var wd = d.get(N("DA")); if (wd !== undefined) o.da = T.text(wd);
      var ap = T.get(d, "AP"), n = ap && ap.get(N("N")), ns = C.lookup(n);
      if (ns instanceof P.PDFDict && !(ns instanceof P.PDFStream)) {
        ns.entries().forEach(function (e) { var k = e[0].decodeText(); if (k !== "Off") { o.on = k; if (e[1] instanceof P.PDFRef) o.apOn = e[1].toString(); } else if (e[1] instanceof P.PDFRef) o.apOff = e[1].toString(); });
      } else if (n instanceof P.PDFRef) o.ap = n.toString();
      return o;
    }
    (function walkAll(arr, prefix) {
      for (var x = 0; x < arr.size(); x++) {
        var ref = arr.get(x), d = C.lookup(ref); if (!(d instanceof P.PDFDict)) continue;
        var t = d.get(N("T")), nm = prefix + (prefix && t !== undefined ? "." : "") + (t !== undefined ? T.text(t) : ""), kids = T.get(d, "Kids");
        var sub = false;
        if (kids) for (var y = 0; y < kids.size(); y++) { var k = C.lookup(kids.get(y)); if (k instanceof P.PDFDict && k.get(N("T")) !== undefined) { sub = true; break; } }
        if (sub) { walkAll(kids, nm); continue; }
        var ff = T.num(inh(d, "Ff"), 0), ft = T.text(inh(d, "FT")), f = { n: nm, ty: ft === "Btn" ? (ff & 65536 ? "button" : ff & 32768 ? "radiobutton" : "checkbox") : ft === "Ch" ? (ff & 131072 ? "combobox" : "listbox") : ft === "Sig" ? "signature" : "text", ff: ff, w: [], a: {} };
        f.v = f.ty === "button" ? "" : T.text(inh(d, "V")); f.dv = T.text(inh(d, "DV"));
        var tu = d.get(N("TU")), tm = d.get(N("TM")), da = T.text(inh(d, "DA")), q = T.num(inh(d, "Q"), 0), op = T.C.lookup(inh(d, "Opt")), ml = T.num(inh(d, "MaxLen"), 0);
        aa(d, f.a);
        var rec = { ref: ref, dict: d, w: [] };
        if (kids) { for (y = 0; y < kids.size(); y++) { var kr = kids.get(y), kd = C.lookup(kr); if (!(kd instanceof P.PDFDict)) continue; f.w.push(widget(kr, kd)); rec.w.push({ ref: kr, dict: kd }); if (y === 0) { if (tu === undefined) tu = kd.get(N("TU")); if (!da || kd.get(N("DA"))) da = T.text(kd.get(N("DA"))) || da; if (kd.get(N("Q"))) q = T.num(kd.get(N("Q")), 0); aa(kd, f.a); } } }
        else { f.w.push(widget(ref, d)); rec.w.push({ ref: ref, dict: d }); }
        f.tu = tu === undefined ? "" : T.text(tu); f.tm = tm === undefined ? "" : T.text(tm); f.da = da; if (q) f.q = q; if (ml) f.ml = ml;
        if (op instanceof P.PDFArray) { f.op = []; for (y = 0; y < op.size(); y++) { var oe = C.lookup(op.get(y)); f.op.push(oe instanceof P.PDFArray ? [T.text(oe.get(1)), T.text(oe.get(0))] : T.text(oe)); } }
        if (d.get(N("RV")) !== undefined && (ff & 33554432)) f.rt = 1;
        if (f.ty === "checkbox" || f.ty === "radiobutton") { if (f.v === "") f.v = "Off"; if (f.dv === "") f.dv = "Off"; }
        fields.push(f); refs.set(nm, rec);
      }
    })(T.get(AF, "Fields"), "");
    // calculation order
    var co = T.get(AF, "CO"), byRef = new Map(), order = [];
    refs.forEach(function (r, n) { byRef.set(r.ref.toString(), n); r.w.forEach(function (w) { byRef.set(w.ref.toString(), n); }); });
    if (co) for (i = 0; i < co.size(); i++) { var cn = byRef.get(String(co.get(i))); if (cn !== undefined && order.indexOf(cn) < 0) order.push(cn); }
    // bookmarks
    function marks(d) {
      var out = [], it = T.get(d, "First"), g = 0;
      while (it && g++ < 500) { var a = T.get(it, "A"); out.push({ n: T.text(it.get(N("Title"))).trim(), js: a && T.get(a, "JS") ? T.text(a.get(N("JS"))) : "", c: marks(it) }); it = T.get(it, "Next"); }
      return out;
    }
    var info = {}, inf = C.lookup(C.trailerInfo.Info);
    if (inf instanceof P.PDFDict) inf.entries().forEach(function (e) { info[e[0].decodeText()] = T.text(e[1]); });
    var o0 = T.get(cat, "Outlines");
    var box = T.nums(inhPage(pages[0].node, "MediaBox"));
    function inhPage(d, k) { return inh(d, k); }
    var dump = { fields: fields, src: src, order: order, pages: pages.map(function (p) { return p.tpl; }), templates: templates.map(function (t) { return t.name; }), info: info, marks: o0 ? marks(o0) : [], box: box };
    if (!/MPMB|MorePurple|Character Record Sheet|Logsheet|Spell Sheet/i.test((info.Title || "") + (info.Author || "") + (info.Creator || ""))) throw new Error("This does not look like an MPMB character sheet.");
    return { doc: doc, T: T, dump: dump, scripts: scripts, refs: refs, pages: pages, templates: templates };
  }


  // A small PDF for pdf.js to draw from: every page and hidden template without its fields, plus one page per button or tick image.
  async function parts(R) {
    var T = R.T, C = T.C, out = await P.PDFDocument.create({ updateMetadata: false }), O = out.context, cp = P.PDFObjectCopier.for(C, O), idx = {}, n = 0;
    function inh(d, k) { var g = 0; while (d && g++ < 30) { var v = d.get(N(k)); if (v !== undefined) return v; d = T.get(d, "Parent"); } }
    function addPage(key, dict) { var leaf = P.PDFPageLeaf.fromMapWithContext(dict, O); leaf.set(N("Type"), N("Page")); var ref = O.register(leaf); out.catalog.Pages(); var root = out.catalog.Pages(), kids = root.Kids(); leaf.set(N("Parent"), out.catalog.get(N("Pages"))); kids.push(ref); idx[key] = ++n; }
    function whole(key, node) { var m = new Map(); ["MediaBox", "CropBox", "Resources", "Rotate", "Contents", "Group"].forEach(function (k) { var v = inh(node, k); if (v !== undefined) m.set(N(k), cp.copy(v)); }); addPage(key, m); }
    R.pages.forEach(function (p, i) { if (!p.tpl) whole("o" + i, p.node); });
    R.templates.forEach(function (t) { if (t.name !== "remember") whole("t:" + t.name, t.node); });
    R.pages.forEach(function (p, i) { if (p.tpl && idx["t:" + p.tpl]) idx["o" + i] = idx["t:" + p.tpl]; else if (p.tpl) whole("o" + i, p.node); });
    var size = {};
    function form(s) {
      if (!s || idx["r:" + s]) return; var m = /^(\d+) (\d+) R$/.exec(s), ref = P.PDFRef.of(Number(m[1]), Number(m[2])), st = C.lookup(ref); if (!(st instanceof P.PDFStream)) return;
      var bb = T.nums(st.dict.get(N("BBox"))), mx = T.nums(st.dict.get(N("Matrix"))); if (bb.length < 4) return; if (mx.length < 6) mx = [1, 0, 0, 1, 0, 0];
      var xs = [], ys = []; [[0, 1], [2, 1], [0, 3], [2, 3]].forEach(function (q) { var x = bb[q[0]], y = bb[q[1]]; xs.push(mx[0] * x + mx[2] * y + mx[4]); ys.push(mx[1] * x + mx[3] * y + mx[5]); });
      var x0 = Math.min.apply(0, xs), y0 = Math.min.apply(0, ys), w = Math.max.apply(0, xs) - x0, h = Math.max.apply(0, ys) - y0; if (!(w > 0.3 && h > 0.3)) return;
      var d = new Map(); d.set(N("MediaBox"), O.obj([0, 0, w, h])); d.set(N("Resources"), O.obj({ XObject: { X: cp.copy(ref) } })); d.set(N("Contents"), O.register(O.stream("q 1 0 0 1 " + (-x0) + " " + (-y0) + " cm /X Do Q"))); addPage("r:" + s, d); size["r:" + s] = [w, h];
    }
    R.dump.fields.forEach(function (f) { f.w.forEach(function (w) { form(w.apOn); form(w.apOff); if (f.ty === "button" || f.rt) form(w.ap); }); });
    out.catalog.Pages().set(N("Count"), P.PDFNumber.of(n));
    var bytes = await out.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
    // the sheet's own form fonts, so text looks the same on screen
    var fonts = [], fd = T.get(T.get(T.get(R.doc.catalog, "AcroForm"), "DR"), "Font");
    if (fd) fd.entries().forEach(function (e) { var f = C.lookup(e[1]), de = f && T.get(f, "FontDescriptor"), ff = de && T.get(de, "FontFile2"), nm = e[0].decodeText(); if (ff instanceof P.PDFRawStream && /Segoe|Scala/i.test(nm)) try { fonts.push({ name: nm, data: tidyFont(P.decodePDFRawStream(ff).decode()) }); } catch (x) {} });
    return { bytes: bytes, idx: idx, size: size, fonts: fonts };
  }

  // Browsers refuse fonts whose tables are not on 4-byte boundaries, so rebuild the file with the tables lined up.
  function tidyFont(b) {
    var v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint16(4), keep = [], i, KEEP = "OS/2 cmap cvt fpgm glyf head hhea hmtx loca maxp name post prep";
    for (i = 0; i < n; i++) { var o = 12 + i * 16, tag = String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); if (KEEP.indexOf(tag.trim()) >= 0) keep.push({ t: tag, c: v.getUint32(o + 4), o: v.getUint32(o + 8), l: v.getUint32(o + 12) }); }
    var size = 12 + keep.length * 16; keep.forEach(function (k) { k.n = size; size += (k.l + 3) & ~3; });
    var out = new Uint8Array(size), w = new DataView(out.buffer), p2 = Math.pow(2, Math.floor(Math.log2(keep.length))); w.setUint32(0, 0x00010000); w.setUint16(4, keep.length); w.setUint16(6, p2 * 16); w.setUint16(8, Math.log2(p2)); w.setUint16(10, keep.length * 16 - p2 * 16);
    keep.forEach(function (k, j) { var o = 12 + j * 16; for (var q = 0; q < 4; q++) out[o + q] = k.t.charCodeAt(q); w.setUint32(o + 4, k.c); w.setUint32(o + 8, k.n); w.setUint32(o + 12, k.l); out.set(b.subarray(k.o, k.o + k.l), k.n); });
    return out;
  }

  // ---------- writing ----------
  // Text appearances, so that readers without form scripting also show the new values.
  var DING = { "\u25C6": "u", "\u2714": "4", "\u2713": "3", "\u25CF": "l", "\u25A0": "n", "\u2605": "H", "\u2756": "v", "\u27A4": "\xe4", "\u2718": "8" }, SYMB = { "\u2265": "\xb3", "\u2264": "\xa3", "\u2192": "\xae", "\u2212": "-", "\u2260": "\xb9", "\u221E": "\xa5" };
  var WIN = null;
  function winCode(ch) {
    if (!WIN) { WIN = {}; "\u20AC,,\u201A,\u0192,\u201E,\u2026,\u2020,\u2021,\u02C6,\u2030,\u0160,\u2039,\u0152,,\u017D,,,\u2018,\u2019,\u201C,\u201D,\u2022,\u2013,\u2014,\u02DC,\u2122,\u0161,\u203A,\u0153,,\u017E,\u0178".split(",").forEach(function (c, i) { if (c) WIN[c] = 128 + i; }); }
    var c = ch.codePointAt(0);
    if (c >= 0x1D400 && c <= 0x1D6A3) { c = (c - 0x1D400) % 52; return c < 26 ? 65 + c : 71 + c; }
    if (c >= 0x1D7CE && c <= 0x1D7FF) return 48 + (c - 0x1D7CE) % 10;
    if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) return c;
    return WIN[ch] || 0;
  }
  function Fonts(T, DR) {
    var fd = T.get(DR, "Font"), cache = {};
    return function (name) {
      if (cache[name] !== undefined) return cache[name];
      var d = fd && T.get(fd, name); if (!d) return (cache[name] = null);
      var W = T.nums(d.get(N("Widths"))), fc = T.num(d.get(N("FirstChar")), 0), de = T.get(d, "FontDescriptor"), mw = de ? T.num(de.get(N("MissingWidth")), 500) : 500, as = de ? T.num(de.get(N("Ascent")), 900) : 800, ds = de ? T.num(de.get(N("Descent")), -200) : -200;
      return (cache[name] = { ref: fd.get(N(name)), asc: as / 1000, desc: ds / 1000, w: function (c) { var x = W[c - fc]; return (x === undefined ? mw : x) / 1000; } });
    };
  }
  function runs(line) {
    var out = []; Array.from(line).forEach(function (ch) {
      var f = 0, c = winCode(ch); if (!c) { if (DING[ch]) { f = 1; c = DING[ch].charCodeAt(0); } else if (SYMB[ch]) { f = 2; c = SYMB[ch].charCodeAt(0); } else if (ch === "\t") c = 32; else c = 63; }
      var l = out[out.length - 1]; if (l && l.f === f) l.c.push(c); else out.push({ f: f, c: [c] });
    }); return out;
  }
  function measure(line, font) { return runs(line).reduce(function (s, r) { return s + r.c.reduce(function (a, c) { return a + (r.f ? 0.7 : font.w(c)); }, 0); }, 0); }
  function wrap(text, font, size, width) {
    var out = []; text.split(/\r\n|\r|\n/).forEach(function (p) {
      var cur = "", cw = 0; p.split(/( +)/).forEach(function (tok) { if (!tok) return; var w = measure(tok, font) * size; if (cw + w > width && cur.trim()) { out.push(cur.replace(/ +$/, "")); cur = ""; cw = 0; if (/^ +$/.test(tok)) return; } cur += tok; cw += w; }); out.push(cur);
    }); return out;
  }
  // Rich text (the skill names): spans with their own size and color, one below the other, spaced the way Acrobat does it.
  function richLines(sp, look, H) {
    var out = [], cur = { s: 0, t: [] }, y = H - 1.8;
    function end(size) { if (!cur.t.length) cur.s = size; y -= 0.867 * cur.s; cur.y = y; y -= 0.133 * cur.s; out.push(cur); cur = { s: 0, t: [] }; }
    sp.forEach(function (x) {
      var size = x.textSize || look.size || 8, c = x.textColor && x.textColor[0] !== "T" ? x.textColor : look.color || ["G", 0];
      String(x.text).split(/\r\n|\r|\n/).forEach(function (p, i) { if (i) end(size); if (p) { cur.t.push({ t: p, s: size, c: c }); cur.s = Math.max(cur.s, size); } });
    });
    if (cur.t.length) end(cur.s); return out;
  }
  function appearance(T, fonts, w, look, q, ff, text, isCh, rich) {
    var C = T.C, r = w.r, W = Math.abs(r[2] - r[0]), H = Math.abs(r[3] - r[1]), font = fonts(look.font) || fonts("SegoeUI") || fonts("Helv"), out = "", res = {}, bg = w.bg || [], bc = w.bc || [];
    function col(a, s) { return a.map(function (x) { return Math.round(x * 1000) / 1000; }).join(" ") + " " + (s ? ["", "G", "", "RG", "K"] : ["", "g", "", "rg", "k"])[a.length] + "\n"; }
    if (bg.length) out += "q " + col(bg) + "0 0 " + W.toFixed(3) + " " + H.toFixed(3) + " re f Q\n";
    if (bc.length) out += "q " + col(bc, 1) + "0.5 0.5 " + (W - 1).toFixed(3) + " " + (H - 1).toFixed(3) + " re s Q\n";
    out += "/Tx BMC\n";
    if (rich && font) {
      out += "q 0 0 " + W.toFixed(3) + " " + H.toFixed(3) + " re W n BT\n"; res[look.font] = font.ref;
      richLines(rich, look, H).forEach(function (l) { var x = 0; l.t.forEach(function (p) { out += col(p.c.slice(1)) + "1 0 0 1 " + x.toFixed(3) + " " + l.y.toFixed(3) + " Tm\n"; runs(p.t).forEach(function (rn) { if (rn.f === 0) out += "/" + look.font + " " + p.s + " Tf <" + hex(rn.c) + "> Tj\n"; }); x += measure(p.t, font) * p.s; }); });
      out += "ET Q\n";
    } else if (text !== "" && font) {
      var multi = !!(ff & 4096) && !isCh, size = look.size, pad = 0, lines, lh = Math.max(1, font.asc - font.desc), i;
      if (multi) { if (size) lines = wrap(text, font, size, W - 2 * pad); else for (size = 12; size > 3.9; size -= 0.25) { lines = wrap(text, font, size, W - 2 * pad); if (lines.length * size * lh <= H + 1) break; } }
      else { lines = [text.replace(/[\r\n]+/g, " ")]; if (!size) { var mw = measure(lines[0], font) || 1; size = Math.max(2, Math.min(12, H / 1.333, W / mw)); } }
      var c = look.color && look.color[0] !== "T" ? look.color.slice(1) : [0], y = multi ? H - lh * size : (H - size * (font.asc + font.desc)) / 2;
      out += "q 0 0 " + W.toFixed(3) + " " + H.toFixed(3) + " re W n BT\n" + col(c);
      for (i = 0; i < lines.length; i++) {
        if (y < -size && !multi) break;
        var lw = measure(lines[i], font) * size, x = q === 1 ? (W - lw) / 2 : q === 2 ? W - pad - lw : pad;
        out += "1 0 0 1 " + x.toFixed(3) + " " + y.toFixed(3) + " Tm\n";
        runs(lines[i]).forEach(function (rn) { var fn = rn.f === 1 ? "ZaDb" : rn.f === 2 ? "Symb" : look.font, fo = fonts(fn); if (rn.f === 0 && !fo) { fn = "Fx"; res[fn] = font.ref; } else if (fo) res[fn] = fo.ref; out += "/" + fn + " " + size.toFixed(2) + " Tf <" + hex(rn.c) + "> Tj\n"; });
        y -= size * lh; if (multi && y < -size * 2) break;
      }
      out += "ET Q\n";
    }
    out += "EMC";
    var fd = C.obj({}); for (var k in res) fd.set(N(k), res[k]);
    var st = C.flateStream(out, { Type: "XObject", Subtype: "Form", BBox: [0, 0, W, H], Resources: { Font: fd, ProcSet: ["PDF", "Text"] } });
    return C.register(st);
  }

  // Apply the engine's delta (what differs from the opened PDF) and return the bytes of a new PDF.
  async function write(bytes, delta, images, progress, extraInfo) {
    var R = await read(bytes, progress), doc = R.doc, T = R.T, C = T.C, cat = doc.catalog, AF = T.get(cat, "AcroForm"), i;
    progress && progress("Writing your changes");
    var fonts = Fonts(T, T.get(AF, "DR")), refs = R.refs, dumpBy = new Map(); R.dump.fields.forEach(function (f) { dumpBy.set(f.n, f); });
    function str(s) { return /^[\x20-\x7e]*$/.test(s) ? P.PDFString.of(s.replace(/([\\()])/g, "\\$1")) : P.PDFHexString.fromText(s); }
    function longText(s) { var b = new Uint8Array(2 + s.length * 2); b[0] = 0xFE; b[1] = 0xFF; for (var j = 0; j < s.length; j++) { var c = s.charCodeAt(j); b[2 + 2 * j] = c >> 8; b[3 + 2 * j] = c & 255; } return C.register(C.flateStream(b)); }
    function toRef(s) { var m = /^(\d+) (\d+) R$/.exec(s || ""); return m ? P.PDFRef.of(Number(m[1]), Number(m[2])) : null; }
    var WK = ["Type", "Subtype", "Rect", "P", "F", "AP", "AS", "MK", "BS", "Border", "H", "A", "StructParent", "NM", "M", "OC"];
    function cloneD(d) { var o = P.PDFDict.withContext(C); d.entries().forEach(function (e) { o.set(e[0], e[1] instanceof P.PDFDict && !(e[1] instanceof P.PDFStream) ? cloneD(e[1]) : e[1] instanceof P.PDFArray ? cloneA(e[1]) : e[1]); }); return o; }
    function cloneA(a) { var o = P.PDFArray.withContext(C); for (var j = 0; j < a.size(); j++) { var x = a.get(j); o.push(x instanceof P.PDFDict && !(x instanceof P.PDFStream) ? cloneD(x) : x); } return o; }
    function dropRef(arr, ref) { if (!arr) return; for (var j = arr.size() - 1; j >= 0; j--) if (String(arr.get(j)) === String(ref)) arr.remove(j); }
    function annots(node) { var a = T.get(node, "Annots"); if (!a) { a = C.obj([]); node.set(N("Annots"), a); } return a; }
    // a field that is its own single widget becomes a parent with separate widgets
    function split(rec) {
      if (T.get(rec.dict, "Kids")) return;
      var w = P.PDFDict.withContext(C), wref; WK.forEach(function (k) { var v = rec.dict.get(N(k)); if (v !== undefined) { w.set(N(k), v); rec.dict.delete(N(k)); } });
      ["DA", "Q"].forEach(function (k) { var v = rec.dict.get(N(k)); if (v !== undefined) w.set(N(k), v); });
      w.set(N("Parent"), rec.ref); wref = C.register(w); rec.dict.set(N("Kids"), C.obj([wref]));
      R.pages.concat(R.templates).forEach(function (p) { var a = T.get(p.node, "Annots"); if (a) for (var j = 0; j < a.size(); j++) if (String(a.get(j)) === String(rec.ref)) a.set(j, wref); });
      rec.w = [{ ref: wref, dict: w }];
    }
    var tree = new Map();
    function nodeFor(path) {
      if (tree.has(path)) return tree.get(path);
      var parts = path.split("."), last = parts.pop(), par = parts.length ? nodeFor(parts.join(".")) : null, kids = par ? T.get(par.dict, "Kids") : T.get(AF, "Fields"), j;
      for (j = 0; j < kids.size(); j++) { var kd = C.lookup(kids.get(j)); if (kd instanceof P.PDFDict && T.text(kd.get(N("T"))) === last && T.get(kd, "Kids")) { var r0 = { ref: kids.get(j), dict: kd }; tree.set(path, r0); return r0; } }
      var d = C.obj({ Kids: [] }); d.set(N("T"), str(last)); if (par) d.set(N("Parent"), par.ref); var r = { ref: C.register(d), dict: d }; kids.push(r.ref); tree.set(path, r); return r;
    }
    var newPages = {}, tplBy = {}; R.templates.forEach(function (t) { tplBy[t.name] = t; });

    // removed fields first: a page that was removed and made again uses the same field names
    (delta.gone || []).forEach(function (n) {
      var rec = refs.get(n); if (!rec) return; var par = T.get(rec.dict, "Parent");
      dropRef(par ? T.get(par, "Kids") : T.get(AF, "Fields"), rec.ref); dropRef(T.get(AF, "CO"), rec.ref);
      rec.w.forEach(function (w) { R.pages.concat(R.templates).forEach(function (p) { dropRef(T.get(p.node, "Annots"), w.ref); }); });
      while (par && T.get(par, "Kids") && !T.get(par, "Kids").size()) { var up = T.get(par, "Parent"), pr = null, l = up ? T.get(up, "Kids") : T.get(AF, "Fields"); for (var j = 0; j < l.size(); j++) if (C.lookup(l.get(j)) === par) pr = l.get(j); if (pr) dropRef(l, pr); par = up; }
      refs.delete(n);
    });

    if (delta.pages) {
      progress && progress("Adding and removing pages");
      delta.pages.forEach(function (p) {
        if (p.id[0] === "o") { newPages[p.id] = R.pages[Number(p.id.slice(1))]; return; }
        var t = tplBy[p.t], node = P.PDFPageLeaf.fromMapWithContext(new Map(), C); t.node.entries().forEach(function (e) { if (e[0] !== N("Annots") && e[0] !== N("Parent")) node.set(e[0], e[1]); });
        node.set(N("Type"), N("Page")); node.set(N("TemplateInstantiated"), N(p.t)); node.set(N("Annots"), C.obj([])); newPages[p.id] = { ref: C.register(node), node: node };
      });
      // fields that exist only on added pages
      Object.keys(delta.added || {}).forEach(function (n) {
        var e = delta.f[n], base = refs.get(delta.added[n]), bd = dumpBy.get(delta.added[n]); if (!e || !base || !e.w) return;
        var parts = n.split("."), last = parts.pop(), par = nodeFor(parts.join(".")), d = P.PDFDict.withContext(C), rec = { ref: null, dict: d, w: [] };
        base.dict.entries().forEach(function (x) { var k = x[0].decodeText(); if (k !== "Kids" && k !== "Parent" && k !== "T" && WK.indexOf(k) < 0) d.set(x[0], x[1] instanceof P.PDFDict && !(x[1] instanceof P.PDFStream) ? cloneD(x[1]) : x[1]); });
        d.set(N("T"), str(last)); d.set(N("Parent"), par.ref); d.set(N("FT"), N(bd.ty === "text" ? "Tx" : /box$/.test(bd.ty) && bd.ty !== "checkbox" ? "Ch" : "Btn")); d.set(N("Ff"), P.PDFNumber.of(bd.ff)); if (bd.da) d.set(N("DA"), str(bd.da));
        rec.ref = C.register(d); T.get(par.dict, "Kids").push(rec.ref); d.set(N("Kids"), C.obj([]));
        refs.set(n, rec); dumpBy.set(n, bd);
      });
      // widgets: rebuild each touched field's list
      Object.keys(delta.f).forEach(function (n) {
        var e = delta.f[n], rec = refs.get(n), bd = dumpBy.get(n); if (!e.w || !rec) return;
        var isNew = !!(delta.added && delta.added[n]), src = isNew ? refs.get(delta.added[n]) : rec, spawned = e.w.some(function (w) { return w.sp; });
        if (!isNew && !spawned && e.w.length === rec.w.length) return;
        if (!isNew) split(rec); var kids = T.get(rec.dict, "Kids"), list = [];
        var orig = rec.w.slice(), od = bd.w, used = {};
        e.w.forEach(function (w) {
          if (!w.sp) { for (var j = 0; j < orig.length; j++) if (!used[j] && od[j] && od[j].t === w.t && (od[j].p === -1) === (w.p === -1)) { used[j] = 1; list.push(orig[j]); return; } return; }
          var from = (src.w[w.of] || src.w[0]).dict, nd = P.PDFDict.withContext(C); WK.forEach(function (k) { var v = from.get(N(k)); if (v !== undefined && k !== "P" && k !== "NM") nd.set(N(k), v instanceof P.PDFDict && !(v instanceof P.PDFStream) ? cloneD(v) : v); });
          if (from.get(N("DA"))) nd.set(N("DA"), from.get(N("DA")));
          var pg = newPages[w.sp]; if (!pg) return; nd.set(N("Parent"), rec.ref); nd.set(N("P"), pg.ref); var nr = C.register(nd); annots(pg.node).push(nr); list.push({ ref: nr, dict: nd });
        });
        orig.forEach(function (o, j) { if (!used[j] && !isNew) { dropRef(kids, o.ref); R.pages.forEach(function (p) { dropRef(T.get(p.node, "Annots"), o.ref); }); } });
        while (kids.size()) kids.remove(0); list.forEach(function (x) { kids.push(x.ref); }); rec.w = list;
      });
      // page tree, flattened
      var root = T.get(cat, "Pages"), rootRef = cat.get(N("Pages")), kids = C.obj([]);
      delta.pages.forEach(function (p) { var q = newPages[p.id]; if (!q) return; ["MediaBox", "CropBox", "Resources", "Rotate"].forEach(function (k) { if (q.node.get(N(k)) === undefined) { var d = T.get(q.node, "Parent"), g = 0; while (d && g++ < 20) { if (d.get(N(k)) !== undefined) { q.node.set(N(k), d.get(N(k))); break; } d = T.get(d, "Parent"); } } }); q.node.set(N("Parent"), rootRef); kids.push(q.ref); });
      root.set(N("Kids"), kids); root.set(N("Count"), P.PDFNumber.of(kids.size()));
    }
    progress && progress("Drawing the changed fields");
    var pics = {};
    for (var pid in images || {}) {
      var im = images[pid], emb = /png/i.test(im.type) ? await doc.embedPng(im.bytes) : await doc.embedJpg(im.bytes); await emb.embed();
      var fx = C.flateStream("q " + emb.width + " 0 0 " + emb.height + " 0 0 cm /Im Do Q", { Type: "XObject", Subtype: "Form", BBox: [0, 0, emb.width, emb.height], Resources: { XObject: { Im: emb.ref } } }); pics[pid] = { ref: C.register(fx), w: emb.width, h: emb.height };
    }
    var names = Object.keys(delta.f);
    for (i = 0; i < names.length; i++) {
      var n = names[i], e = delta.f[n], rec = refs.get(n), bd = dumpBy.get(n); if (!rec || !bd) continue;
      var d = rec.dict, b = e.b, check = bd.ty === "checkbox" || bd.ty === "radiobutton", fresh = !!(delta.added && delta.added[n]);
      if (check) {
        var on = e.v !== "Off" && e.v !== ""; d.set(N("V"), N(on ? e.v : "Off"));
        rec.w.forEach(function (w, j) { var ow = (e.w || bd.w)[j] || bd.w[0]; w.dict.set(N("AS"), N(on ? (ow && ow.on) || e.v : "Off")); });
      } else if (bd.ty !== "button") {
        if ((b & 1) || fresh) { var old = C.lookup(d.get(N("V"))); d.set(N("V"), e.v.length > 20000 || old instanceof P.PDFRawStream && e.v.length > 2000 ? longText(e.v) : str(e.v)); d.delete(N("RV")); if (bd.ty !== "text") d.delete(N("I")); }
        else if (b & 1) d.delete(N("RV"));
      }
      if (e.tu !== undefined) { if (e.tu) d.set(N("TU"), str(e.tu)); else d.delete(N("TU")); }
      if (e.tm !== undefined) { if (e.tm) d.set(N("TM"), e.tm.length > 20000 ? P.PDFHexString.fromText(e.tm) : str(e.tm)); else d.delete(N("TM")); }
      if (e.dv !== undefined && !check && bd.ty !== "button" && e.dv !== bd.dv) d.set(N("DV"), str(e.dv));
      if (e.op) d.set(N("Opt"), C.obj(e.op.map(function (o) { return typeof o === "string" ? str(o) : C.obj([str(o[1]), str(o[0])]); })));
      if (e.ff !== undefined) d.set(N("Ff"), P.PDFNumber.of(e.ff));
      if (e.lk) { var lc = e.lk.color && e.lk.color[0] !== "T" ? e.lk.color.slice(1) : [0], da = str("/" + e.lk.font + " " + e.lk.size + " Tf " + lc.join(" ") + " " + (["", "g", "", "rg", "k"][lc.length] || "g")); d.set(N("DA"), da); if (String([e.lk.font, e.lk.size, lc]) !== String((function (o) { return [o.font, o.size, o.color.slice(1)]; })(parseLook(bd.da)))) rec.w.forEach(function (w) { if (w.dict !== d && w.dict.get(N("DA")) !== undefined) w.dict.set(N("DA"), da); }); if (e.q) d.set(N("Q"), P.PDFNumber.of(e.q)); }
      if (e.ax) { var AA = T.get(d, "AA"); if (!AA) { AA = C.obj({}); d.set(N("AA"), AA); } for (var k in e.ax) { if (e.ax[k].trim()) { var act = C.obj({ S: "JavaScript" }); act.set(N("JS"), str(e.ax[k])); AA.set(N(k), act); } else AA.delete(N(k)); } }
      if (e.w) rec.w.forEach(function (w, j) {
        var s = e.w[j]; if (!s) return; w.dict.set(N("F"), P.PDFNumber.of(s.F)); w.dict.set(N("Rect"), C.obj(s.r));
        var o = bd.w[s.of !== undefined ? s.of : j] || bd.w[0] || {}, need = String(s.bg || "") !== String(o.bg || "") || String(s.bc || "") !== String(o.bc || "") || s.ca !== o.ca || s.ic !== o.ic || s.img, mk = T.get(w.dict, "MK");
        if (need) { if (!mk) { mk = C.obj({}); w.dict.set(N("MK"), mk); } if (s.bg) mk.set(N("BG"), C.obj(s.bg)); if (s.bc) mk.set(N("BC"), C.obj(s.bc)); if (s.ca !== undefined && s.ca !== o.ca) mk.set(N("CA"), str(s.ca)); }
        var ic = s.img && pics[s.img] ? pics[s.img].ref : toRef(s.ic), ap = s.img && pics[s.img] ? fitPic(pics[s.img], s.r) : toRef(s.ap);
        if (bd.ty === "button" && (s.img || s.ic !== o.ic || s.ap !== o.ap)) { if (ic) { if (!mk) { mk = C.obj({}); w.dict.set(N("MK"), mk); } mk.set(N("I"), ic); } if (ap) w.dict.set(N("AP"), C.obj({ N: ap })); }
      });
      if (!check && bd.ty !== "button" && e.v.length < 20000) {
        var lk0 = e.lk || parseLook(bd.da), ws = e.w || bd.w;
        rec.w.forEach(function (w, j) { var s = ws[j]; if (!s || Math.abs(s.r[2] - s.r[0]) < 1) return; var lk = styleOf(lk0, bd.da, s.da); w.dict.set(N("AP"), C.obj({ N: appearance(T, fonts, s, lk, e.q === undefined ? bd.q || 0 : e.q, e.ff === undefined ? bd.ff : e.ff, String(e.x === undefined ? e.v : e.x), bd.ty !== "text", e.rv) })); });
      }
    }
    function fitPic(p, r) { var W = r[2] - r[0], H = r[3] - r[1], k = Math.min(W / p.w, H / p.h), x = (W - p.w * k) / 2, y = (H - p.h * k) / 2; return C.register(C.flateStream("q " + [k, 0, 0, k, x, y].map(function (v) { return v.toFixed(5); }).join(" ") + " cm /Ic Do Q", { Type: "XObject", Subtype: "Form", BBox: [0, 0, W, H], Resources: { XObject: { Ic: p.ref } } })); }
    if (delta.order) { var co = C.obj([]); delta.order.forEach(function (n) { var r = refs.get(n); if (r) co.push(r.ref); }); AF.set(N("CO"), co); }
    if (extraInfo) { var inf = C.lookup(C.trailerInfo.Info); if (inf instanceof P.PDFDict) for (var ek in extraInfo) inf.set(N(ek), str(extraInfo[ek])); }
    progress && progress("Saving the PDF");
    return doc.save({ useObjectStreams: true, updateFieldAppearances: false, addDefaultPage: false, objectsPerTick: 400 });
  }
  // a widget may have its own text style; it counts unless the sheet has changed the field's style since
  function styleOf(lk, da, wda) { if (!wda || wda === da) return lk; var o = parseLook(da); return String([lk.font, lk.size, lk.color]) === String([o.font, o.size, o.color]) ? parseLook(wda) : lk; }
  function parseLook(da) { var m = /\/(\S+)\s+([\d.]+)\s+Tf/.exec(da || ""), c = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg|([\d.]+)\s+g\b/.exec(da || ""); return { font: m ? m[1] : "Helv", size: m ? Number(m[2]) : 0, color: c ? (c[4] !== undefined ? ["G", Number(c[4])] : ["RGB", Number(c[1]), Number(c[2]), Number(c[3])]) : ["G", 0] }; }
  return { look: parseLook, richLines: richLines, styleOf: styleOf, read: read, write: write, parts: parts, tools: ctxTools, name: N, open: open, hex: hex };
})();
if (typeof module !== "undefined") module.exports = PdfIO;
