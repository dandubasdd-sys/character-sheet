/* spells.js: reads the short spell texts on the sheet ("8d6+1d6/SL Fire dmg; save halves") and turns them into rolls. */
"use strict";
const DMG = [["acid", "Acid", /\bacid/i], ["bludgeoning", "Bludgeoning", /\bbludg/i], ["cold", "Cold", /\bcold\b/i], ["fire", "Fire", /\bfire\b/i], ["force", "Force", /\bforce\b/i], ["lightning", "Lightning", /\bl(i)?gh?tn/i], ["necrotic", "Necrotic", /\bnecro/i], ["piercing", "Piercing", /\bpierc/i], ["poison", "Poison", /\bpoison\b/i], ["psychic", "Psychic", /\bpsych/i], ["radiant", "Radiant", /\b(radia|rad\.)/i], ["slashing", "Slashing", /\bslash/i], ["thunder", "Thunder", /\bth(un)?dr|\bthunder/i]];
const dmgTypes = (s) => DMG.map((t) => { const m = t[2].exec(s); return m ? { k: t[0], n: t[1], i: m.index } : null; }).filter(Boolean).sort((a, b) => a.i - b.i);
const MODTXT = /^\s*\+\s*(?:my\s+)?(?:spellcasting (?:ability )?(?:mod(?:ifier)?\b)?|spell(?: ability)? mod(?:ifier)?|ability mod(?:ifier)?|mod\b)/i;
// text of the spell, its level, the level it is cast at, the spellcasting modifier and the character level
function spellRolls(text, base, lvl, mod, cl) {
  // "2d12 Necrotic (d8 if at full HP)", as in Toll the Dead: other dice, as many of them, for someone who has lost no hit points
  let full = null; const t = String(text || "").replace(/\s+/g, " ").replace(/\(\s*(\d*)d(\d+)\b[^()]*\bfull (?:HP|hit points?)\s*\)/i, (_, n, d) => { full = [Number(n), Number(d)]; return ""; }).replace(/(\+\d+d\d+)\/\d*d\d+(?=\s+at CL)/i, "$1"), up = Math.max(0, lvl - base), steps = (n) => Math.floor(up / (Number(n) || 1)), out = [];
  let m = /(\d+)(?:\+(\d+)\/(\d*)SL)?\s+(?:(rays?|beams?(?:\(s\))?|darts?|bolts?|motes?|arrows?|meteors?|streaks?))\b/i.exec(t), count = m ? Number(m[1]) + (m[2] ? Number(m[2]) * steps(m[3]) : 0) : 1; const many = m && (count > 1 || m[2]) && /each|per|ray|dart|beam/i.test(t) ? m[4].replace(/\(s\)|s$/i, "").toLowerCase() : "";
  const re = /(^|[^\w.])([+-]?)(\d+)d(\d+)(?:\/(\d*)SL)?((?:\+\d+d\d+\/\d*SL|\+\d+d\d+(?![\d\/])|\+\d+\/\d*SL|\+\d+(?!d|\d|\/))*)/g;
  while ((m = re.exec(t))) {
    const end = re.lastIndex, pre = t.slice(Math.max(0, m.index - 26), m.index + m[1].length), rest = t.slice(end), sent = rest.split(/;|\.(?=\s[A-Z])/)[0], near = sent.split(/(?:\bor|&|\band)(?: \w+){0,3} \d+d\d/)[0].slice(0, 60);
    if (m[2] === "-" || /(subtract|reduce[sd]?(?: \w+)? by|lose)\s*$/i.test(pre)) continue;
    if (m[2] === "+" && /^(?:\/\d*d\d+)?\s*(?:\S+\s+){0,2}(?:at\s+)?(?:CL|class level)|^\s*per 8/i.test(rest)) continue; // "+1d8 at CL 5": already worked into the text
    if (/^\s*crit/i.test(rest)) continue;
    let q = /CL(\d+):\s*$/.exec(pre) || /SL(\d)(?:\/\d)*:\s*[^,;]*$/.exec(pre); if (q) { if (out[0] && (/CL/.test(q[0]) ? cl || 1 : lvl) >= Number(q[1])) { out[0].n = Number(m[3]); out[0].d = Number(m[4]); } continue; }
    if ((q = /^\s*at SL([\d/]+)/.exec(rest)) && out[0]) { out[0].up.push([Number(m[3]) * q[1].split("/").filter((x) => x && Number(x) <= lvl).length, Number(m[4])]); continue; }
    const ty = dmgTypes(near);
    if (m[5] !== undefined) { // "+1d6/SL Fire and Radiant" on its own adds to rolls already found
      const n = steps(m[5]); if (!n || !out.length) continue; const hit = ty.length ? out.filter((r) => ty.some((x) => x.k === r.t)) : out.filter((r) => r.d === Number(m[4])), use = / or /.test(near) || /1 dmg type\s*$/.test(pre) ? hit.slice(0, 1) : hit; use.forEach((r) => { r.up.push([Number(m[3]) * n, Number(m[4])]); }); continue;
    }
    const r = { n: Number(m[3]), d: Number(m[4]), up: [], c: 0, t: "", heal: false }, k0 = /(?:^|[^\dd])(\d+)\+$/.exec(pre); if (k0) r.c = Number(k0[1]);
    for (const x of m[6].match(/\+\d+d\d+\/\d*SL|\+\d+d\d+|\+\d+\/\d*SL|\+\d+/g) || []) { let y; if ((y = /^\+(\d+)d(\d+)\/(\d*)SL/.exec(x))) r.up.push([Number(y[1]) * steps(y[3]), Number(y[2])]); else if ((y = /^\+(\d+)d(\d+)$/.exec(x))) r.up.push([Number(y[1]), Number(y[2])]); else if ((y = /^\+(\d+)\/(\d*)SL/.exec(x))) r.c += Number(y[1]) * steps(y[2]); else r.c += Number(x); }
    if (MODTXT.test(rest)) r.c += mod || 0;
    const temp = /^[^;]{0,30}temp/i.test(rest), healing = /\b(heals?|regains?|restores?)\b[^;.]*$/i.test(t.slice(0, m.index + m[1].length)) && !ty.some((x) => x.i < 14); const pool = /^\s*HP of/i.test(rest); r.heal = !temp && !pool && (healing || !ty.length && /^[^;]{0,46}\bHP\b/.test(rest) && !/dmg|damage|max/i.test(near)); r.temp = temp; r.pool = pool;
    const buff = /(add|adds?|gain)\s*(?:an? extra\s*)?$/i.test(pre) && !ty.length;
    if (buff && !r.heal && !temp) continue;
    if (ty.length && ty[0].i < 34) { r.t = ty[0].k; r.tn = ty[0].n; r.or = / or |\/|choice/i.test(near.slice(0, 46)) && ty.length > 1 ? ty.map((x) => x.n) : null; if (r.or) { r.t = ""; r.tn = ""; } } else if (!r.heal && !temp && !/dmg|damage/i.test(near)) { const o = out[out.length - 1]; if (o && o.t && /(and|&)\s*$/.test(pre)) r.t = o.t; else r.plain = true; }
    r.weapon = /(hit|atks?|attacks?|wea\w*)\s*$/i.test(pre) || m[2] === "+" && /(hit|atks?|attack)/i.test(pre); r.lab = r.heal ? "healing" : temp ? "temporary hit points" : r.or ? r.or.join(" or ").toLowerCase() : r.t || (r.pool ? "hit points of creatures" : r.plain ? "" : "damage"); out.push(r);
  }
  const fi = full ? out.findIndex((r) => r.t) : -1; if (fi >= 0) { const r = out[fi]; r.alt = "hurt"; out.splice(fi + 1, 0, { ...r, alt: "full", n: full[0] || r.n, d: full[1], up: r.up.map(([n, d]) => [n, d === r.d ? full[1] : d]) }); }
  const ex = (r) => { const by = new Map([[r.d, r.n]]); r.up.forEach(([n, d]) => n && by.set(d, (by.get(d) || 0) + n)); return [...by].map(([d, n]) => n + "d" + d).join("+") + (r.c > 0 ? "+" + r.c : r.c < 0 ? String(r.c) : ""); };
  return { rolls: out.slice(0, 4).map((r) => ({ e: ex(r), t: r.t, heal: r.heal, temp: r.temp, lab: r.lab, ...(r.alt ? { alt: r.alt } : {}), half: !r.heal && !r.temp && !r.plain })), atk: /\b(spell (attack|atk)|(ranged|rngd|melee) (spell )?(attack|atk)\b(?! action))/i.test(t) && /spell/i.test(t), half: /save (halves|half|1\/2)|(save|miss) halv|save:? ?half|half on (a )?save|save or half|S:\s?1\/2/i.test(t), count: many ? count : 1, many };
}
