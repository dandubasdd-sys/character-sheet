/* rules.js: helpers that run inside the sheet's own script space. The PDF's code is never changed.
   The first part only reads what the sheet already worked out (advantages, weapons, ammunition, bonuses and where they came from).
   The second part hands spell choices to the sheet's own spell functions, the way its dialogs do. */
(function (G) {
  var AB = ["Str", "Dex", "Con", "Int", "Wis", "Cha"];
  function box(n) { var f = tDoc.getField(n); return f && f.isBoxChecked(0) ? true : false; }
  function names(f) { var s = String(How(f) || ""); return !s || s === "Adv" || s === "Dis" ? [] : s.split("\n\n").map(function (x) { return x.split("\n")[0]; }).filter(function (x) { return x; }); }
  function bonus(f) { if (!tDoc.getField(f)) return 0; var v = What(f); return v === "" || v === undefined ? 0 : EvalBonus(v, true); }
  function part(l, label, n, src) { if (n) l.push([label, n, src || []]); }
  function close(l, total) { var s = 0; l.forEach(function (x) { s += x[1]; }); total = Number(total); if (!isNaN(total) && Math.abs(total - s) > 0.01) l.push(["Other features", total - s, []]); return l; }
  function canon(k) { return String(k).toLowerCase().replace(/^bullets?,.*$/, "bullet").replace(/s$/, "").replace(/s of /, " of "); }

  function work(o) {
    var W = o.work = { sk: {}, sv: {}, ab: {}, atk: [], dc: [] }, pb = o.prof, alpha = Who("Text.SkillsNames") == "alphabeta", rem = box("Remarkable Athlete"), jack = box("Jack of All Trades"), dice = !!o.pd, mod = {};
    AB.forEach(function (a, i) {
      mod[a] = Number(What(a + " Mod")) || 0; var l = [], p = box(a + " ST Prof");
      part(l, a, mod[a]); if (!dice && p) part(l, "Proficiency", pb); part(l, "Bonus", bonus(a + " ST Bonus"), names(a + " ST Bonus")); part(l, "Bonus to all saves", bonus("All ST Bonus"), names("All ST Bonus")); W.sv[a] = { p: close(l, What(a + " ST Mod")), d: p ? 1 : 0 };
      var c = (CurrentStats && CurrentStats.cols || []).filter(function (x) { return x.type !== "maximum" && x.type !== "override" && Number(x.scores[i]); }).map(function (x) { return [String(x.name).replace(/-\n/g, "").replace(/\*/g, ""), Number(x.scores[i]), []]; }), t = 0; c.forEach(function (x) { t += x[1]; }); W.ab[a] = t === Number(What(a)) ? c : null;
    });
    SkillsList.abbreviations.forEach(function (sk, i) {
      var init = sk === "Init", a = SkillsList.abilityScores[i]; if (sk === "Too" && AB.indexOf(a) < 0) return; var f = init ? "Initiative bonus" : alpha ? sk : SkillsList.abbreviations[SkillsList.abbreviationsByAS.indexOf(sk)], bf = init ? "Init Bonus" : f + " Bonus", l = [], raw = String(What(bf) || ""), hasP = /([^-]|^)Prof/i.test(raw), d = 0;
      part(l, a, mod[a]);
      if (!init && box(f + " Prof")) { d = box(f + " Exp") ? 2 : 1; if (!dice) part(l, d === 2 ? "Expertise" : "Proficiency", pb * d); }
      else if (!hasP && rem && /Str|Dex|Con/.test(a)) part(l, "Remarkable Athlete", Math.ceil(pb / 2)); else if (!hasP && jack) part(l, "Jack of All Trades", Math.floor(pb / 2));
      part(l, hasP ? "Proficiency" : "Bonus", bonus(bf), names(bf)); if (!init) part(l, "Bonus to all skills", bonus("All Skills Bonus"), names("All Skills Bonus"));
      W.sk[sk] = { p: close(l, What(f)), d: d, a: a };
    });
    var pp = [["Base", 10, []], ["Perception", Number(What(alpha ? "Perc" : SkillsList.abbreviations[SkillsList.abbreviationsByAS.indexOf("Perc")])) || 0, []]], how = How("Passive Perception Bonus"); part(pp, "Bonus", bonus("Passive Perception Bonus")); part(pp, how === "Adv" ? "Advantage" : "Disadvantage", how === "Adv" ? 5 : how === "Dis" ? -5 : 0); W.pp = close(pp, What("Passive Perception"));
    var ac = []; part(ac, What("AC Armor Description") || "Unarmored", bonus("AC Armor Bonus")); part(ac, What("AC Shield Bonus Description") || "Shield", bonus("AC Shield Bonus")); part(ac, "Dexterity", Number(What("AC Dexterity Modifier")) || 0); part(ac, What("AC Magic Description") || "Magic", bonus("AC Magic")); [1, 2].forEach(function (n) { part(ac, What("AC Misc Mod " + n + " Description") || "Other bonus", bonus("AC Misc Mod " + n), names("AC Misc Mod " + n)); });
    var made = box("BlueText.Players Make All Rolls"); W.ac = close(ac, made ? Number(What("AC")) + 12 : What("AC")); o.made = made;
    [1, 2].forEach(function (n) { var m = String(What("Spell DC " + n + " Mod") || "").trim(), l = []; if (!m) { W.dc.push(null); return; } if (!made) part(l, "Base", 8); part(l, "Proficiency", pb); part(l, m.replace(" Mod", ""), Number(What(m)) || 0); part(l, "Bonus", bonus("Spell DC " + n + " Bonus"), names("Spell DC " + n + " Bonus")); W.dc.push(close(l, What("Spell save DC " + n))); });
    for (var i = 1; i <= FieldNumbers.attacks; i++) {
      var b = "Attack." + i + ".", h = String(What(b + "To Hit")), k = CurrentWeapons.known[i - 1] || [], l = [], ix = tDoc.getField(b + "Mod").currentValueIndices, m = Number(ix) ? getAbiModValue(Number(ix)) : 0, an = Number(ix) ? AB[Number(ix) - 1] : ""; if (!h || /dc/i.test(h)) { W.atk.push({ p: [], d: 0, a: an }); continue; }
      part(l, an, m); if (box(b + "Proficiency") && !dice) part(l, "Proficiency", pb); part(l, "Magic weapon", Number(k[1]) || 0); part(l, "Extra to hit", bonus("BlueText." + b + "To Hit Bonus")); W.atk.push({ p: close(l, h), d: box(b + "Proficiency") ? 1 : 0, a: an });
    }
  }

  G.__facts = function () {
    var o = { adv: {}, weap: [], ammo: {}, gear: [], wtc: (CurrentVars.weight || []).slice(0), cls: {}, prof: Number(How("Proficiency Bonus")) || 0, pd: "", man: CurrentVars.manual || {} }, k;
    for (k in CurrentProfs.advantage || {}) { o.adv[k] = []; for (var s in CurrentProfs.advantage[k]) o.adv[k].push([s, CurrentProfs.advantage[k][s] ? 1 : 0]); }
    for (k in classes.known) o.cls[k] = classes.known[k].level;
    if (box("Proficiency Bonus Dice")) o.pd = GetProfDice(o.prof);
    var arm = CurrentArmour.known && ArmourList[CurrentArmour.known]; o.worn = arm ? !!arm.type : !!What("AC Armor Description"); o.dexAc = Number(What("AC Dexterity Modifier")) || 0; o.armAc = bonus("AC Armor Bonus");
    o.ed = /\b[PD]24\b/.test([What("Class Features"), What("Racial Traits"), What("Background Feature Description"), How("Class Features")].join(" ")) ? 2024 : 2014;
    o.points = What("SpellSlotsRemember") === "[false,false]"; o.hos = String(What("HoSRememberState") || ""); o.pf = !!typePF; o.minv = !!minVer; o.num = { gear: FieldNumbers.gear, extra: FieldNumbers.extragear }; o.loc = String(What("Gear Location Remember") || "true,true").split(",").map(function (x) { return x === "true"; });
    CurrentWeapons.known.forEach(function (w, i) { var d = WeaponsList[w[0]], b = d && d.baseWeapon && WeaponsList[d.baseWeapon], am = d && (d.ammo || b && b.ammo) || ""; o.weap.push({ k: w[0], am: am ? canon(am) : "", an: am && AmmoList[am] ? AmmoList[am].name : am, sp: !!(w[3] || d && /cantrip|spell/i.test(d.type)) }); });
    ["Left", "Right"].forEach(function (s) { var n = What("Ammo" + s + "Display.Name"), a = n ? ParseAmmo(n) || ParseWeapon(n) : ""; o.ammo[s] = a ? canon(a) : n ? canon(n) : ""; });
    [["Adventuring Gear ", FieldNumbers.gear], ["Extra.Gear ", FieldNumbers.extragear]].forEach(function (g) { for (var i = 1; i <= g[1]; i++) { var t = What(g[0] + "Row " + i); if (t && t.length > 2) { var a = ParseAmmo(t); if (a) o.gear.push([g[0], i, canon(a)]); } } });
    try { work(o); } catch (e) { o.err = String(e); o.work = null; }
    return o;
  };
})(globalThis);

(function (G) {
  function at(l, lvl) { return Array.isArray(l) ? Number(l[Math.min(l.length, lvl) - 1]) || 0 : Number(l) || 0; }
  function full(l) { return (l || []).filter(function (x) { return x && SpellsList[x]; }); }
  function withLevel(list, lv) { var o = {}; for (var k in list) o[k] = list[k]; o.level = lv; return o; }
  function uniq(l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }); }
  // level, highest spell level and kind of a spellcaster, worked out as the sheet's own dialog does
  function info(k) {
    var c = CurrentSpells[k], lvl = c.level; if (lvl !== undefined) { if (classes.known[k]) lvl = classes.known[k].level; else if (/feat|item/i.test(c.refType)) lvl = Math.max(1, Number(What("Character Level"))); }
    var max = 0, T = c.factor && (c.spellsTable || tDoc[c.factor[1] + "SpellTable"]); if (lvl && T) { max = T[Math.min(T.length - 1, Math.max(Math.ceil(lvl / (c.spellsTable ? 1 : c.factor[0])), 1))]; max = max.trailingIndexOf(0); max = Number(max === -1 ? 9 : max); }
    var has = !!(c.list && c.known), t = c.typeSp; if (has && t === undefined) t = !c.known.spells || Array.isArray(c.known.spells) || !isNaN(c.known.spells) ? "known" : c.known.spells;
    return { c: c, lvl: lvl, max: max, has: has, type: t || "" };
  }
  function bonusSlots(c, lvl, fn) { for (var b in c.bonus || {}) { var l = Array.isArray(c.bonus[b]) ? c.bonus[b] : [c.bonus[b]]; l.forEach(function (x, i) { var n = !x.times ? 1 : at(x.times, lvl); for (var y = 0; y < n; y++) fn(b, i, y, x); }); } }

  G.__spellOpts = function () {
    var out = []; for (var k in CurrentSpells) {
      var I = info(k), c = I.c, o = { k: k, nm: c.shortname || c.name, full: c.name, lvl: I.lvl || 0, max: I.max, type: I.type, tl: c.typeList || (I.lvl && I.max ? 1 : 2), ref: c.refType || "", off: !!(CurrentCasters.excl && CurrentCasters.excl.indexOf(k) >= 0), always: [], bo: [] }, low = c.list && c.list.level;
      if (I.has) {
        if (c.known.cantrips) o.ca = { n: at(c.known.cantrips, I.lvl || 1), sel: full(c.selectCa), opts: CreateSpellList(withLevel(c.list, [0, 0, low && low[1] ? 1 : 0]), false, c.extraSpecial ? false : c.extra || false, false, k, I.type) };
        var top = low ? low[1] : 9, extra = c.extra && !c.extraSpecial ? c.extra : false;
        if (I.type !== "list") { var n = I.type === "book" ? 0 : !c.known.spells ? 0 : at(c.known.spells, I.lvl || 1); if (I.type === "book" || n || full(c.selectSp).length) o.sp = { n: n, sel: full((c.selectSp || []).concat(c.selectSpSB || [])), opts: CreateSpellList(withLevel(c.list, [1, top]), false, extra, false, k, I.type) }; }
        else o.li = { opts: CreateSpellList(withLevel(c.list, [Math.max(low ? low[0] : 0, 1), top]), false, false, false, k, I.type) };
        if (c.known.prepared) o.pr = { n: c.calcSpellScores && Number(c.calcSpellScores.prepare) || (Array.isArray(c.known.prepared) ? at(c.known.prepared, I.lvl || 1) : 0), sel: full(c.selectPrep) };
        if (c.extra && (c.extraSpecial || I.type === "list")) o.always = full(c.extra).filter(function (x) { return SpellsList[x].level > 0 && (!I.max || SpellsList[x].level <= I.max); }); o.free = !!c.extraSpecial;
      }
      bonusSlots(c, I.lvl || 1, function (b, i, y, x) { o.bo.push({ b: b, i: i, y: y, nm: x.name || c.name, v: x.selection && x.selection[y] && SpellsList[x.selection[y]] ? x.selection[y] : "", opts: CreateSpellList(x, false, false, false, k, I.type + "-bonus"), pr: !!x.prepared }); });
      out.push(o);
    } return out;
  };
  G.__spellDB = function () { var o = []; for (var k in SpellsList) { var s = SpellsList[k]; o.push([k, getSpNm(k), s.level, String(s.school || ""), String(s.time || ""), String(s.range || ""), String(s.components || ""), String(s.duration || ""), s.ritual ? 1 : 0, (s.classes || []).join(","), String(s.description || ""), String(s.descriptionFull || ""), String(s.compMaterial || ""), String(s.save || ""), stringSource(s, "first,abbr"), s.psionic ? 1 : 0, s.firstCol ? 1 : 0]); } return o; };

  // tick or untick the prepared boxes: P = { caster: [spells] }
  G.__prepare = function (P) {
    ["SSfront", "SSmore"].forEach(function (t, ti) { String(What("Template.extras." + t) || "").split(",").forEach(function (pre) { if (!pre) return; for (var i = 0; i <= FieldNumbers.spells[ti]; i++) {
      var f = tDoc.getField(pre + "spells.remember." + i); if (!f) continue; var a = String(f.value).split("##"), l = P[a[2]]; if (!l || !SpellsList[a[0]]) continue; var c = pre + "spells.check." + i, v = String(What(c)).toLowerCase(), w = l.indexOf(a[0]) >= 0 ? "checkedbox" : "checkbox"; if (/^check(ed)?box$/.test(v) && v !== w) Value(c, w); } }); });
  };
  // choices from the app's spell chooser: P = { caster: { ca, sp, prep, bo: [[b, i, y, spell]], tl } }. Then the sheet builds its spell pages itself.
  G.__setSpells = function (P) {
    var tick = {}; for (var k in P) {
      var I = info(k), c = I.c, p = P[k]; c.abilityToUse = getSpellcastingAbility(k); if (I.lvl !== undefined) c.level = I.lvl; c.maxSpell = I.max || false; if (I.has) c.typeSp = I.type;
      if (p.ca) { c.selectCa = p.ca.slice().sort(); c.offsetCa = Math.max(0, p.ca.length - at(c.known.cantrips, I.lvl || 1)); }
      if (p.sp) { var l = OrderSpells(p.sp, "single"); c.selectSp = l.slice(0, 20); if (l.length > 20) c.selectSpSB = l.slice(20); else delete c.selectSpSB; if (I.type !== "book") c.offsetSp = Math.max(0, l.length - at(c.known.spells, I.lvl || 1)); else if (!c.offsetSp) c.offsetSp = 0; }
      c.typeList = p.tl || c.typeList || (I.lvl && I.max ? 1 : 2); if (!c.selectBo) c.selectBo = []; if (c.typeList === 3) c.selectPrep = OrderSpells(p.prep || [], "single"); else tick[k] = p.prep || [];
      if (p.bo || !c.special) {
        (p.bo || []).forEach(function (q) { var x = Array.isArray(c.bonus[q[0]]) ? c.bonus[q[0]][q[1]] : c.bonus[q[0]]; if (!x.selection) x.selection = []; x.selection[q[2]] = q[3]; });
        var S = c.special = { prepared: [], atwill: [], oncelr: [], oncesr: [], other: {} }, B = [];
        bonusSlots(c, I.lvl || 1, function (b, i, y, x) { var v = x.selection && x.selection[y] && SpellsList[x.selection[y]] ? x.selection[y] : ""; B.push(v); if (!v) return; var will = x.atwill || (SpellsList[v].level === 0 && (x.oncelr || x.oncesr)); if (x.prepared) S.prepared.push(v); if (will) S.atwill.push(v); else { if (x.oncelr) S.oncelr.push(v); if (x.oncesr) S.oncesr.push(v); } if (x.firstCol) S.other[v] = /^(atwill|oncelr|oncesr|markedbox|checkbox|checkedbox)$/.test(x.firstCol) ? x.firstCol : x.firstCol.substring(0, /\(.\)|\d-\d/.test(x.firstCol) ? 3 : 2); });
        (c.extraBo || []).forEach(function (x) { B.push(x); }); while (B.length < 20) B.push(""); c.selectBo = B; if (c.offsetBo === undefined) c.offsetBo = 0;
      }
    }
    var C = CurrentCasters, all = Object.keys(CurrentSpells); if (!C.incl && !C.excl) { C.excl = []; C.incl = all; C.glossary = false; C.emptyFields = false; C.amendSpDescr = true; C.allowSpellAdd = true; } else { C.excl = uniq(C.excl || []).filter(function (x) { return CurrentSpells[x]; }); C.incl = uniq(C.incl || []).filter(function (x) { return CurrentSpells[x]; }); all.forEach(function (x) { if (C.incl.indexOf(x) < 0 && C.excl.indexOf(x) < 0) C.incl.push(x); }); }
    SetStringifieds("spells"); GenerateSpellSheet(true); G.__prepare(tick);
  };
})(globalThis);

// names the sheet knows, used to spot items, feats and spells in session notes
(function (G) {
  function l(o) { var r = [], k; for (k in o || {}) if (o[k] && o[k].name) r.push(String(o[k].name)); return r; }
  G.__names = function () { return { magic: l(MagicItemsList), weapon: l(WeaponsList).filter(function (x) { return !/unarmed/i.test(x); }), armor: l(ArmourList).filter(function (x) { return !/unarmored/i.test(x); }), gear: l(GearList).concat(l(ToolsList), l(AmmoList)), feat: l(FeatsList), spell: l(SpellsList) }; };
})(globalThis);

// every class feature with its level, book, uses, options and what comes next, read from the sheet's own lists
(function (G) {
  function src(o, f) { var s = (o && o.source) || (f && f.source); if (!s || !s.length) return null; s = Array.isArray(s[0]) ? s[0] : s; var S = SourceList[s[0]]; return [String(s[0]), String((S && S.name) || s[0]), Number(s[1]) || 0]; }
  function text(d) { return d ? String(Array.isArray(d) ? desc(d) : d) : ""; }
  function top(k, lvl) { var c = CurrentSpells[k], T = c && c.factor && (c.spellsTable || tDoc[c.factor[1] + "SpellTable"]); if (!T || !lvl) return 0; var m = 0, r = T[Math.min(T.length - 1, Math.max(Math.ceil(lvl / (c.spellsTable ? 1 : c.factor[0])), 1))] || []; for (var i = 0; i < r.length; i++) if (r[i]) m = i + 1; return m; }
  var pick = /^\s*choose an? .*(subclass|archetype)/i;
  G.__features = function () {
    var out = [], vars = null; for (var k in classes.known) {
      var K = classes.known[k], C = CurrentClasses[k], lvl = Number(K.level) || 0; if (!C) continue; var o = { k: k, nm: C.name, sub: K.subclass ? C.subname || C.fullname || "" : "", lvl: lvl, die: C.die, src: src(C), f: [], next: null };
      var one = function (p, F) {
        var ch = GetFeatureChoice("classes", k, p, false) || "", ex = GetFeatureChoice("classes", k, p, true) || [], L = GetLevelFeatures(F, lvl, ch, "", ""), fromSub = !!(K.subclass && ClassSubList[K.subclass] && ClassSubList[K.subclass].features[p]);
        var opt = function (list, sel) { return (list || []).map(function (n) { var q = String(n).toLowerCase(), O = F[q]; if (!O) return null; var on = sel.indexOf(q) >= 0, ok = true; if (!on && testSource("", O)) return null; if (!on && O.prereqeval) try { vars = vars || gatherPrereqevalVars(); vars.choice = q; ok = typeof O.prereqeval === "function" ? O.prereqeval(vars) : eval(O.prereqeval); } catch (e) { ok = true; } if (ok === "skip") return null; return { k: q, n: String(n), nm: String(O.name || n).replace(new RegExp("^" + String(F.name).replace(/[^\w ]/g, ".") + "\\s*:\\s*"), ""), d: text(Array.isArray(O.description) && Array.isArray(O.description[0]) ? O.description[0] : O.description), on: on, ok: !!ok && ok !== "markButDisable", mk: ok === "markButDisable", src: src(O, F) }; }).filter(Boolean); };
        var act = []; [F, ch && F[ch]].forEach(function (x) { if (x && x.action) (Array.isArray(x.action[0]) ? x.action : [x.action]).forEach(function (a) { var t = String(Array.isArray(a) ? a[0] : a); if (act.indexOf(t) < 0) act.push(t); }); });
        var n = 0; if (F.extrachoices && !F.extrachoicesNotInMenu) { n = Array.isArray(F.extraTimes) ? Number(F.extraTimes[Math.min(F.extraTimes.length, lvl) - 1]) || 0 : Number(F.extraTimes) || 0; try { n += Number(getBonusClassExtraChoiceNr(k, p)) || 0; } catch (e) {} }
        return { p: p, nm: String(ch && F[ch] && F[ch].name ? F[ch].name : F.name), base: String(F.name), lv: F.minlevel || 1, sub: fromSub, by: fromSub && C.subname ? C.subname : C.name, src: src(ch && F[ch], F), add: String(L.Add || ""), use: L.Use || "", rec: String(L.Recov || ""), alt: String(L.AltRecov || ""), act: act, d: text(L.Descr), ch: F.choicesNotInMenu ? [] : opt(F.choices, [ch]), opt: /LEGACY/.test(String((F.source || [])[0])) || (F.choices || []).every(function (x) { return /^(show|hide) /i.test(x); }), ex: n > 0 || ex.length ? { n: n, l: opt((F.extrachoices || []).concat(ex.filter(function (x) { return !(F.extrachoices || []).some(function (y) { return String(y).toLowerCase() === x; }); })), ex) } : null };
      };
      for (var p in C.features) { var F = C.features[p]; if (!F || !F.name) continue; var pk = pick.test(text(F.description).replace(/^\s+/, "")); if (pk && K.subclass) continue; if ((F.minlevel || 1) > lvl) continue; var e = one(p, F); if (pk) e.pk = 1; o.f.push(e); }
      for (var N = lvl + 1; N <= 20 && !o.next && (Number(What("Character Level")) || 0) < 20; N++) {
        var l = []; for (p in C.features) { F = C.features[p]; if (!F || !F.name) continue; if (F.minlevel === N) { if (!(pick.test(text(F.description).replace(/^\s+/, "")) && K.subclass)) l.push([String(F.name), text(GetLevelFeatures(F, N, "", "", "").Descr), 1]); } else if ((F.minlevel || 1) < N && N === lvl + 1) { var c0 = GetFeatureChoice("classes", k, p, false) || "", a = GetLevelFeatures(F, lvl, c0, "", ""), b = GetLevelFeatures(F, N, c0, "", ""), A = [a.Use, a.Add], B = [b.Use, b.Add]; if (String(A) !== String(B)) l.push([String(F.name), [B[0] && String(B[0]) !== String(A[0]) ? "Uses: " + (A[0] || 0) + " becomes " + B[0] : "", B[1] && String(B[1]) !== String(A[1]) ? (A[1] ? A[1] + " becomes " : "") + B[1] : ""].filter(Boolean).join(". "), 0]); } }
        var I = C.improvements || []; if ((I[N - 1] || 0) > (I[N - 2] || 0)) l.unshift(["Ability score improvement or feat", "Raise your ability scores or take a feat.", 1]); if (top(k, N) > top(k, lvl)) l.unshift(["Level " + top(k, N) + " spells", "You can learn and prepare spells of level " + top(k, N) + ".", 1]); if (l.length) o.next = { lv: N, l: l };
      } out.push(o);
    } return out;
  };
})(globalThis);
