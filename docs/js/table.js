/* table.js: what happens at the table on top of the sheet. Rules switches, conditions, effects, damage and ammunition.
   Nothing here changes a number on the sheet by itself: effects and conditions are added when you roll, so an exported PDF keeps your real character. */
"use strict";
let K = { adv: {}, weap: [], ammo: {}, gear: [], wtc: [], cls: {}, prof: 0, pd: "", ed: 2024, worn: false, dexAc: 0, armAc: 0, work: null, loc: [false, false], num: { gear: 54, extra: 36 } };
const Facts = {
  t: 0, last: "",
  async install() { await Eng.raw("query", await asset("js/rules.js") + "\n;1"); await this.now(); },
  async now() { const j = await Eng.raw("query", "__facts()"); if (j === this.last) return false; this.last = j; K = JSON.parse(j); if (K.err) console.warn("facts", K.err); return true; },
  soon() { clearTimeout(this.t); this.t = setTimeout(() => this.now().then((c) => { if (c && S.view !== "sheet") UI.draw(); }).catch((e) => console.error(e)), 20); }
};

// ---------- rules switches ----------
// Kept with the character. "sheet" marks the ones the PDF has a setting for: those are read from the sheet and changed by the sheet's own code.
const RULES = {
  ed: { d: 0 }, wt: { d: true }, coin: { sheet: () => K.wtc.includes("cCoi"), set: (v) => exec("Coin weight", "(function(){var w=CurrentVars.weight,i=w.indexOf('cCoi');if(" + v + "){if(i<0)w.unshift('cCoi')}else if(i>=0)w.splice(i,1);SetStringifieds('vars');CalcWeightCarried(true)})()") },
  enc: { sheet: () => shown("Weight Heavily Encumbered"), set: (v) => exec("Encumbrance rules", "SetEncumbrance(" + v + ")") },
  bag: { sheet: () => K.loc.some(Boolean), set: (v) => exec("Bags column", "['Adventuring Gear ','Extra.Gear '].forEach(function(t,i){if((What('Gear Location Remember').split(',')[i]==='true')!==" + v + ")HideInvLocationColumn(t," + !v + ")})") },
  val: { d: true }, att: { d: true }, ammo: { d: true }, ammoauto: { d: true }, conds: { d: true }, resist: { d: true }, conc: { d: true }, crit: { d: "dice" }, hdr: { d: () => (ed() === 2014 ? "half" : "all") }, slow: { d: false }, xp: { d: true },
  pd: { sheet: () => on("Proficiency Bonus Dice"), set: () => click("Proficiency Bonus Dice") }, made: { sheet: () => on("BlueText.Players Make All Rolls"), set: (v) => exec("Players make all rolls", "setPlayersMakeAllRolls(" + v + ")") },
  points: { sheet: () => !!K.points, set: () => exec("Spell points", "ToggleSpellPoints()") }, hos: { sheet: () => K.hos || "", set: (v) => exec("Honor or sanity", "ShowHonorSanity(" + JSON.stringify(v) + ")") }
};
const rule = (k) => { const r = RULES[k]; if (r.sheet) return r.sheet(); const v = S.x.rules && S.x.rules[k]; return v !== undefined ? v : typeof r.d === "function" ? r.d() : r.d; };
const ed = () => Number(S.x.rules && S.x.rules.ed) || K.ed;
async function setRule(k, v) { const r = RULES[k]; if (r.sheet) { await r.set(v); await Facts.now(); UI.draw(); return; } (S.x.rules || (S.x.rules = {}))[k] = v; extras("Settings"); }

// ---------- effects ----------
// ac, atk, dmg, save, chk: a number or dice added. acb: base armor class without armor. acm: lowest armor class. spd: feet. spx: speed multiplier. hp: maximum hit points.
// adv and dis list what they apply to: atk, atk:melee, atk:spell, save, save:Dex, save:conc (to keep concentration), death, chk, chk:Str, sk:Acr, init
// on: a bonus for one of those alone, such as {"save:conc": "5"}. A bonus can be a number, dice, or an ability ("Int"; "Int!" is at least +1) or "Prof", worked out from the sheet when it is used
const FX = [
  { n: "Aid", hp: 5, dur: "8 hours", up: 1 }, { n: "Bane", atk: "-1d4", save: "-1d4", dur: "1 minute", foe: 1 }, { n: "Barkskin", y14: { acm: 16, conc: 1 }, y24: { acm: 17 }, dur: "1 hour" }, { n: "Bless", atk: "1d4", save: "1d4", conc: 1, dur: "1 minute" },
  { n: "Bladesong", ac: "Int!", spd: 10, adv: ["sk:Acr"], on: { "save:conc": "Int!" }, dur: "1 minute", note: "Ends if you are incapacitated, wear medium or heavy armor or a shield, or attack with two hands." },
  { n: "Crusader's Mantle", dmg: "1d4", dt: "radiant", conc: 1, dur: "1 minute" }, { n: "Divine Favor", dmg: "1d4", dt: "radiant", y14: { conc: 1 }, dur: "1 minute" }, { n: "Dodge", adv: ["save:Dex"], dur: "until your next turn", note: "Attacks against you have disadvantage if you can see the attacker." },
  { n: "Enhance Ability", pick: ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"], conc: 1, dur: "1 hour" }, { n: "Enlarge", adv: ["chk:Str", "save:Str"], dmg: "1d4", conc: 1, dur: "1 minute" }, { n: "Reduce", dis: ["chk:Str", "save:Str"], dmg: "-1d4", conc: 1, dur: "1 minute", foe: 1 },
  { n: "Flanking", adv: ["atk:melee"], dur: "while flanking", note: "Optional rule." }, { n: "Foresight", adv: ["atk", "save", "chk"], dur: "8 hours", note: "Attacks against you have disadvantage." }, { n: "Guidance", chk: "1d4", conc: 1, dur: "1 minute", y14: { note: "One ability check, then it ends." }, y24: { note: "For the one skill chosen when it was cast." } },
  { n: "Half cover", ac: 2, sv: { Dex: 2 }, dur: "while in cover" }, { n: "Three-quarters cover", ac: 5, sv: { Dex: 5 }, dur: "while in cover" }, { n: "Haste", ac: 2, spx: 2, adv: ["save:Dex"], conc: 1, dur: "1 minute" }, { n: "Slow", ac: -2, spx: 0.5, sv: { Dex: -2 }, dur: "1 minute", foe: 1 },
  { n: "Hex", dmg: "1d6", dt: "necrotic", any: 1, conc: 1, dur: "1 hour", note: "Against the hexed creature only." }, { n: "Hunter's Mark", dmg: "1d6", conc: 1, dur: "1 hour", note: "Against the marked creature only." }, { n: "Longstrider", spd: 10, dur: "1 hour" }, { n: "Mage Armor", acb: 13, dur: "8 hours" },
  { n: "Magic Weapon", atk: "1", dmg: "1", y14: { conc: 1 }, dur: "1 hour", note: "For the enchanted weapon only." }, { n: "Pass without Trace", sk: { Ste: 10 }, conc: 1, dur: "1 hour" }, { n: "Protection from Energy", pickr: ["acid", "cold", "fire", "lightning", "thunder"], conc: 1, dur: "1 hour" },
  { n: "Rage", adv: ["chk:Str", "save:Str"], res: ["bludgeoning", "piercing", "slashing"], rage: 1, dur: "1 minute", note: "No spells or concentration while raging. Not in heavy armor." }, { n: "Reckless Attack", adv: ["atk:str"], dur: "until your next turn", note: "Attacks against you have advantage." },
  { n: "Shield", ac: 5, dur: "until your next turn", note: "No damage from Magic Missile." }, { n: "Shield of Faith", ac: 2, conc: 1, dur: "10 minutes" }, { n: "Stoneskin", res: ["bludgeoning", "piercing", "slashing"], conc: 1, dur: "1 hour", y14: { note: "Nonmagical attacks only." } }, { n: "Warding Bond", ac: 1, save: 1, res: ["all"], dur: "1 hour", note: "The caster takes the same damage you take." }
];
const fxDef = (n) => { const f = FX.find((x) => x.n.toLowerCase() === String(n).toLowerCase().replace(/\s*[(/].*$/, "").trim()); if (!f) return null; const o = Object.assign({}, f, f["y" + (ed() % 100)]); delete o.y14; delete o.y24; return o; };
const sgn = (n) => (Number(n) < 0 ? "−" + Math.abs(n) : "+" + n), dstr = (d) => (/^-/.test(String(d)) ? "−" + String(d).slice(1) : "+" + d);
const WHERE = { atk: "attacks", "atk:melee": "melee attacks", "atk:ranged": "ranged attacks", "atk:weapon": "weapon attacks", "atk:spell": "spell attacks", "atk:str": "Strength attacks", save: "saving throws", "save:conc": "concentration saves", death: "death saves", chk: "ability checks", init: "initiative" };
// the value of a bonus right now: "Int!+1d4" with Intelligence 20 is "1d4+5"
function fv(v) {
  let n = 0; const d = [], s = String(v === undefined || v === null ? "" : v).replace(/[−–]/g, "-").replace(/\s+/g, ""), re = /([+-]?)(?:(\d*d\d+)|(\d+)|(Str|Dex|Con|Int|Wis|Cha|Prof)(!?))/g; let m;
  while ((m = re.exec(s))) { const g = m[1] === "-" ? -1 : 1; if (m[2]) d.push((g < 0 ? "-" : d.length ? "+" : "") + m[2]); else if (m[3]) n += g * Number(m[3]); else { const x = m[4] === "Prof" ? K.prof : num(m[4] + " Mod"); n += g * (m[5] ? Math.max(1, x) : x); } }
  return d.join("") + (n || !d.length ? (d.length && n > 0 ? "+" : "") + n : "");
}
const fn = (v) => { const n = Number(fv(v)); return isNaN(n) ? 0 : n; };
const where = (t) => WHERE[t] || t.replace(/^save:(...)$/, (m, a) => fullAb(a) + " saves").replace(/^chk:(...)$/, (m, a) => fullAb(a) + " checks").replace(/^sk:(.*)$/, (m, s) => (s === "Too" ? (toolSkill() || [0, "tool checks"])[1] : (SK.find((x) => x[0] === s) || [s, s])[1])), fullAb = (a) => (AB.find((x) => x[0] === a) || [a, a])[1];
function fxText(f) {
  const o = []; if (f.acb) o.push("AC " + f.acb + " + Dexterity without armor"); if (f.acm) o.push("AC at least " + f.acm); if (f.ac) o.push(sgn(fn(f.ac)) + " AC"); if (f.atk) o.push(dstr(fv(f.atk)) + " to attack rolls"); if (f.dmg) o.push(dstr(fv(f.dmg)) + (f.dt ? " " + f.dt : "") + " damage"); if (f.save) o.push(dstr(fv(f.save)) + " to saves"); for (const a in f.sv || {}) o.push(sgn(f.sv[a]) + " to " + fullAb(a) + " saves");
  if (f.chk) o.push(dstr(fv(f.chk)) + " to ability checks"); for (const t in f.on || {}) o.push(dstr(fv(f.on[t])) + " to " + where(t)); for (const s in f.sk || {}) o.push(sgn(f.sk[s]) + " to " + (SK.find((x) => x[0] === s) || [s, s])[1]); if (f.spd) o.push(sgn(fn(f.spd)) + " ft speed"); if (f.spx) o.push(f.spx > 1 ? "double speed" : "half speed"); if (f.hp) o.push(sgn(fn(f.hp)) + " maximum hit points"); if (f.rage) o.push(sgn(rageDmg()) + " damage with Strength attacks");
  if (f.adv && f.adv.length) o.push("advantage on " + f.adv.map(where).join(", ")); if (f.dis && f.dis.length) o.push("disadvantage on " + f.dis.map(where).join(", ")); if (f.res && f.res.length) o.push("resistance to " + f.res.map((r) => (r === "all" ? "all damage" : r)).join(", ")); if (f.pick) o.push("advantage on one ability's checks"); if (f.pickr) o.push("resistance to one energy type"); const s = o.join("; "); return s ? s[0].toUpperCase() + s.slice(1) : "";
}
const rageDmg = () => { const l = K.cls.barbarian || 0; return l >= 16 ? 4 : l >= 9 ? 3 : 2; };
const fxOn = () => S.x.fx || (S.x.fx = []);
async function fxAdd(f, mine) {
  f = Object.assign({}, f); if (f.pick) { const r = await Dlg.ask(f.n, "Which ability?", f.pick.concat("Cancel"), { cls: "narrow stackb" }); if (r.b >= f.pick.length) return false; f.adv = ["chk:" + f.pick[r.b].slice(0, 3)]; f.lab = f.pick[r.b]; delete f.pick; }
  if (f.pickr) { const r = await Dlg.ask(f.n, "Which damage type?", f.pickr.map((x) => x[0].toUpperCase() + x.slice(1)).concat("Cancel"), { cls: "narrow stackb" }); if (r.b >= f.pickr.length) return false; f.res = [f.pickr[r.b]]; f.lab = f.pickr[r.b]; delete f.pickr; }
  f.mine = f.conc && mine ? 1 : 0; if (f.mine && S.x.conc && S.x.conc !== f.n) endConc(true); const l = fxOn(), i = l.findIndex((x) => x.n === f.n); if (i >= 0) l.splice(i, 1); const h0 = hpMax(); l.push(f); if (f.mine) S.x.conc = f.n;
  extras(f.n); if (hpMax() > h0 && h0) await hpRun(f.n, { up: hpMax() - h0, base: num("HP Max") }); return true;
}
async function fxEnd(n) { const l = fxOn(), i = l.findIndex((x) => x.n === n); if (i < 0) return; const f = l[i]; l.splice(i, 1); if (f.mine && S.x.conc === n) S.x.conc = ""; extras(n + " ended"); if (fn(f.hp) > 0 && num("HP Current") > hpMax()) await hpRun(n + " ended", { cap: hpMax() }); }
function endConc(quiet) { const c = S.x.conc; S.x.conc = ""; S.x.fx = fxOn().filter((f) => !f.mine); if (!quiet) extras("Ended concentration"); return c; }

// ---------- conditions ----------
const n24 = () => ed() !== 2014;
function condFx(c) {
  const N = n24(), all = { Blinded: { dis: ["atk"] }, Frightened: { dis: ["atk", "chk"] }, Grappled: { spx: 0 }, Incapacitated: N ? { dis: ["init"] } : {}, Invisible: { adv: N ? ["atk", "init"] : ["atk"] }, Paralyzed: { fail: ["Str", "Dex"], spx: 0, dis: N ? ["init"] : [] }, Petrified: { fail: ["Str", "Dex"], spx: 0, res: ["all"], dis: N ? ["init"] : [] }, Poisoned: { dis: ["atk", "chk"] }, Prone: { dis: ["atk"] }, Restrained: { dis: ["atk", "save:Dex"], spx: 0 }, Stunned: { fail: ["Str", "Dex"], spx: N ? undefined : 0, dis: N ? ["init"] : [] }, Unconscious: { fail: ["Str", "Dex"], spx: 0, dis: N ? ["init"] : [] } };
  return Object.assign({ n: c }, all[c]);
}
function condText(c) {
  const N = n24(); return { Blinded: "Fails checks that need sight. Attacks against you have advantage; yours have disadvantage.", Charmed: "Can't attack or target the charmer with harm. The charmer has advantage on social checks.", Deafened: "Fails checks that need hearing.", Frightened: "Disadvantage on checks and attacks while you can see the source. Can't willingly move closer to it.", Grappled: "Speed 0." + (N ? " Disadvantage on attacks against anyone but the grappler." : ""), Incapacitated: "No actions, bonus actions or reactions. Concentration ends." + (N ? " Can't speak. Disadvantage on initiative." : ""), Invisible: "Attacks against you have disadvantage; yours have advantage." + (N ? " Advantage on initiative." : ""), Paralyzed: "Incapacitated, speed 0, fails Strength and Dexterity saves. Hits from within 5 ft are critical.", Petrified: "Incapacitated, speed 0, resists all damage. Fails Strength and Dexterity saves. Immune to poison" + (N ? "ed." : " and disease."), Poisoned: "Disadvantage on attacks and ability checks.", Prone: "Crawl, or spend half your speed to stand. Disadvantage on attacks. Attacks from within 5 ft have advantage; others have disadvantage.", Restrained: "Speed 0. Disadvantage on attacks and Dexterity saves. Attacks against you have advantage.", Stunned: "Incapacitated, fails Strength and Dexterity saves. Attacks against you have advantage.", Unconscious: "Incapacitated and prone, speed 0, fails Strength and Dexterity saves. Hits from within 5 ft are critical." }[c];
}
const OUT = /Incapacitated|Paralyzed|Petrified|Stunned|Unconscious/;
// sets or ends a condition; one that leaves you incapacitated ends concentration. Says what it changed, so that condBack can put it back
function condSet(c, yes) { const i = S.x.cond.indexOf(c), was = i >= 0, fx = fxOn().filter((f) => f.mine); if (was === yes) return { c, yes, did: false }; if (yes) S.x.cond.push(c); else S.x.cond.splice(i, 1); return { c, yes, did: true, ...(yes && OUT.test(c) && S.x.conc ? { lost: endConc(true), fx } : {}) }; }
function condBack(o) { if (o.did) { const i = S.x.cond.indexOf(o.c); if (o.yes && i >= 0) S.x.cond.splice(i, 1); else if (!o.yes && i < 0) S.x.cond.push(o.c); } concBack(o); }
const CONDS = ["Blinded", "Charmed", "Deafened", "Frightened", "Grappled", "Incapacitated", "Invisible", "Paralyzed", "Petrified", "Poisoned", "Prone", "Restrained", "Stunned", "Unconscious"];
function exhFx() { const e = S.x.exh; if (!e) return null; if (n24()) return { n: "Exhaustion " + e, atk: -2 * e, save: -2 * e, chk: -2 * e, spd: -5 * e }; return { n: "Exhaustion " + e, dis: ["chk"].concat(e > 2 ? ["atk", "save"] : []), spx: e > 4 ? 0 : e > 1 ? 0.5 : undefined }; }
const exhText = () => (!S.x.exh ? "" : S.x.exh > 5 ? "Six levels of exhaustion are fatal." : n24() ? sgn(-2 * S.x.exh) + " to attacks, saves and checks; speed " + sgn(-5 * S.x.exh) + " ft." : ["Disadvantage on ability checks", "speed halved", "disadvantage on attacks and saves", "maximum hit points halved", "speed 0"].slice(0, S.x.exh).join("; ") + ".");
// carried weight, leaving out bags that weigh nothing or are not with you
const nf = (v) => { const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? 0 : n; };
function gearRows() { const o = []; [["Adventuring Gear", K.num.gear, "cP2"], ["Extra.Gear", K.num.extra, "cP3"]].forEach(([b, m, w]) => { for (let i = 1; i <= m; i++) { const n = txt(b + " Row " + i); if (!n) continue; const side = m > 36 ? (i <= m / 3 ? "L" : i <= m * 2 / 3 ? "M" : "R") : i <= m / 2 ? "L" : "R", q = String(val(b + " Amount " + i)).trim(); o.push({ b, i, n: plain(n), q: q === "" ? 1 : nf(q), w: nf(val(b + " Weight " + i)), loc: String(val(b + " Location.Row " + i)).trim(), cnt: K.wtc.includes(w + side) }); } }); return o; }
const bags = () => S.x.bags || (S.x.bags = []), bagOf = (c) => bags().find((x) => x.c.toLowerCase() === String(c).toLowerCase());
function carried() { const raw = nf(val("Weight Carried")); let off = 0; gearRows().forEach((g) => { const b = g.loc && bagOf(g.loc); if (b && (b.off || b.light) && g.cnt) off += g.q * g.w; }); return { raw, off: Math.round(off * 100) / 100, v: Math.round((raw - off) * 100) / 100 }; }
function encFx() {
  if (!rule("wt")) return null; const w = carried().v, lo = (n) => nf(txt(n));
  if (rule("enc")) { const h = lo("Weight Heavily Encumbered"), e = lo("Weight Encumbered"); if (h && w >= h) return { n: "Heavily encumbered", spd: -20, dis: ["atk:str", "atk:dex", "atk:con", "chk:Str", "chk:Dex", "chk:Con", "save:Str", "save:Dex", "save:Con"] }; if (e && w >= e) return { n: "Encumbered", spd: -10 }; return null; }
  const c = lo("Weight Carrying Capacity.Field"); return c && w > c ? { n: "Over capacity", over: 1, spmax: 5 } : null;
}
function active() { const o = []; if (rule("conds")) { S.x.cond.forEach((c) => o.push(condFx(c))); const e = exhFx(); if (e) o.push(e); const w = encFx(); if (w) o.push(w); } return o.concat(fxOn()); }

// ---------- what applies to a roll ----------
// kind: atk, save, chk, init, death. key: ability for saves, skill for checks. x: {ab, melee, conc: a save to keep concentration, w: a row of the attack table, sp: which holds a spell}
// the sheet writes War Caster and the like as a note beside the saves: "Adv. on Con (Concentration) saves"
function concNote() {
  if (!plain(txt("Saving Throw advantages / disadvantages")).split(/[;,\n]/).some((t) => /(^|[^a-z])adv[a-z.]*\s.*\bconc/i.test(t))) return "";
  for (let i = 1; i <= 12; i++) if (/war caster/i.test(txt("Feat Name " + i))) return "War Caster"; return /eldritch mind/i.test(txt("Class Features")) ? "Eldritch Mind" : "Your sheet's save notes";
}
function mods(kind, key, x) {
  x = x || {}; const m = { adv: [], dis: [], add: [], fail: "" }, ab = x.ab || (kind === "init" ? "Dex" : kind === "save" ? key : ""), tags = kind === "atk" ? ["atk", x.melee ? "atk:melee" : "atk:ranged", x.w && !x.sp ? "atk:weapon" : "atk:spell", "atk:" + ab.toLowerCase()] : kind === "save" ? ["save", "save:" + key].concat(x.conc ? ["save:conc"] : []) : kind === "death" ? ["save", "death"] : kind === "init" ? ["chk", "chk:Dex", "init"] : ["chk", "chk:" + ab, "sk:" + key];
  const sheet = K.adv[kind === "save" ? key + " ST" : kind === "atk" ? "Att" : kind === "init" ? "Init" : key || "-"]; (sheet || []).forEach(([s, a]) => (a ? m.adv : m.dis).push(plain(s))); if (x.conc && concNote()) m.adv.push(concNote());
  active().forEach((f) => { if ((f.adv || []).some((t) => tags.includes(t))) m.adv.push(f.n); if ((f.dis || []).some((t) => tags.includes(t))) m.dis.push(f.n); if (kind === "save" && (f.fail || []).includes(key)) m.fail = f.n; const a = kind === "atk" ? f.atk : kind === "save" || kind === "death" ? f.save : f.chk; const put = (v) => { if (v && (v = fv(v)) !== "0") m.add.push([f.n, v]); }; put(a); if (kind === "save" && f.sv) put(f.sv[key]); if (kind === "chk" && f.sk) put(f.sk[key]); tags.forEach((t) => f.on && put(f.on[t])); });
  if (K.pd && K.work && x.w === undefined) { const e = kind === "save" ? K.work.sv[key] : kind === "chk" && key ? K.work.sk[key] : null, d = e ? e.d : x.pd || 0; if (d) m.add.push(["Proficiency", d + K.pd]); } else if (K.pd && x.pd) m.add.push(["Proficiency", x.pd + K.pd]);
  m.net = m.adv.length && m.dis.length ? 0 : m.adv.length ? 1 : m.dis.length ? -1 : 0; return m;
}
function modTag(m) { const o = []; if (m.fail) return '<em class="mt dis" title="Fails automatically: ' + esc(m.fail) + '">fails</em>'; if (m.net) o.push('<em class="mt ' + (m.net > 0 ? "adv" : "dis") + '" title="' + (m.net > 0 ? "Advantage: " + esc(m.adv.join(", ")) : "Disadvantage: " + esc(m.dis.join(", "))) + '">' + (m.net > 0 ? "adv" : "dis") + "</em>"); m.add.forEach(([s, v]) => o.push('<em class="mt" title="' + esc(s) + '">' + esc(dstr(String(v))) + "</em>")); return o.join(""); }

// ---------- numbers with effects ----------
function acNow() {
  const raw = txt("AC"), made = !!K.made, base = nf(raw) + (made ? 12 : 0), p = K.work ? K.work.ac.slice() : [["Sheet", base, []]]; let v = base; if (raw === "") return { v: "–", p: [], ch: false };
  const f = fxOn(), mb = f.filter((x) => x.acb).sort((a, b) => b.acb - a.acb)[0]; if (mb && !K.worn) { const alt = mb.acb + num("Dex Mod") + (base - K.armAc - K.dexAc); if (alt > v) { p.push([mb.n, alt - v, []]); v = alt; } } else if (mb) p.push([mb.n + " (no effect while wearing armor)", 0, []]);
  f.forEach((x) => { const n = fn(x.ac); if (n) { p.push([x.n, n, []]); v += n; } }); f.forEach((x) => { if (x.acm && x.acm > v) { p.push([x.n, x.acm - v, []]); v = x.acm; } });
  return { v: made ? sgn(v - 12) : v, n: v, p, ch: v !== base, made };
}
function speedNow() {
  const raw = plain(txt("Speed")), a = active(), why = []; let add = 0, mul = 1, max = 1e9; a.forEach((f) => { if (f.spd) { const n = fn(f.spd); add += n; why.push([f.n, sgn(n) + " ft"]); } if (f.spx !== undefined && f.spx !== null) { mul *= f.spx; why.push([f.n, f.spx === 0 ? "speed 0" : f.spx > 1 ? "doubled" : "halved"]); } if (f.spmax) { max = Math.min(max, f.spmax); why.push([f.n, f.spmax + " ft at most"]); } });
  if (!raw || !why.length) return { v: raw || "–", why, ch: false }; const met = /\bm\b/.test(raw), u = met ? 0.3 : 1; return { v: raw.replace(/\d+(?:[.,]\d+)?(?=\s*(?:ft|m\b))/g, (n) => String(Math.max(0, Math.min(max * u, Math.floor((nf(n) + add * u) * mul * 10) / 10)))), why, ch: true };
}
function hpMax() { let m = num("HP Max"); fxOn().forEach((f) => { m += fn(f.hp); }); if (rule("conds") && !n24() && S.x.exh > 3) m = Math.floor(m / 2); return m; }

// ---------- damage ----------
function defenses(type) { // {m: multiplier, why: [], ask: "text of a resistance with a condition"}
  const o = { m: 1, why: [], ask: "" }; if (!type || !rule("resist")) return o; const c = S.x.dmg || {}; let res = false;
  if (c[type] === "i") { o.m = 0; o.why.push("immune"); return o; }
  for (let i = 1; i <= 6; i++) { const t = plain(txt("Resistance Damage Type " + i)).trim(); if (!t) continue; const all = /\ball\b/i.test(t); if (!all && !dmgTypes(t).some((x) => x.k === type)) continue; const cond = /\(|nonmag|\bif\b|\bwhile\b|\bin\b|\bfrom\b/i.test(t.replace(/^all\s*(damage)?\s*$/i, "")); if (cond) o.ask = o.ask || t; else { res = true; o.why.push("resistance"); } }
  active().forEach((f) => { if ((f.res || []).some((r) => r === "all" || r === type)) { res = true; o.why.push(f.n); } }); if (!rule("conds") && S.x.cond.includes("Petrified")) { res = true; o.why.push("Petrified"); }
  if (res) { o.m = 0.5; o.ask = ""; } if (c[type] === "v") { o.v = 1; o.why.push("vulnerable"); } return o;
}
// one change to hit points, done inside the engine (hpStep in acro.js); gives back what it did, in amounts
const hpHow = () => ({ c: "HP Current", t: "HP Temp", max: hpMax(), ds: 1 });
const hpRun = async (label, o) => { const r = await Eng.run(label, "hp", Object.assign(hpHow(), o)); return r && r.hp; };
// what each of these changes would do, one after another. Changes nothing
const hpSee = async (l) => JSON.parse(await Eng.raw("hpTry", hpHow(), l));
const hpBack = (r) => ({ hp: -r.hp, t0: r.t0, t1: r.t1, on: r.on, off: r.off, blank: r.blank });
// what a hit comes to after defenses. parts: [{n, type, yes: a resistance with a condition applies}]. Asks nothing and changes nothing; ask lists what only the player knows
function weigh(parts) {
  const o = { took: 0, raw: 0, why: [], ask: [] };
  parts.forEach((p) => { const d = defenses(p.type); let x = p.n, half = d.m === 0.5; o.raw += p.n; if (d.ask) { if (p.yes === undefined) o.ask.push([p, d.ask]); else if (p.yes) { half = true; o.why.push("resistance"); } } if (d.m === 0) x = 0; else { if (half) x = Math.floor(x / 2); if (d.v) x *= 2; } o.why.push(...d.why); o.took += x; });
  o.why = [...new Set(o.why)]; return o;
}
async function hurt(n, type) {
  const parts = [{ n, type }], id = S.id, nm = type ? (DMG.find((t) => t[0] === type) || ["", ""])[1].toLowerCase() + " " : ""; let w = weigh(parts);
  for (const [p, t] of w.ask) { const r = await Dlg.ask("Does your resistance apply?", "Your sheet lists: " + t, ["Yes, take half", "No, take all", "Cancel"], { cls: "narrow stackb" }); if (r.b === 2) return; p.yes = r.b === 0; } if (w.ask.length) w = weigh(parts);
  const took = w.took, what = "Took " + took + " " + nm + "damage"; let r = took ? await hpRun(what, { hit: took }) : null, msg = what + (took !== n ? " instead of " + n + " (" + w.why.join(", ") + ")" : ""); if (took && !r) return;
  if (!r) return toast(msg + ".");
  const cc = hitConc(r, took), back = [hpBack(r)], acts = [["Undo", async () => { if (S.id !== id) return; concBack(cc); while (back.length) await hpRun("Undid damage", { back: back.pop() }); }]];
  if (r.none) acts[0] = ["Set maximum", () => ACT.hpmax()];
  msg += hitText(r); if (r.fail && !r.dies && !r.dead) acts.unshift(["Critical hit", async () => { const c = await hpRun("Critical hit at 0 hit points", { fail: 1 }); if (!c) return; back.push(hpBack(c)); toast("A critical hit is two failed death saves." + thirdFail(c.dead), [acts[acts.length - 1]]); }]);
  if (cc.lost) { msg += " Concentration on " + cc.lost + " ends."; extras("Down at 0"); }
  else if (cc.dc) { msg += " Concentration on " + cc.on + ": Con save" + concTxt() + ", DC " + cc.dc + "."; acts.unshift(["Roll save", () => concSave(cc.dc)]); }
  toast(msg, acts);
}
// What a hit does besides the numbers: at 0 hit points concentration ends, otherwise there may be a save to keep it. It asks nothing and waits for nothing, so it is saved together with the hit. concBack gives back what was lost
function hitConc(r, took) { const c = S.x.conc, fx = fxOn().filter((f) => f.mine); if (!c) return {}; if (!r.h1 && !r.none) return { lost: endConc(true), fx }; return rule("conc") ? { on: c, dc: Math.min(n24() ? 30 : 1e9, Math.max(10, Math.floor(took / 2))) } : {}; }
function concBack(c) { if (!c.lost || S.x.conc) return; S.x.conc = c.lost; (c.fx || []).forEach((f) => { if (!fxOn().some((x) => x.n === f.n)) fxOn().push(f); }); }
const thirdFail = (d) => (d ? " That is the third failed death save." : "");
// how the hit went, to follow "Took 12 damage"
function hitText(r, crit) {
  const o = r.none ? ", but the sheet has no hit points to take it from." : r.h0 || !r.rest ? "." : r.dies || r.fail ? " at 0 hit points." : "."; if (r.dies) return o + (r.h0 ? " Down at 0, and the damage left over is as much as your maximum hit points, which kills outright." : " That is as much as your maximum hit points, which kills outright.");
  return o + (r.fail ? (crit ? " Two failed death saves, because it was a critical hit." : " One failed death save.") + thirdFail(r.dead) : r.h0 && !r.h1 ? " Down at 0 hit points." : "");
}
// what the save to keep concentration adds, when that differs from an ordinary Constitution save
function concTxt() { const m = mods("save", "Con", { conc: 1 }), o = mods("save", "Con"); if (m.fail || (m.add.length === o.add.length && m.net === o.net)) return ""; return " " + dstr(fv([num("Con ST Mod")].concat(m.add.map((x) => x[1])).map((v) => (/^-/.test(String(v)) ? v : "+" + v)).join(""))) + (m.net > 0 ? " with advantage" : m.net < 0 ? " with disadvantage" : ""); }
// true if it held, false if not, and nothing if it wasn't rolled or there is no DC to hold it against
function concSave(dc) { const r = rollD20("save", "Con", txt("Con ST Mod"), "Concentration save", { conc: 1 }); if (!r) return; if (!dc) return toast("Rolled " + r.v + " to keep " + S.x.conc + ". You need 10, or half the damage if that is higher.", "Lost it", () => toast("Lost concentration on " + endConc() + ".")); if (r.v >= dc) { toast("Kept concentration on " + S.x.conc + " (" + r.v + " against DC " + dc + ")."); return true; } const c = endConc(); toast("Lost concentration on " + c + " (" + r.v + " against DC " + dc + ")."); return false; }
async function heal(n) { const id = S.id, r = await hpRun("Healed " + n, { heal: n }); if (r) toast("Healed " + r.hp + ".", "Undo", () => { if (S.id === id) hpRun("Undid healing", { back: hpBack(r) }); }); }

// ---------- dice ----------
// whoever wants to know what is rolled with the sheet's own buttons: the Fight screen of a live game (deeds.js). Elsewhere nobody does
const Heard = { on: () => false, hit() {}, dmg() {}, cast() {} };
const Dice = { log: pref.get("rolls", []), mode: 0,
  // x: {dmg, crit, net: advantage from the rules, add: [[source, dice or number]]}
  roll(expr, label, x) {
    x = x || {}; const parse = (s) => plain(s).replace(/\s+/g, "").replace(/[−–]/g, "-"); let e = parse(expr), parts = [], tot = 0, hi = false, lo = false; if (!e) return null;
    const mode = x.dmg ? 0 : this.mode, net = Math.sign((x.net || 0) + mode), one = (s, src) => {
      const re = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/gi; let m, any = false;
      while ((m = re.exec(s))) { any = true; const sg = (m[1] || m[4]) === "-" ? -1 : 1, pre = sg < 0 ? "− " : parts.length ? "+ " : "", post = src ? " " + src : "";
        if (m[3]) { let c = Math.min(200, Number(m[2] || 1)), sd = Number(m[3]), r = [], fix = 0; if (sd < 1) continue; if (x.crit) { if (rule("crit") === "max") fix = c * sd; else c *= 2; } const adv = sd === 20 && c === 1 && !x.dmg && !src ? net : 0; for (let i = 0; i < c + (adv ? 1 : 0); i++) r.push(1 + Math.floor(Math.random() * sd)); let k = r; if (adv) k = [adv > 0 ? Math.max(...r) : Math.min(...r)]; if (sd === 20 && c === 1 && !src) { hi = k[0] === 20; lo = k[0] === 1; } tot += sg * (k.reduce((a, b) => a + b, 0) + fix); parts.push(pre + "[" + r.join(", ") + "]" + (adv ? (adv > 0 ? " highest" : " lowest") : "") + (fix ? " + " + fix : "") + post); }
        else { tot += sg * Number(m[5]); parts.push(pre + m[5] + post); } }
      return any; };
    if (!one(e)) return null; (x.add || []).forEach(([s, v]) => { v = parse(String(v)); one(/^[+-]/.test(v) ? v : "+" + v, s); });
    const r = { t: Date.now(), l: label || expr, e: (x.crit ? "critical " : "") + e, p: parts.join(" "), v: tot, hi, lo }; this.push(r); if (!x.dmg) this.mode = 0; UI.dice(r); return r;
  },
  push(r) { this.log.unshift(r); this.log.length = Math.min(this.log.length, 40); pref.set("rolls", this.log); }
};
const d20 = (mod) => { const m = parseInt(String(mod).replace(/[−–]/g, "-"), 10) || 0; return "1d20" + (m < 0 ? m : "+" + m); };
function rollD20(kind, key, bonus, label, x) { const m = mods(kind, key, x); if (m.fail) { const r = { t: Date.now(), l: label, p: m.fail, v: "Fails", hi: false, lo: false }; Dice.push(r); UI.dice(r); return null; } const r = Dice.roll(d20(bonus), label, { net: m.net, add: m.add }); if (r) { const why = m.net > 0 ? m.adv : m.net < 0 ? m.dis : []; if (why.length) r.p += " (" + [...new Set(why)].join(", ") + ")"; UI.dice(r); } return r; }

// ---------- ammunition ----------
function ammoFor(k) { if (!k) return null; for (const s of ["Left", "Right"]) if (K.ammo[s] === k) return { f: "Ammo" + s + "Display.Amount", n: num("Ammo" + s + "Display.Amount"), t: plain(txt("Ammo" + s + "Display.Name")) }; const g = K.gear.find((x) => x[2] === k); if (g) { const f = g[0] + "Amount " + g[1]; return { f, n: val(f) === "" ? 1 : num(f), t: plain(txt(g[0] + "Row " + g[1])), gear: 1 }; } return null; }
async function useAmmo(i) {
  const w = K.weap[i - 1]; if (!w || !w.am || !rule("ammo") || !rule("ammoauto")) return true; const a = ammoFor(w.am);
  if (!a) { toast("No " + String(w.an).toLowerCase() + " on the sheet, so none were used up. Add them under Ammunition."); return true; }
  if (a.n < 1) { const r = await Dlg.ask("Out of ammunition", "The sheet shows 0 of " + a.t + ".", ["Attack anyway", "Cancel"], { cls: "narrow stackb" }); return r.b === 0; }
  await setF(a.f, String(a.n - 1)); const s = S.x.spent || (S.x.spent = {}); s[w.am] = (s[w.am] || 0) + 1; extras("Used ammunition"); return true;
}
async function recoverAmmo(k) { const n = (S.x.spent || {})[k] || 0, a = ammoFor(k), b = Math.floor(n / 2); if (a && b) await setF(a.f, String(a.n + b)); delete S.x.spent[k]; extras("Recovered ammunition"); toast(b ? "Recovered " + b + " of " + n + " used." : "Nothing recovered: only 1 was used."); }
async function attack(i, how) {
  const p = "Attack." + i + ".", nm = plain(txt(p + "Weapon") || txt(p + "Weapon Selection")), w = (K.work && K.work.atk[i - 1]) || {}; if (how !== "melee" && !(await useAmmo(i))) return;
  const r = rollD20("atk", "", txt(p + "To Hit"), nm + (how === "thrown" ? " thrown" : " attack"), { ab: w.a || "", melee: how === "melee", w: 1, sp: (K.weap[i - 1] || {}).sp, pd: w.d }); if (r) Heard.hit(i, r); if (r && r.hi) toast("Natural 20. Roll critical damage.", [["Roll critical", () => attackDmg(i, true, how)]]);
}
function attackDmg(i, crit, how) { const p = "Attack." + i + ".", nm = plain(txt(p + "Weapon") || txt(p + "Weapon Selection")), w = K.weap[i - 1] || {}, ab = K.work && K.work.atk[i - 1] ? K.work.atk[i - 1].a : "", r = Dice.roll(txt(p + "Damage"), nm + (crit ? " critical" : " damage"), { dmg: 1, crit, add: dmgAdds(w, ab) }); if (r) Heard.dmg(i, r, !!crit); return r; }
const dmgAdds = (w, ab) => { const o = []; fxOn().forEach((f) => { if (f.dmg && (!w.sp || f.any)) o.push([f.n, fv(f.dmg)]); if (f.rage && ab === "Str" && !w.sp) o.push([f.n, rageDmg()]); }); return o; };
