/* effects.js: the list of effects to add, making your own, and what an effect on the character is doing. The rules for each are in table.js. */
"use strict";
const fxMine = () => S.x.mine || (S.x.mine = []), byName = (a, b) => a.n.localeCompare(b.n);
// your own effect behind one that is on the character; ones added before this was marked are recognised by what they do
const fxOwn = (f) => fxMine().find((x) => x.n === f.n && (f.own || !fxDef(f.n) || Object.keys(x).every((k) => JSON.stringify(x[k]) === JSON.stringify(f[k]))));

// ---------- the list ----------
// your own first, then what this character can cast or do, then the rest
function fxGroups() {
  const cf = txt("Class Features") + "\n" + Array.from({ length: 16 }, (_, i) => "◆ " + txt("Limited Feature " + (i + 1))).join("\n"), known = new Set(spellList().flatMap((g) => g.sp.flatMap((s) => { const n = s.n.replace(/\s*\(R\)|\*/g, "").trim().toLowerCase(); return [n].concat(n.split("/")); })));
  const all = FX.map((f) => fxDef(f.n)).sort(byName), here = (f) => known.has(f.n.toLowerCase()) || new RegExp("◆\\s*" + f.n + "\\b", "i").test(cf); return [["Your own", fxMine().slice().sort(byName), 1], ["On your sheet", all.filter(here)], ["Others", all.filter((f) => !here(f))]].filter((g) => g[1].length);
}
function fxDlg() {
  const d = Dlg.open('<h2>Add an effect</h2><div class="body"><input type="search" id="fxq" placeholder="Search effects" aria-label="Search effects"><div class="lb tall" id="fxl"></div></div><footer>' + btn("x", "Make your own", "", { r: "own" }) + btn("x", "Cancel", "", { r: "end" }) + "</footer>", "", () => Dlg.shut(d));
  const row = (f, own) => '<div class="fxr"><button type="button" data-' + (own ? "o" : "n") + '="' + esc(f.n) + '"><span><b>' + esc(f.n) + "</b>" + (f.conc ? " <small>concentration</small>" : "") + "<small>" + esc(fxText(f) || f.note || "") + "</small></span></button>" + (own ? '<button type="button" class="sm" data-x="' + esc(f.n) + '" aria-label="Change ' + esc(f.n) + '">Change</button>' : "") + "</div>";
  const draw = () => { const q = $("#fxq", d).value.toLowerCase(), G = fxGroups(); $("#fxl", d).innerHTML = G.map(([t, l, own]) => { const r = l.filter((f) => (f.n + " " + fxText(f)).toLowerCase().includes(q)); return r.length ? (G.length > 1 ? "<h4>" + t + "</h4>" : "") + r.map((f) => row(f, own)).join("") : ""; }).join("") || '<p class="emp">Nothing matches. Make your own instead.</p>'; };
  d.addEventListener("input", (e) => { if (e.target.id === "fxq") draw(); });
  d.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return; e.stopPropagation(); const D = b.dataset; if (D.r === "end") return Dlg.shut(d); if (D.r === "own") { Dlg.shut(d); return fxMake(); }
    if (D.x) { Dlg.shut(d); return fxMake(fxMine().find((f) => f.n === D.x), fxDlg); } const own = D.o !== undefined, f0 = own ? fxMine().find((x) => x.n === D.o) : fxDef(D.n); if (!f0) return; const f = own ? Object.assign({}, f0, { own: 1 }) : f0; Dlg.shut(d);
    let me = false; if (f.conc) { const r = await Dlg.ask(f.n, "Who is concentrating on it?", ["Someone else", "Me", "Cancel"], { cls: "narrow stackb" }); if (r.b === 2) return; me = r.b === 1; } await fxAdd(f, me);
  }); draw(); (Ph.on ? d : $("#fxq", d)).focus();
}

// ---------- making one ----------
// Each line says one thing the effect does: a bonus to something, or advantage, disadvantage or resistance.
const MK = { bon: ["Bonus of", "Bonus"], adv: ["Advantage on", "Advantage"], dis: ["Disadvantage on", "Disadvantage"], res: ["Resistance to", "Resistance"] }, MKF = ["ac", "atk", "dmg", "save", "chk", "spd", "hp"], MKW = ["ac", "spd", "hp"];
function mkTargets(k) {
  if (k === "res") return [["", [["all", "All damage"]].concat(DMG.map((x) => [x[0], x[1] + " damage"]))]]; const tool = toolSkill();
  return (k === "bon" ? [["Numbers", [["ac", "Armor class"], ["dmg", "Weapon damage"], ["spd", "Speed, in feet"], ["hp", "Maximum hit points"]]]] : []).concat([["Rolls", [["atk", "Attack rolls"], ["save", "All saving throws"], ["chk", "All ability checks"], ["init", "Initiative"]]], ["One skill", SK.map((s) => ["sk:" + s[0], s[1]]).concat(tool ? [["sk:Too", tool[1]]] : [])], ["One kind of save", [["save:conc", "Concentration saves"]].concat(AB.map(([a, n]) => ["save:" + a, n + " saves"]), [["death", "Death saves"]])], ["Checks with one ability", AB.map(([a, n]) => ["chk:" + a, n + " checks"])], ["One kind of attack", [["atk:melee", "Melee attacks"], ["atk:ranged", "Ranged attacks"], ["atk:weapon", "Weapon attacks"], ["atk:spell", "Spell attacks"]]]]);
}
const mkRows = (f) => MKF.filter((t) => f[t]).map((t) => ["bon", t, f[t]]).concat(Object.entries(f.on || {}).map(([t, v]) => ["bon", t, v]), ["adv", "dis", "res"].flatMap((k) => (f[k] || []).map((t) => [k, t, ""]))).map(([k, t, v]) => ({ k, t, v: k === "bon" ? (/^-/.test(String(v)) ? "" : "+") + v : "" }));
// "+5", "1d4 + 2", "Int mod" or "proficiency", as the roller reads them; null when it is none of those
function mkVal(s, whole) {
  s = s.replace(/[−–]/g, "-").replace(/proficiency(\s*bonus)?|\bprof\b\.?|\bpb\b/gi, "Prof").replace(/strength|dexterity|constitution|intelligence|wisdom|charisma/gi, (x) => x.slice(0, 3)).replace(/(\b|\d*)(modifier|mod)\b\.?/gi, "$1").replace(/\s+/g, "").replace(/str|dex|con|int|wis|cha/gi, (x) => x[0].toUpperCase() + x.slice(1).toLowerCase()).replace(/D(?=\d)/g, "d").replace(/^\+/, "");
  const T = "(?:" + (whole ? "" : "\\d{0,2}d\\d{1,3}|") + "\\d{1,3}|(?:Str|Dex|Con|Int|Wis|Cha|Prof)!?)"; return new RegExp("^-?" + T + "(?:[+-]" + T + ")*$").test(s) ? s : null;
}
function fxMake(old, back) {
  const o = old || {}, R = mkRows(o), durs = [["", "Until a long rest"], ["1 minute", "1 minute"], ["10 minutes", "10 minutes"], ["1 hour", "1 hour"], ["8 hours", "8 hours"]]; if (o.dur && !durs.some((x) => x[0] === o.dur)) durs.push([o.dur, o.dur]);
  const end = () => { Dlg.shut(d); if (back) back(); }, d = Dlg.open("<h2>" + (old ? "Change " + esc(o.n) : "Make your own effect") + '</h2><div class="body"><label class="fl"><span>Name</span><input id="mk-n" maxlength="60" placeholder="Potion of heroism" value="' + esc(o.n || "") + '"></label><h3 class="mkh">What it does</h3><div id="mk-l"></div><div class="chips mka">' + Object.keys(MK).map((k) => btn("x", "+ " + MK[k][1], "", { add: k })).join("") + '</div><div class="grid2"><label class="fl"><span>Lasts</span><select id="mk-d">' + durs.map(([v, t]) => '<option value="' + esc(v) + '"' + (v === (o.dur || "") ? " selected" : "") + ">" + esc(t) + '</option>').join("") + '</select></label><label class="fl"><span>Reminder</span><input id="mk-r" maxlength="200" placeholder="What ends it" value="' + esc(o.note || "") + '"></label></div><label class="ck"><input type="checkbox" id="mk-c"' + (o.conc ? " checked" : "") + '> <span>I am concentrating on it</span></label></div><footer>' + btn("x", old ? "Save" : "Add effect", "main", { r: "ok" }) + (old ? btn("x", "Delete", "", { r: "del" }) : "") + btn("x", "Cancel", "", { r: "end" }) + "</footer>", "", end);
  const keep = () => $$(".mkr", d).forEach((e, i) => { R[i].t = $("select", e).value; const v = $("input", e); if (v) R[i].v = v.value; });
  const draw = () => {
    $("#mk-l", d).innerHTML = R.map((r, i) => '<div class="mkr" data-i="' + i + '"><div class="mkw">' + (r.k === "bon" ? '<label>Bonus of <input value="' + esc(r.v) + '" placeholder="+5" autocapitalize="off" autocomplete="off" aria-label="Bonus"></label> to' : MK[r.k][0]) + '</div><select aria-label="' + MK[r.k][0].replace(" of", "") + '"><option value="">Choose…</option>' + mkTargets(r.k).map(([g, l]) => { const h = l.map(([v, t]) => '<option value="' + v + '"' + (v === r.t ? " selected" : "") + ">" + esc(t) + "</option>").join(""); return g ? '<optgroup label="' + g + '">' + h + "</optgroup>" : h; }).join("") + "</select>" + named(btn("x", "×", "bare", { cut: i }), "Remove this line") + "</div>").join("") + (R.some((r) => r.k === "bon") ? '<p class="hint">A bonus can be a number, dice such as 1d4, an ability such as Int, or Prof.</p>' : R.length ? "" : '<p class="hint">Add a line for each thing it changes, such as advantage on Acrobatics.</p>');
  };
  const clear = () => { $$(".miss", d).forEach((e) => e.classList.remove("miss")); $$(".mke", d).forEach((e) => e.remove()); };
  const bad = (m, e) => { const p = document.createElement("p"); p.className = "mke"; p.id = "mk-e"; p.setAttribute("role", "alert"); p.textContent = m; ((e && e.closest(".mkr,.fl")) || $("#mk-l", d)).append(p); if (e) { e.classList.add("miss"); e.focus(); } p.scrollIntoView({ block: "nearest" }); return null; }; d.addEventListener("input", clear);
  const read = () => {
    keep(); clear(); const f = { n: $("#mk-n", d).value.trim(), adv: [], dis: [], res: [], conc: $("#mk-c", d).checked ? 1 : 0 }, on = {}, E = $$(".mkr", d);
    if (!f.n) return bad("Give it a name.", $("#mk-n", d)); if (fxMine().some((x) => x !== old && x.n.toLowerCase() === f.n.toLowerCase())) return bad("You already have an effect with this name.", $("#mk-n", d));
    for (let i = 0; i < R.length; i++) {
      const r = R[i], sel = $("select", E[i]); if (!r.t && !r.v.trim()) { if (R.length > 1 || $("#mk-r", d).value.trim()) continue; } if (!r.t) return bad("Choose what this line applies to.", sel); if (r.k !== "bon") { if (!f[r.k].includes(r.t)) f[r.k].push(r.t); continue; }
      const w = MKW.includes(r.t), v = mkVal(r.v, w); if (v === null) return bad(r.v.trim() ? (w ? "Use a whole number or an ability here, such as 2 or Int." : "Use a number, dice or an ability here, such as 5, 1d4 or Int.") : "Type the bonus.", $("input", E[i])); if (/^-?0+$/.test(v)) continue; const q = MKF.includes(r.t) ? f : on; q[r.t] = q[r.t] ? q[r.t] + (/^-/.test(v) ? "" : "+") + v : v;
    }
    if (Object.keys(on).length) f.on = on; const du = $("#mk-d", d).value, no = $("#mk-r", d).value.trim(); if (du) f.dur = du; if (no) f.note = no; if (!mkRows(f).length && !no) return bad("Add at least one thing it does."); return f;
  };
  d.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return; e.stopPropagation(); const D = b.dataset; if (D.r === "end") return end();
    if (D.add) { keep(); R.push({ k: D.add, t: "", v: "" }); draw(); const l = $$(".mkr", d).pop(); l.scrollIntoView({ block: "nearest" }); $(D.add === "bon" ? "input" : "select", l).focus(); return; }
    if (D.cut) { keep(); R.splice(Number(D.cut), 1); return draw(); }
    if (D.r === "del") { const r = await Dlg.ask("Delete " + o.n + "?", "It goes from your own effects." + (fxOn().some((x) => x.n === o.n) ? " It stays on until you end it." : ""), ["Delete", "Cancel"], { cls: "narrow stackb" }); if (r.b !== 0) return; S.x.mine = fxMine().filter((x) => x !== old); extras("Effects"); return end(); }
    const f = read(); if (!f) return; const at = fxOn().find((x) => fxOwn(x) === old); S.x.mine = fxMine().filter((x) => x !== old).concat(f); if (old) { fxSwap(at, f); extras(f.n); return end(); } Dlg.shut(d); await fxAdd(Object.assign({}, f, { own: 1 }), f.conc);
  }); draw(); if (!Ph.on) $("#mk-n", d).focus();
}
// a changed effect that is already on the character changes there too
function fxSwap(a, f) {
  if (!a) return; const n = a.n, me = f.conc ? (a.conc ? a.mine : 1) : 0; if (a.mine && S.x.conc === n) S.x.conc = ""; if (me) { if (S.x.conc) endConc(true); S.x.conc = f.n; }
  const l = fxOn(), i = l.indexOf(a); if (i >= 0) l[i] = Object.assign({}, f, { own: 1, mine: me }); if (val("HP Current") !== "" && num("HP Current") > hpMax()) setF("HP Current", String(hpMax()));
}

// ---------- what is on the character ----------
async function fxSee(k) {
  if (k === "conc") return whyDlg("conc"); const show = (t, l, b, small) => Dlg.ask(t, '<div class="fxd">' + (l.length > 1 ? "<ul>" + l.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>" : "<p>" + esc(l[0] || "It changes no numbers.") + "</p>") + (small ? '<p class="hint">' + esc(small) + "</p>" : "") + "</div>", b.concat("Close"), { html: 1, cls: "narrow" });
  if (k === "exh") { if ((await show("Exhaustion " + S.x.exh, [exhText()], ["Change"])).b === 0) condDlg(); return; } if (k === "enc") { const w = encFx(); return w && show(w.n, [fxText(w) || "You carry more than you can."], []); }
  const n = k.slice(2); if (k[0] === "c") { if ((await show(n, [condText(n)], ["End it"])).b === 0 && S.x.cond.includes(n)) ACT.cond({ c: n }); return; }
  const f = fxOn().find((x) => x.n === n); if (!f) return; const own = fxOwn(f), t = fxText(f), r = await show(n + (f.lab ? " (" + f.lab + ")" : ""), t ? t.split("; ").map((x) => x[0].toUpperCase() + x.slice(1)) : [], ["End it"].concat(own ? ["Change"] : []), [f.dur ? "Lasts " + f.dur.replace(/^(until|while) /, (m) => m) + "." : "", f.note].filter(Boolean).join(" "));
  if (r.b === 0) fxEnd(n); else if (own && r.b === 1) fxMake(own);
}
// features that are effects can be started from their own text, which also spends a use
const FXF = ["Bladesong", "Rage", "Reckless Attack"];
function fxStart(f) { const x = fxDef(plain(f.nm)); if (!x || !FXF.includes(x.n)) return ""; const a = fxOn().some((y) => y.n === x.n); return '<div class="fxs">' + (a ? btn("fxend", "End " + x.n, "", { n: x.n }) : btn("fxstart", "Start " + x.n, "main", { n: x.n, i: f.lim && f.lim.m ? f.lim.i : "" })) + "<small>" + esc(fxText(x)) + "</small></div>"; }
Object.assign(ACT, {
  fxsee: (d) => fxSee(d.k),
  fxstart: async (d) => {
    const F = "Limited Feature Used " + d.i, m = d.i ? num("Limited Feature Max Usages " + d.i) : 0, u = m ? num(F) : 0, was = m ? val(F) : ""; if (m && u >= m) { const r = await Dlg.ask("No uses left", "All " + m + " uses of " + d.n + " are spent.", ["Start anyway", "Cancel"], { cls: "narrow stackb" }); if (r.b !== 0) return; }
    if (u < m) await setF(F, String(u + 1)); await fxAdd(fxDef(d.n), false); toast(d.n + " is on." + (m ? " " + Math.max(0, m - u - 1) + " of " + m + " uses left." : ""), "Undo", async () => { await fxEnd(d.n); if (u < m) await setF(F, was); });
  }
});
