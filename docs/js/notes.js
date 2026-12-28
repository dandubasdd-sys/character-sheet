/* notes.js: notes for each session, and the key notes saved from them (items, abilities, people, places, quests).
   They are kept beside the character, not in its history, so going back to an earlier point never loses a note. */
"use strict";
const KT = [["item", "Item", "Items"], ["ability", "Ability", "Abilities"], ["person", "Person", "People"], ["place", "Place", "Places"], ["quest", "Quest", "Quests"], ["other", "Other", "Other"]], ktn = (y, n) => (KT.find((x) => x[0] === y) || KT[5])[n || 1];
const NF = { cur: "", y: "", all: false, q: "" };
const day = (t) => { const d = t ? new Date(t) : new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const dayName = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); return m ? new Date(m[1], m[2] - 1, m[3]).toLocaleDateString([], { day: "numeric", month: "short", year: Number(m[1]) === new Date().getFullYear() ? undefined : "numeric" }) : ""; };
const Notes = {
  t: 0, tp: 0, busy: false, err: "", names: null,
  get N() { const r = S.rec; if (!r.notes) r.notes = { s: {}, k: {} }; return r.notes; },
  sessions() { const o = this.N.s; return Object.keys(o).filter((i) => !o[i].del).map((i) => Object.assign({ i }, o[i])).sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.at || 0) - (a.at || 0)); },
  keys() { const o = this.N.k; return Object.keys(o).filter((i) => !o[i].del).map((i) => Object.assign({ i }, o[i])).sort((a, b) => (b.at || 0) - (a.at || 0)); },
  waiting() { if (!S.rec || !S.rec.notes) return false; for (const k of ["s", "k"]) for (const i in S.rec.notes[k]) if (S.rec.notes[k][i].p) return true; return false; },
  touch(k, i, ms) { const o = this.N[k][i]; o.t = Date.now(); o.p = 1; Save.show("saving"); clearTimeout(this.t); this.t = setTimeout(() => this.save(), ms === undefined ? 500 : ms); },
  async save() { clearTimeout(this.t); this.t = 0; if (!S.id || !S.rec) return; try { await Store.put("chars", S.id, S.rec); if (!Cloud.on) Save.show("saved"); } catch (e) { console.error(e); Save.show("failed"); } clearTimeout(this.tp); this.tp = setTimeout(() => this.push(), 1200); },
  // send notes that changed; one at a time, and never over something this device has not read yet
  async push() {
    if (!Cloud.on || this.busy || !S.rec || !S.rec.notes || !Cloud.seen) return; this.busy = true; const id = S.id, N = S.rec.notes; let any = false;
    try { for (const k of ["s", "k"]) for (const i in N[k]) {
      if (!N[k][i].p) continue; const ref = Cloud.noteRef(id, k, i), s = await ref.get(); if (s.metadata.fromCache) throw { code: "unavailable", message: "no fresh copy" }; if (id !== S.id || N !== S.rec.notes) break; if (s.exists && this.take(k, i, s.data())) any = true;
      const o = N[k][i]; if (!o.p) continue; const t = o.t, on = o.b, b = Object.assign(nBare(o), { dn: Cloud.dn, n: (o.n || 0) + 1, a: (o.a || []).slice(0, 24) }); o.m = (o.m || []).concat(t).slice(-8); nSeen(o, b); await ref.set(b); if (o.b === on) took(o, b); if (o.t === t) delete o.p; any = true;
    } this.err = ""; }
    catch (e) { console.warn("notes", e); if (e && /invalid_argument|not_granted|revoked/.test(e.code)) this.err = ""; else { this.err = "wait"; clearTimeout(this.tp); this.tp = setTimeout(() => this.push(), 12000); } }
    this.busy = false; if (any && id === S.id) await Store.put("chars", id, S.rec).catch(() => {}); if (!this.err && this.waiting() && Cloud.on) { clearTimeout(this.tp); this.tp = setTimeout(() => this.push(), 1500); } Save.show(Save.state === "saving" && !this.t ? "saved" : Save.state); if (this.redraw) { this.redraw = false; if (S.view === "sessions") UI.draw(); }
  },
  // one note as the account has it now. Most of what arrives is this device's own last save coming back, often after more has been typed: that is never merged. True if the note here changed
  take(k, i, r) {
    const L = this.N[k], l = L[i], theirs = () => { const o = (L[i] = Object.assign({}, r)); if (l) { o.h = l.h; o.m = l.m; } o.a = []; took(o, r); this.redraw = true; return true; }; if (!l) return theirs();
    if (r.t === l.t || (l.m || []).includes(r.t) || (l.a || []).includes(r.t)) { if (r.t === l.t) took(l, r); else nSeen(l, r); return false; }
    // does that version include everything last seen here? a lists the versions it was built on; one from before this list existed, or far ahead, counts as yes
    const a = r.a || [], knows = a.includes(l.b), ahead = knows || !r.n || r.n - a.length > (l.n || 0); if (!l.p && (k === "k" || ahead)) return theirs();
    if (k === "s" && !r.del && !l.del) {
      const h = (l.h || []).slice().reverse(), com = h.filter((x) => a.includes(x.t)), old = com[0] || (ahead && h.find((x) => x.t === l.b)) || null, f = {}; for (const n of ["title", "date"]) f[n] = old && l[n] === old.f[n] ? r[n] : l[n];
      f.text = merge3(old && com.slice(1).reduce((x, y) => nUnion(x, y.f.text), old.f.text), l.text || "", r.text || "", !com.length); // every version both have in common counts as "already known"
      const sent = (l.m || []).slice(-1)[0]; if (knows && (!sent || a.includes(sent)) && f.title === r.title && f.date === r.date && sameLines(f.text, r.text || "")) return theirs(); took(l, r); Object.assign(l, f, { t: Math.max(Date.now(), l.t + 1), p: 1 }); return (this.redraw = true);
    }
    if (r.t > l.t) return theirs(); took(l, r); l.p = 1; return false;
  },
  merge(k, docs) {
    const L = this.N[k], seen = {}; let ch = false; for (const d of docs) { seen[d.id] = 1; if (this.take(k, d.id, d.data())) ch = true; }
    for (const i in L) if (!seen[i] && !L[i].p && !L[i].del) L[i].p = 1; // not stored yet
    if (ch) { this.save(); this.redraw = false; if (S.view === "sessions") UI.draw(); } else if (this.waiting()) this.push();
  },
  pack() { const o = { s: {}, k: {} }; if (!S.rec.notes) return null; for (const k of ["s", "k"]) for (const i in S.rec.notes[k]) { const x = S.rec.notes[k][i]; if (x.del) continue; o[k][i] = nBare(x); } return Object.keys(o.s).length + Object.keys(o.k).length ? o : null; },
  unpack(o) { if (!o || !o.s || !o.k) return null; const r = { s: {}, k: {} }; for (const k of ["s", "k"]) for (const i in o[k]) r[k][i] = Object.assign({}, o[k][i], { p: 1 }); return r; },
  // ----- sessions -----
  nextTitle() { const n = this.sessions().map((s) => /(\d+)\s*$/.exec(s.title || "") || /session\s+(\d+)/i.exec(s.title || "")).filter(Boolean).map((m) => Number(m[1])); return "Session " + ((n.length ? Math.max(...n) : 0) + 1); },
  add() { const i = rid(); this.N.s[i] = { title: this.nextTitle(), date: day(), text: "", at: Date.now(), t: 0 }; this.touch("s", i); return i; },
  current() { const l = this.sessions(); if (!l.some((s) => s.i === NF.cur)) NF.cur = l.length ? l[0].i : ""; return NF.cur; },
  key(y, name, text, s, x) { const i = rid(); this.N.k[i] = Object.assign({ y, name: name.trim().slice(0, 120), text: (text || "").trim().slice(0, 4000), s: s || "", at: Date.now(), t: 0 }, x); this.touch("k", i); return i; }
};
// leaving with something not saved yet: the browser may stop a normal save half way, so the open session is also put where it is written at once
Notes.leave = function () { if (!this.t || !S.rec) return; const s = this.N.s[NF.cur]; if (s && !s.del) pref.set("nleft", { id: S.id, i: NF.cur, title: s.title, date: s.date, text: s.text, at: s.at, t: s.t }); this.save(); };
Notes.back = function () { const d = pref.get("nleft", null); if (!d || d.id !== S.id) return; pref.set("nleft", null); const s = this.N.s[d.i]; if (s ? s.del || s.t >= d.t : !d.text) return; this.N.s[d.i] = Object.assign({}, s, { title: d.title, date: d.date, text: d.text, at: d.at, t: d.t, p: 1 }); this.save(); };
addEventListener("pagehide", () => Notes.leave()); document.addEventListener("visibilitychange", () => { if (document.hidden) Notes.leave(); });

// kept only on this device: p waiting to be sent, b the version last seen in the account, h the text of the last few versions, m times of this device's own saves
// kept with each version in the account: n how many came before it, a the versions it was built on
const NLOC = ["p", "b", "h", "m", "a", "n", "dn"], nBare = (o) => { const b = Object.assign({}, o); NLOC.forEach((n) => delete b[n]); return b; }, nLines = (s) => String(s || "").replace(/\r\n?/g, "\n").split("\n");
const nPart = (r) => ({ text: r.text || "", title: r.title || "", date: r.date || "" }), nSort = (s) => nLines(s).sort().join("\n"), sameLines = (a, b) => a === b || nSort(a) === nSort(b);
function nSeen(l, r) { if (r.title === undefined) return; if (!(l.h || []).some((x) => x.t === r.t)) l.h = (l.h || []).concat({ t: r.t, f: nPart(r) }).slice(-10); }
function took(l, r) { nSeen(l, r); l.b = r.t; l.n = Math.max(l.n || 0, r.n || 0); l.a = [...new Set([r.t, ...[...(l.a || []), ...(r.a || [])].sort((x, y) => y - x)])].slice(0, 30); }
// which lines of a are still there in b, as pairs of positions
function nKept(a, b) {
  let s = 0, x = a.length, y = b.length; const o = []; while (s < x && s < y && a[s] === b[s]) { o.push([s, s]); s++; } const tail = []; while (x > s && y > s && a[x - 1] === b[y - 1]) { x--; y--; tail.unshift([x, y]); }
  const n = x - s, m = y - s; if (n && m && n * m < 4e6) { const T = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = a[s + i] === b[s + j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]); for (let i = 0, j = 0; i < n && j < m; ) if (a[s + i] === b[s + j]) { o.push([s + i, s + j]); i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++; }
  return o.concat(tail);
}
// all lines of x and y, in order
function nUnion(x, y) { const A = nLines(x), B = nLines(y), o = []; let i = 0, j = 0; for (const [p, q] of nKept(A, B).concat([[A.length, B.length]])) { o.push(...A.slice(i, p), ...B.slice(j, q)); if (p < A.length) o.push(A[p]); i = p + 1; j = q + 1; } return o.join("\n"); }
// both devices changed the lines b: mine are a, theirs r. Lines either one removed go; new ones are all kept, but a line that only grew is kept once
function nBoth(a, r, b) {
  const o = []; let at = -1; a.forEach((z) => { if (z.trim() && b.includes(z) && !r.includes(z)) { if (at < 0) at = o.length; } else o.push(z); });
  let top = b.some((z) => r.includes(z)), ti = 0; r.forEach((q) => { const v = q.trim(); if (b.includes(q)) top = false; if (!v || b.includes(q) || o.some((z) => z.trim() === v || z.trim().startsWith(v))) return; const i = o.findIndex((z) => z.trim().length > 3 && v.startsWith(z.trim())); if (i >= 0) o[i] = q; else if (top) { o.splice(ti++, 0, q); at += at >= 0 ? 1 : 0; } else if (at >= 0) o.splice(at++, 0, q); else o.push(q); }); return o;
}
// two versions of notes that both started as old (null if that is not known). loose: old is only a guess, so half-typed lines may be in either
function merge3(old, mine, theirs, loose) {
  if (mine === theirs) return mine; let A = nLines(mine), R = nLines(theirs); const B = old === null || old === undefined ? null : nLines(old), eq = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
  if (!B) return nBoth(A, R, []).join("\n"); if (eq(A, B)) return theirs; if (eq(R, B)) return mine;
  // a line both sides already have, wherever it is, comes in once
  const isNew = (z) => z.trim() && !B.includes(z); R = R.filter((v) => !isNew(v) || !A.some((z) => isNew(z) && (z === v || (loose && z.startsWith(v.trim()))))); if (loose) A = A.filter((z) => !isNew(z) || !R.some((v) => isNew(v) && v !== z && v.startsWith(z.trim())));
  const ka = new Map(nKept(B, A)), kr = new Map(nKept(B, R)), out = []; let i = 0, x = 0, y = 0;
  for (let n = 0; n <= B.length; n++) { const end = n === B.length; if (!end && !(ka.has(n) && kr.has(n))) continue; const p = end ? A.length : ka.get(n), q = end ? R.length : kr.get(n), a = A.slice(x, p), r = R.slice(y, q), b = B.slice(i, n); out.push(...(eq(a, b) ? r : eq(r, b) || eq(a, r) ? a : nBoth(a, r, b))); if (!end) out.push(B[n]); i = n + 1; x = p + 1; y = q + 1; }
  // whatever moved about: a line both have, or that one of them wrote, is there, and no more often than in either
  for (const [M, O] of [[A, R], [R, A]]) M.forEach((z, at) => { if (!z.trim() || (B.includes(z) && !O.includes(z)) || out.some((v) => v.startsWith(z))) return; let k = at - 1; while (k >= 0 && !out.includes(M[k])) k--; out.splice(k < 0 ? 0 : out.indexOf(M[k]) + 1, 0, z); });
  const count = (l, z) => l.filter((v) => v === z).length; for (let k = out.length - 1; k >= 0; k--) if (out[k].trim() && count(out, out[k]) > Math.max(1, count(A, out[k]), count(R, out[k]))) out.splice(k, 1);
  return out.join("\n");
}
// "Cloak of Elvenkind: grey, from the crypt" becomes a name and a detail
const TAG = /^\s*(?:[-*•–]\s*)?(items?|loot|treasure|abilit(?:y|ies)|features?|feats?|spells?|npcs?|persons?|people|places?|locations?|quests?|hooks?|to-?do)\s*[:–-]\s*(.+)$/i;
const tagType = (t) => { t = t.toLowerCase(); return /^(item|loot|treas)/.test(t) ? "item" : /^(abil|feat|spell)/.test(t) ? "ability" : /^(npc|person|people)/.test(t) ? "person" : /^(place|loc)/.test(t) ? "place" : "quest"; };
function splitKey(s) {
  s = s.replace(/\r/g, "").trim(); const g = TAG.exec(s.split("\n")[0]); if (g) s = g[2] + s.slice(s.split("\n")[0].length); s = s.replace(/^\s*[-*•–]\s*/, ""); const l = s.split("\n"), a = l[0].trim(), rest = l.slice(1).join("\n").trim();
  const m = /^(.{2,70}?)(?::\s+|\s+[–—-]\s+|,\s+(?=an? |the |which |who |that ))(.+)$/.exec(a); if (m) return [m[1].trim(), (m[2] + "\n" + rest).trim()]; if (a.length <= 70) return [a.replace(/[.;,]$/, ""), rest];
  return [a.slice(0, 60).replace(/\s\S*$/, "") + "…", s];
}
const esr = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ACQ = /\b(finds?|found|gets?|got|gains?|gained|receives?|received|gives?|gave|given|buys?|bought|loots?|looted|takes?|took|picks? up|picked up|rewards?|rewarded|stole|steals?|acquires?|acquired|crafted|made|identified|earned|paid us)\b/i, LRN = /\b(learn(?:s|ed|t)?|gain(?:s|ed)?|cop(?:y|ies|ied)|scribed?|unlock(?:s|ed)?|can now|new (?:spell|feat|ability|cantrip)|took)\b/i;
const COIN = { p: "Platinum Pieces", g: "Gold Pieces", e: "Electrum Pieces", s: "Silver Pieces", c: "Copper Pieces" };
async function noteNames() {
  if (Notes.names && Notes.names.id === S.id) return Notes.names; const o = await Eng.query("__names()"), base = (x) => plain(x).replace(/\s*[[(].*$/, "").split(/,\s/)[0].trim(), rx = (l, min) => { const u = [...new Set(l.map(base))].filter((x) => x.length >= min && !/\+\d/.test(x)).sort((a, b) => b.length - a.length); return u.length ? new RegExp("(?<![\\p{L}\\p{N}'])(" + u.map((x) => esr(x).replace(/['’]/g, "['’]")).join("|") + ")(?:e?s)?(?![\\p{L}\\p{N}])", "giu") : /$^/g; };
  const arms = new Set(o.weapon.concat(o.armor, o.gear).map((x) => base(x).toLowerCase())), canon = new Map(); ["magic", "weapon", "armor", "gear", "feat", "spell"].forEach((k) => o[k].forEach((x) => { const b = base(x); if (!canon.has(b.toLowerCase())) canon.set(b.toLowerCase(), b); }));
  return (Notes.names = { id: S.id, canon, magic: rx(o.magic.filter((x) => !arms.has(base(x).toLowerCase())), 5), arms: rx(o.weapon.concat(o.armor), 3), gear: rx(o.gear, 4), feat: rx(o.feat, 5), spell: rx(o.spell, 3), sets: { magic: new Set(o.magic.map((x) => base(x).toLowerCase())), weapon: new Set(o.weapon.map((x) => base(x).toLowerCase())), feat: new Set(o.feat.map((x) => base(x).toLowerCase())), spell: new Set(o.spell.map((x) => base(x).toLowerCase())) } });
}
// what in these notes looks worth saving
function spot(text, nm, skip) {
  const out = [], had = new Set(skip.map((x) => x.toLowerCase())), put = (y, name, line, x) => { const k = name.toLowerCase(); if (had.has(k) || out.length >= 12) return; had.add(k); const t = line.replace(/^\s*[-*•–]\s*/, "").trim(); out.push(Object.assign({ y, name, text: t.toLowerCase() === k ? "" : t }, x)); }, can = (m) => (nm.canon.get(m.toLowerCase().replace(/’/g, "'")) || cap1(m));
  text.split("\n").flatMap((l) => (TAG.test(l) ? [l] : l.replace(/([.!?])\s+/g, "$1\n").split("\n"))).forEach((l) => {
    if (!l.trim()) return; const g = TAG.exec(l); if (g) { const [a, b] = splitKey(l); return put(tagType(g[1]), a, b || "", {}); } if (!nm) return; const got = ACQ.test(l), learn = LRN.test(l); let used = l;
    for (const m of l.matchAll(nm.arms)) { const at = m.index, z = at + m[0].length, q = /\+([123])\s+(?:[\p{L}]+\s+)?$/u.exec(l.slice(0, at)) || /^,?\s*\+([123])\b/.exec(l.slice(z)); if (q) { put("item", "+" + q[1] + " " + can(m[1]), l); used = used.replace(m[1], ""); } }
    for (const m of used.matchAll(nm.magic)) { if (/\s/.test(m[1]) || got) put("item", can(m[1]), l); used = used.replace(m[1], ""); }
    for (const m of l.matchAll(/\bscroll of ([\p{L}' ]{3,40})/giu)) { nm.spell.lastIndex = 0; const a = nm.spell.exec(m[1]); if (a) { put("item", "Scroll of " + can(a[1]), l); used = used.replace(a[1], ""); } }
    if (got) { for (const m of l.matchAll(/(\d[\d,]*)\s*(pp|gp|ep|sp|cp|platinum|gold|electrum|silver|copper)\b/gi)) put("item", m[1] + " " + { p: "pp", g: "gp", e: "ep", s: "sp", c: "cp" }[m[2][0].toLowerCase()], l); for (const m of used.matchAll(nm.arms)) put("item", can(m[1]), l); for (const m of used.matchAll(nm.gear)) put("item", can(m[1]), l); }
    if (learn) { for (const m of used.matchAll(nm.spell)) if (/spell|cantrip|cop(y|ied)|scrib|learn/i.test(l)) put("ability", can(m[1]), l); for (const m of used.matchAll(nm.feat)) if (/feat|learn|gain|unlock/i.test(l)) put("ability", can(m[1]), l); }
  }); return out;
}
let SUG = [], sugFor = "";
async function sugDraw(force) {
  const el = $("#nsug"), s = Notes.N.s[NF.cur]; if (!el || !s) return; const sig = NF.cur + "|" + s.text + "|" + Notes.keys().length + "|" + (s.no || []).length; if (!force && sig === sugFor && el.childElementCount) return; let nm = null; try { nm = await noteNames(); } catch (e) { console.warn(e); } if (!$("#nsug") || NF.cur === "" || Notes.N.s[NF.cur] !== s) return; sugFor = sig;
  SUG = s.text ? spot(s.text, nm, Notes.keys().map((k) => k.name).concat(s.no || [])) : [];
  $("#nsug").innerHTML = SUG.length ? "<h3>Spotted in these notes</h3><p class=\"hint\">Tap to save as a key note.</p>" + '<div class="chips">' + SUG.map((x, i) => '<span class="sg">' + btn("nsug", "<small>" + ktn(x.y) + "</small> " + esc(x.name), "", { i }) + named(btn("nsugx", "✕", "", { i }), "Ignore " + x.name) + "</span>").join("") + "</div>" : "";
}

Views.sessions = () => {
  const l = Notes.sessions(), cur = Notes.current(), s = cur && Notes.N.s[cur], ks = Notes.keys();
  if (!s) return '<div class="blank"><h2>Session notes</h2><p>Start a page for each session and type as you play. Anything worth keeping, such as a new item, an ability or a name, can be saved as a key note and added to your sheet from there.</p>' + btn("nnew", "Start session notes", "main") + "</div>" + (ks.length ? keyPanel(ks, "") : "");
  setTimeout(() => { grow(); sugDraw(); });
  const side = '<div class="nl">' + btn("nnew", "New session", "main") + '<div class="nls">' + l.map((x) => '<button type="button" data-a="nopen" data-i="' + x.i + '"' + (x.i === cur ? ' aria-current="true"' : "") + "><b>" + (esc(x.title) || "Untitled") + "</b><small>" + esc(dayName(x.date)) + "</small></button>").join("") + '</div><label class="nsl"><span>Session</span><select id="nsel">' + l.map((x) => '<option value="' + x.i + '"' + (x.i === cur ? " selected" : "") + ">" + (esc(x.title) || "Untitled") + (x.date ? ", " + esc(dayName(x.date)) : "") + "</option>").join("") + "</select></label></div>";
  return '<div class="ses" data-cur="' + cur + '">' + side + '<div class="ne">' + card("Notes", '<div class="nh"><label class="fl"><span>Title</span><input id="nt-title" data-live maxlength="120" value="' + esc(s.title) + '"></label><label class="fl"><span>Date</span><input id="nt-date" data-live type="date" value="' + esc(s.date) + '"></label></div><textarea id="nt-text" data-live rows="9" maxlength="60000" aria-label="Session notes" placeholder="What happened? Type as you play.">' + esc(s.text) + '</textarea><div class="nsv" role="group" aria-label="Save as a key note"><span>Save selected text, or the line you are on, as</span><div class="chips">' + KT.map(([y, t]) => btn("nkey", t, "", { y })).join("") + '</div></div><div id="nsug"></div>') +
    '<div class="btns">' + btn("npdf", s.pdf ? "Update the PDF notes page" : "Copy to a PDF notes page", "") + btn("ndels", "Delete session", "lnk") + "</div></div>" + keyPanel(ks, cur) + "</div>";
};
function keyPanel(ks, cur) {
  const all = NF.all || !cur, here = all ? ks : ks.filter((k) => k.s === cur), q = NF.q.toLowerCase(), l = here.filter((k) => (!NF.y || k.y === NF.y) && (!q || (k.name + " " + k.text).toLowerCase().includes(q))), nS = Notes.N.s, cnt = KT.map(([y, , t]) => [y, t, here.filter((k) => k.y === y).length]).filter((x) => x[2]);
  return '<div class="nk">' + card("Key notes", (cur ? '<div class="chips"><button type="button" data-a="nall" data-v="" class="' + (all ? "" : "on") + '" aria-pressed="' + !all + '">This session</button><button type="button" data-a="nall" data-v="1" class="' + (all ? "on" : "") + '" aria-pressed="' + all + '">All sessions <small>' + ks.length + "</small></button></div>" : "") + (cnt.length > 1 || NF.y ? '<div class="chips flt">' + [["", "All"]].concat(cnt).map(([y, t, n]) => '<button type="button" data-a="nty" data-v="' + y + '" class="' + (NF.y === y ? "on" : "") + '" aria-pressed="' + (NF.y === y) + '">' + t + (n ? " <small>" + n + "</small>" : "") + "</button>").join("") + "</div>" : "") + (all && ks.length > 6 ? '<div class="filt"><input type="search" id="nq" placeholder="Search key notes" aria-label="Search key notes" value="' + esc(NF.q) + '"></div>' : "") +
    (l.length ? '<div class="kns">' + l.map((k) => '<article class="kn' + (k.done ? " done" : "") + '"><p><small>' + ktn(k.y) + "</small><b>" + esc(k.name) + "</b></p>" + (k.text ? '<p class="long">' + esc(k.text) + "</p>" : "") + '<p class="kf">' + [all && nS[k.s] && !nS[k.s].del ? esc(nS[k.s].title) : "", k.on ? "On the sheet: " + esc(k.on) : ""].filter(Boolean).join(" · ") + '</p><div class="btns">' + (k.y === "quest" ? btn("ndone", k.done ? "Reopen" : "Mark done", "sm", { i: k.i }) : "") + (k.on || !/^(item|ability)$/.test(k.y) ? "" : btn("nsheet", "Add to sheet", "sm", { i: k.i })) + btn("nedit", "Edit", "sm", { i: k.i }) + "</div></article>").join("") + "</div>" : '<p class="emp">' + (q || NF.y ? "No key notes match." : cur && !all ? "None from this session yet. Select some text in your notes and choose what it is." : "No key notes yet.") + "</p>"), btn("nadd", "Add", "sm")) + "</div>";
}
function grow() { const t = $("#nt-text"); if (!t) return; if (t._v === undefined) t._v = t.value; const y = scrollY; t.style.height = "auto"; t.style.height = Math.max(220, t.scrollHeight + 4) + "px"; if (scrollY !== y) scrollTo(0, y); }

// redraw round the open session: the lists change, the boxes being typed in stay
let composing = false;
function notesPatch(m, h) {
  const a = $(".ses", m); if (!a) return false; const T = document.createElement("template"); T.innerHTML = h; const b = $(".ses", T.content), s = Notes.N.s[a.dataset.cur]; if (!b || !s || b.dataset.cur !== a.dataset.cur) return false;
  for (const q of [".nl", ".ne > .btns", ".nk"]) { const x = $(q, a), y = $(q, b); if (!x || !y) return false; if (x.innerHTML === y.innerHTML) continue; const f = x.contains(document.activeElement) ? document.activeElement : null, id = f && f.id, st = f && f.selectionStart; x.innerHTML = y.innerHTML; if (id) { const e = document.getElementById(id); if (e) { e.focus({ preventScroll: true }); if (st != null) try { e.setSelectionRange(st, st); } catch (z) {} } } }
  nPut($("#nt-title"), s.title); nPut($("#nt-date"), s.date); if (!composing && nPut($("#nt-text"), s.text)) { $("#nt-text")._v = $("#nt-text").value; grow(); } return true;
}
// change a box's text without losing the place in it
function nPut(e, v) {
  v = String(v || ""); const o = e.value; if (o === v) return false; const on = document.activeElement === e && e.type !== "date", p = on ? [e.selectionStart, e.selectionEnd] : null; e.value = v; if (!p) return true;
  let i = 0; while (i < o.length && i < v.length && o[i] === v[i]) i++; let j = 0; while (j < o.length - i && j < v.length - i && o[o.length - 1 - j] === v[v.length - 1 - j]) j++; const at = (c) => (c <= i ? c : c >= o.length - j ? c + v.length - o.length : Math.min(c, v.length - j)); try { e.setSelectionRange(at(p[0]), at(p[1])); } catch (x) {} return true;
}
document.addEventListener("compositionstart", (e) => { if (e.target.id === "nt-text") composing = true; }); document.addEventListener("compositionend", (e) => { if (e.target.id === "nt-text") { composing = false; UI.later(); } }); document.addEventListener("focusout", (e) => { if (e.target.id === "nt-text" && composing) { composing = false; UI.later(); } });

async function keyDlg(k) {
  const n = !k.i; k = Object.assign({ y: "item", name: "", text: "" }, k); let y = k.y;
  const r = await Dlg.ask(n ? "New key note" : "Edit key note", '<div class="chips ky">' + KT.map(([v, t]) => '<button type="button" data-y="' + v + '" class="' + (v === y ? "on" : "") + '" aria-pressed="' + (v === y) + '">' + t + '</button>').join("") + '</div><label class="fl"><span>Name</span><input id="kn-n" maxlength="120" value="' + esc(k.name) + '"' + (n ? " autofocus" : "") + '></label><label class="fl"><span>Details</span><textarea id="kn-t" rows="5" maxlength="4000">' + esc(k.text) + "</textarea></label>", n ? ["Save", "Cancel"] : ["Save", "Delete", "Cancel"], { html: 1, cls: "narrow", ready: (d) => { $(".ky", d).onclick = (e) => { const b = e.target.closest("[data-y]"); if (!b) return; y = b.dataset.y; $$("[data-y]", d).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }); }; }, read: (d) => [$("#kn-n", d).value.trim(), $("#kn-t", d).value.trim()] });
  if (r.b === 0) { const [a, b] = r.v; if (!a && !b) return; const nm = a || splitKey(b)[0]; if (n) Notes.key(y, nm, b, NF.cur || Notes.current()); else { Object.assign(Notes.N.k[k.i], { y, name: nm, text: b }); Notes.touch("k", k.i); } UI.draw(); }
  if (!n && r.b === 1) { const o = Notes.N.k[k.i]; o.del = true; Notes.touch("k", k.i); UI.draw(); toast("Key note deleted", "Undo", () => { delete o.del; Notes.touch("k", k.i); UI.draw(); }); }
}
const freeSlot = (b, m, tail) => { for (let i = 1; i <= m; i++) { const n = b + i + (tail || ""); if (shown(n) && !String(txt(n)).trim()) return i; } return 0; };
async function addGear(v, q, w) { let t = null; for (const [b, m] of GEAR) { for (let i = 1; i <= m && !t; i++) if (has(b + " Row " + i) && !txt(b + " Row " + i)) t = [b, i]; if (t) break; } if (!t) { toast("Every equipment row is in use."); return false; } await setF(t[0] + " Row " + t[1], v); const l = []; if (q) l.push([t[0] + " Amount " + t[1], q]); if (w) l.push([t[0] + " Weight " + t[1], w]); if (l.length) await setMany("Added " + v, l); return true; }
async function addSheetNote(t) { const n = has("Extra.Notes") && shown("Extra.Notes") ? "Extra.Notes" : Object.keys(S.f).find((k) => /ASnotes\.Notes\.(Left|Right)$/.test(k) && shown(k)); if (!n) { toast("This sheet has no notes field. Add a notes page under PDF pages, Pages."); return false; } const v = String(val(n)).replace(/\r\n?/g, "\n").replace(/\s+$/, ""); await setF(n, (v ? v + "\n" : "") + t); return true; }
// put a key note on the character sheet, in the place that fits it
async function toSheet(i) {
  const k = Notes.N.k[i], nm = await noteNames().catch(() => null), low = k.name.toLowerCase().replace(/^spell:?\s*/, ""), is = (s) => !!nm && nm.sets[s].has(low), coin = /^(\d[\d,]*)\s*(pp|gp|ep|sp|cp)$/i.exec(k.name.trim()), wpn = !!nm && (is("weapon") || (/[+]\d/.test(k.name) && (nm.arms.lastIndex = 0, nm.arms.test(k.name)))), O = [];
  if (k.y === "item") { if (coin) O.push(["coin", COIN[coin[2][0].toLowerCase()].replace(" Pieces", "") + " pieces", "Adds " + coin[1] + " to what you carry"]); O.push(["gear", "Equipment", "A line in your inventory"], ["magic", "Magic item", is("magic") ? "The sheet knows this item and fills in its rules" : "A magic item slot, with your details"], ["weapon", "Weapon", wpn ? "The sheet knows this weapon and works out the attack" : "A line in your attacks"]); if (!coin && is("magic") && !wpn) O.unshift(O.splice(O.findIndex((x) => x[0] === "magic"), 1)[0]); else if (!coin && wpn) O.unshift(O.splice(O.findIndex((x) => x[0] === "weapon"), 1)[0]); }
  if (k.y === "ability") { if (is("spell")) O.push(["spell", "Spell", "Opens the spell chooser at this spell"]); if (is("feat") || !is("spell")) O.push(["feat", "Feat", is("feat") ? "The sheet knows this feat and applies it" : "A feat slot, with your details"]); O.push(["limited", "Limited-use feature", "With uses to tick off"], ["Action", "Action", "Listed under Actions"], ["Bonus Action", "Bonus action", "Listed under Actions"], ["Reaction", "Reaction", "Listed under Actions"]); if (!is("feat") && !is("spell")) O.push(O.shift()); }
  O.push(["note", "Notes on the sheet", "A line in the PDF's notes"]); let c = O[0][0];
  const r = await Dlg.ask("Add to the sheet", '<label class="fl"><span>Name on the sheet</span><input id="ts-n" value="' + esc(coin ? k.name : k.name) + '"></label><fieldset class="lvls tsl"><legend>Where</legend>' + O.map(([v, t, h], j) => '<label class="' + (j ? "" : "on") + '"><input type="radio" name="ts" value="' + v + '"' + (j ? "" : " checked") + "><b>" + t + "</b><small>" + h + "</small></label>").join("") + '</fieldset><div class="nh" id="ts-x"></div>', ["Add", "Cancel"], { html: 1, cls: "narrow", ready: (d) => { const x = () => { c = $("[name=ts]:checked", d).value; $$(".tsl label", d).forEach((l) => l.classList.toggle("on", $("input", l).checked)); $("#ts-x", d).innerHTML = c === "gear" ? '<label class="fl"><span>How many</span><input id="ts-q" type="number" min="1" inputmode="numeric" placeholder="1"></label>' : c === "limited" ? '<label class="fl"><span>Uses</span><input id="ts-q" type="number" min="1" inputmode="numeric" value="1"></label><label class="fl"><span>Comes back after</span><select id="ts-r"><option value="long rest">Long rest</option><option value="short rest">Short rest</option><option value="Dawn">Dawn</option></select></label>' : ""; }; d.addEventListener("change", (e) => { if (e.target.name === "ts") x(); }); x(); }, read: (d) => ({ n: $("#ts-n", d).value.trim(), q: ($("#ts-q", d) || {}).value || "", r: ($("#ts-r", d) || {}).value || "" }) });
  if (r.b !== 0 || !r.v.n) return; const v = r.v, n = v.n, say = k.text ? k.text.replace(/\n/g, "\r") : ""; let on = O.find((x) => x[0] === c)[1], ok = false;
  if (c === "spell") return spellMgr("", "sp", n);
  const bare = (x) => plain(x).toLowerCase().replace(/\s*[[(].*$/, "").trim(), same2 = c === "feat" ? "Feat Name " : c === "magic" ? "Extra.Magic Item " : ""; if (same2) for (let j = 1; j <= 12; j++) if (has(same2 + j) && bare(txt(same2 + j)) === bare(n)) { if ((await Dlg.ask(n + " is already on the sheet", "It is listed under " + on + ". Add it a second time?", ["Leave it", "Add again"], { cls: "narrow" })).b === 0) { Notes.N.k[i].on = on; Notes.touch("k", i); return UI.draw(); } break; }
  if (c === "coin") { const f = COIN[coin[2][0].toLowerCase()]; await setF(f, String(num(f) + Number(coin[1].replace(/,/g, "")))); ok = true; }
  if (c === "gear") ok = await addGear(n, v.q > 1 ? v.q : "");
  if (c === "note") ok = await addSheetNote(ktn(k.y) + ": " + n + (k.text ? ". " + k.text : ""));
  if (c === "magic") { let j = freeSlot("Extra.Magic Item ", 12); if (!j) { if ((await Dlg.ask("No free magic item slot", "Add the PDF's overflow page, which has more slots?", ["Add the page", "Cancel"], { cls: "narrow" })).b !== 0) return; await exec("Added an overflow page", 'DoTemplate("ASoverflow","Add");'); await new Promise((q) => setTimeout(q, 300)); j = freeSlot("Extra.Magic Item ", 12) || 6; } const f = "Extra.Magic Item " + j; await setF(f, n, { pick: true }); if (say && !txt("Extra.Magic Item Description " + j)) await setF("Extra.Magic Item Description " + j, say); ok = !!txt(f); }
  if (c === "weapon") { const j = freeSlot("Attack.", 5, ".Weapon Selection"); if (!j) return toast("Every attack line is in use. Clear one under Edit first."); await setF("Attack." + j + ".Weapon Selection", n, { pick: true }); ok = !!txt("Attack." + j + ".Weapon Selection"); on = "Attacks"; }
  if (c === "feat") { const j = freeSlot("Feat Name ", 12); if (!j) return toast("Every feat slot is in use."); await setF("Feat Name " + j, n, { pick: true }); if (say && !txt("Feat Description " + j)) await setF("Feat Description " + j, say); ok = !!txt("Feat Name " + j); }
  if (c === "limited") { const j = freeSlot("Limited Feature ", 16); if (!j) return toast("Every limited-use line is in use."); await setMany("Added " + n, [["Limited Feature " + j, n], ["Limited Feature Max Usages " + j, String(v.q || 1)], ["Limited Feature Recovery " + j, v.r]]); ok = !!txt("Limited Feature " + j); }
  if (/action$/i.test(c)) { const j = freeSlot(c + " ", 24); if (!j) return toast("Every line for that is in use."); await setF(c + " " + j, n); ok = !!txt(c + " " + j); }
  if (!ok) return toast("The sheet did not accept that. Nothing was added."); Notes.N.k[i].on = on; Notes.touch("k", i); UI.draw(); toast(n + " is on the sheet, under " + on + ".");
}
// write a session onto the PDF's own notes pages
async function toPdf() {
  const s = Notes.N.s[NF.cur], ks = Notes.keys().filter((k) => k.s === NF.cur), body = [s.title + (s.date ? ", " + dayName(s.date) : ""), ks.length ? "Key notes\n" + ks.reverse().map((k) => "• " + ktn(k.y) + ": " + k.name + (k.text ? ". " + k.text.replace(/\n+/g, " ") : "")).join("\n") : "", s.text.trim()].filter(Boolean).join("\n\n"), P = []; let left = body;
  while (left.length > 2400) { let c = left.lastIndexOf("\n", 2400); if (c < 1200) c = left.lastIndexOf(" ", 2400); if (c < 1200) c = 2400; P.push(left.slice(0, c)); left = left.slice(c).trim(); } P.push(left);
  const all = () => Object.keys(S.f).filter((n) => /ASnotes\.Notes\.(Left|Right)$/.test(n) && shown(n)), old = (s.pdf || []).filter((n) => has(n) && shown(n)); let free = old.concat(all().filter((n) => !old.includes(n) && !String(val(n)).trim())), g = 0;
  while (free.length < P.length && g++ < 6) { await exec("Added a notes page", 'DoTemplate("ASnotes","Add");'); await new Promise((r) => setTimeout(r, 400)); free = old.concat(all().filter((n) => !old.includes(n) && !String(val(n)).trim())); }
  const use = free.slice(0, P.length); await setMany(s.title + " on the notes page", use.map((n, j) => [n, P[j].replace(/\n/g, "\r")]).concat(old.filter((n) => !use.includes(n)).map((n) => [n, ""]))); s.pdf = use; Notes.touch("s", NF.cur); UI.draw(); toast("The notes are on the PDF's notes page" + (use.length > 1 ? "s" : "") + ".", "Show", () => { UI.go("sheet"); Sheet.goto(use[0]); });
}
// a note from anywhere in the app
async function quickNote() {
  const l = Notes.sessions(), t = day(), near = l.find((s) => s.date === t); let y = "";
  const r = await Dlg.ask("Quick note", '<textarea id="qn-t" rows="4" maxlength="4000" aria-label="Note" autofocus></textarea><div class="chips ky" role="group" aria-label="Also save as a key note"><button type="button" data-y="" class="on" aria-pressed="true">Just a note</button>' + KT.map(([v, n]) => '<button type="button" data-y="' + v + '" aria-pressed="false">' + n + "</button>").join("") + '</div><label class="fl"><span>Goes into</span><select id="qn-s">' + (near ? "" : '<option value="">' + esc(Notes.nextTitle()) + ", new today</option>") + l.slice(0, 12).map((s) => '<option value="' + s.i + '">' + (esc(s.title) || "Untitled") + (s.date ? ", " + esc(dayName(s.date)) : "") + "</option>").join("") + "</select></label>", ["Save note", "Cancel"], { html: 1, cls: "narrow", ready: (d) => { $(".ky", d).onclick = (e) => { const b = e.target.closest("[data-y]"); if (!b) return; y = b.dataset.y; $$("[data-y]", d).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }); $("#qn-t", d).focus(); }; }, read: (d) => [$("#qn-t", d).value.trim(), $("#qn-s", d).value] });
  if (r.b !== 0 || !r.v[0]) return; const i = r.v[1] || Notes.add(), s = Notes.N.s[i]; s.text = (s.text ? s.text.replace(/\s+$/, "") + "\n" : "") + r.v[0]; Notes.touch("s", i); NF.cur = i; let id = ""; if (y) { const [a, b] = splitKey(r.v[0]); id = Notes.key(y, a, b, i); }
  if (S.view === "sessions") UI.draw(); toast(y ? "Saved to " + s.title + " and as " + ktn(y).toLowerCase() + "." : "Saved to " + s.title + ".", y === "item" || y === "ability" ? [["Add to sheet", () => toSheet(id)]] : [["Open", () => UI.go("sessions")]]);
}
const NACT = {
  nnew: () => { NF.cur = Notes.add(); NF.all = false; NF.y = ""; UI.go("sessions"); const t = $("#nt-text"); t && t.focus(); }, nopen: (d) => { NF.cur = d.i; NF.y = ""; UI.draw(); }, nall: (d) => { NF.all = !!d.v; UI.draw(); }, nty: (d) => { NF.y = d.v; UI.draw(); }, nadd: () => keyDlg({}), nedit: (d) => keyDlg(Object.assign({ i: d.i }, Notes.N.k[d.i])), nsheet: (d) => toSheet(d.i), npdf: () => toPdf(), quick: () => quickNote(),
  ndone: (d) => { const k = Notes.N.k[d.i]; k.done = !k.done; Notes.touch("k", d.i); UI.draw(); },
  nkey: async (d) => {
    const t = $("#nt-text"), v = t.value; let a = t.selectionStart, b = t.selectionEnd; if (a === b) { a = v.lastIndexOf("\n", a - 1) + 1; b = v.indexOf("\n", b); if (b < 0) b = v.length; } const p = v.slice(a, b).trim(); if (!p) return toast("Select some text in your notes first, or put the cursor on a line.");
    let [n, x] = splitKey(p); const nm = await noteNames().catch(() => null); if (nm && (d.y === "item" || d.y === "ability") && n.length > 24) { const h = spot(p, nm, []).find((q) => q.y === d.y); if (h && h.name.length < n.length) { x = p; n = h.name; } } const id = Notes.key(d.y, n, x, NF.cur); UI.draw(); toast("Saved as " + ktn(d.y).toLowerCase() + ": " + n, [["Edit", () => NACT.nedit({ i: id })]].concat(d.y === "item" || d.y === "ability" ? [["Add to sheet", () => toSheet(id)]] : []));
  },
  nsug: (d) => { const x = SUG[d.i]; if (!x) return; const id = Notes.key(x.y, x.name, x.text, NF.cur); UI.draw(); toast("Saved as " + ktn(x.y).toLowerCase() + ": " + x.name, x.y === "item" || x.y === "ability" ? [["Add to sheet", () => toSheet(id)]] : []); },
  nsugx: (d) => { const x = SUG[d.i], s = Notes.N.s[NF.cur]; if (!x) return; s.no = (s.no || []).concat(x.name).slice(-60); Notes.touch("s", NF.cur); sugDraw(true); },
  ndels: async () => { const i = NF.cur, s = Notes.N.s[i], ks = Notes.keys().filter((k) => k.s === i).length; if ((s.text || ks) && (await Dlg.ask("Delete " + (s.title || "this session") + "?", "Its notes are removed from all your devices." + (ks ? " The " + ks + " key note" + (ks > 1 ? "s" : "") + " you saved from it stay." : ""), ["Delete", "Cancel"], { cls: "narrow" })).b !== 0) return; s.del = true; Notes.touch("s", i); NF.cur = ""; UI.draw(); toast("Session deleted", "Undo", () => { delete s.del; Notes.touch("s", i); NF.cur = i; UI.draw(); }); }
};
let sugT = 0;
document.addEventListener("input", (e) => { const m = { "nt-title": "title", "nt-date": "date", "nt-text": "text" }[e.target.id]; if (e.target.id === "nq") { NF.q = e.target.value; UI.later(); } if (!m || !S.rec || !Notes.N.s[NF.cur]) return; const s = Notes.N.s[NF.cur], v = e.target.value; if (m === "text") { const had = e.target._v; s.text = had !== undefined && had !== s.text ? merge3(had, v, s.text) : v; e.target._v = v; /* something arrived that this box does not show yet */ } else s[m] = v; Notes.touch("s", NF.cur, 700); if (m === "text") { grow(); clearTimeout(sugT); sugT = setTimeout(() => sugDraw(), 900); } });
document.addEventListener("change", (e) => { if (e.target.id === "nsel") { NF.cur = e.target.value; NF.y = ""; UI.draw(); } if (e.target.id === "nt-title" || e.target.id === "nt-date") UI.later(); });
