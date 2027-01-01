/* deeds.js: only in the party version. The Fight screen: who you can reach, your attacks, spells and features in one place, and what you did, sent to the DM.
   The buttons are the sheet's own. Heard (table.js) says what was rolled with them while this screen is open, and it is put ready to send. Whoever rolls real dice types it in instead.
   Nothing here changes a monster, or anyone else's sheet: it waits for the DM, who says what it does (see deed in fight.js). */
"use strict";
const Deeds = {
  to: {}, d: null, sent: [], show: "all", bad: "", busy: false, dlg: null, side: false, seen: new Set(), // side: your own side is unfolded, on a phone. to: who is ticked. d: what is ready to send, {k: hit, heal or temp, w: with what, h: total to hit, crit, parts: [{n, type}], full: the same for someone who has lost no hit points, sv, half, src: the attack or the cast it came from}. sent: what went out in this fight, newest first, {id, t, st: wait, done or no}
  KINDS: [["hit", "Damage"], ["heal", "Healing"], ["temp", "Temporary HP"]], SHOW: [["all", "All"], ["attack", "Attacks"], ["spell", "Spells"], ["bonus", "Bonus actions"], ["reaction", "Reactions"], ["action", "Actions"], ["limited", "Limited use"]],
  inn: () => Live.on() && !!Turns.f && !!Turns.me(), on: () => S.view === "fight" && !!Turns.f && !!Turns.me(),
  reset() { Object.assign(this, { to: {}, d: null, sent: [], bad: "", busy: false, side: false }); this.close(); },
  // the DM's page has said how the fight stands. f0: how it stood before
  hear(f0) { const f = Turns.f; if (!f || !f0 || f.id !== f0.id) this.reset(); if (f) for (const i in this.to) if (!f.l.some((x) => x.id === i && !x.dn)) delete this.to[i]; if (!S.ready) return; this.lead(); if (S.view !== "fight") return; if (!f && f0) { UI.go("play"); return toast("The fight is over."); } this.draw(); },
  // On a phone, whoever is on Actions when a fight is on goes to the Fight screen by themself: what is rolled on Actions never reaches the DM. Not while they type, edit, hold a finger down or have something open
  lead() { if (Ph.on && S.view === "play" && this.inn() && !S.edit && !Party.down && !$("dialog[open]") && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) { UI.go("fight"); scrollTo(0, 0); } },
  draw() { if (S.view === "fight" && S.ready) UI.draw(); this.fill(); },

  // ---------- who ----------
  foes: () => Turns.f.l.filter((x) => x.k === "m" && !x.dn), mates: () => Turns.f.l.filter((x) => x.k !== "m"),
  // a fight with one monster left needs no tick
  picked(hit) { const l = hit ? this.foes() : this.mates(), p = l.filter((x) => this.to[x.id]); return p.length || !hit || l.length !== 1 ? p : l; },
  // On a phone, several of a kind share their name: Goblin 1 2 3, in the order of their numbers. Each button still holds the whole name, for a screen reader
  chips(l, hit) {
    const p = this.picked(hit), me = Turns.me(), one = (x, t) => { const y = p.includes(x), w = x.dn ? "Down" : x.w || ""; return btn("dto", (t || esc(x.n)) + (x === me ? " (you)" : "") + (w ? " <small>" + esc(w) + "</small>" : ""), y ? "on" : "", { id: x.id }).replace("<button", '<button aria-pressed="' + y + '"'); }; if (!Ph.on || !hit) return l.map((x) => one(x)).join("");
    const kinds = new Map(); for (const x of l) { const m = /^(.+) (\d+)$/.exec(x.n), k = m ? "n " + m[1] : "i " + x.id; kinds.set(k, (kinds.get(k) || []).concat({ x, k: m && m[1], n: m && Number(m[2]) })); }
    return [...kinds.values()].map((g) => (g.length < 2 ? one(g[0].x) : '<span class="dkind"><b aria-hidden="true">' + esc(g[0].k) + "</b>" + g.sort((a, b) => a.n - b.n).map(({ x, k, n }) => one(x, '<span class="sr">' + esc(k) + " </span>" + n)).join("") + "</span>")).join("");
  },

  // On a phone your own side is folded away, so that the enemies and your attacks are on the screen together. It opens by itself for whatever is for them
  own() {
    const l = this.mates(), p = l.filter((x) => this.to[x.id]), all = '<div class="chips" role="group" aria-label="Your side">' + this.chips(l, false) + "</div>", type = btn("dtype", Ph.on ? "Type in a roll" : "Type in what you rolled", ""); if (!Ph.on) return all + '<p class="hint">Tap who it is for, then roll below. Or roll your own dice and type it in.</p><div class="btns">' + type + "</div>";
    const must = !!this.d && this.d.k !== "hit", open = this.side || must; return '<div class="btns dside">' + btn("dside", "Your side" + (p.length && !open ? ": " + esc(p.map((x) => x.n).join(", ")) : ""), p.length && !open ? "on" : "").replace("<button", '<button aria-expanded="' + open + '"' + (must ? " disabled" : "")) + type + "</div>" + (open ? all : "");
  },

  // ---------- what was rolled ----------
  type: (s) => { const t = dmgTypes(String(s || ""))[0]; return t && Live.TYPES.includes(t.k) ? t.k : ""; }, part: (v, type) => ({ n: Math.max(0, v), type }),
  name: (i) => plain(txt("Attack." + i + ".Weapon") || txt("Attack." + i + ".Weapon Selection")).slice(0, 60),
  hit(i, r) { this.d = { k: "hit", w: this.name(i), h: r.v, crit: r.hi, parts: [], src: "a" + i }; this.bad = ""; this.draw(); },
  dmg(i, r, crit) { const d = this.d && this.d.src === "a" + i ? this.d : (this.d = { k: "hit", w: this.name(i), h: "", parts: [], src: "a" + i }); d.parts = [this.part(r.v, this.type(txt("Attack." + i + ".Damage Type")))]; if (crit) d.crit = true; this.bad = ""; this.draw(); },
  // c: {nm, g, s, R, k: which roll, st: this one cast}. Two kinds of damage are added up. The same kind twice is the same thing rolled again, or what it does otherwise, unless there are several darts
  cast(c, r, crit) {
    const { R, s, g, k, st } = c, q = k === "atk" ? null : R.rolls[k], w = c.nm.slice(0, 60), dc = Number((/\d+/.exec(g.dc) || [])[0]), ab = (AB.find((a) => String(s.save).includes(a[0])) || [])[0], sv = ab && dc ? { sv: [ab, dc], ...(R.half ? { half: true } : {}) } : {}; let d = this.d && this.d.src === st ? this.d : null; this.bad = "";
    if (!q) this.d = { k: "hit", w, h: r.v, crit: r.hi, parts: [], src: st };
    else if (q.heal || q.temp) this.d = { k: q.heal ? "heal" : "temp", w, h: "", parts: [{ n: r.v, type: "" }], src: st };
    else if (q.t || q.half) {
      const p = this.part(r.v, Live.TYPES.includes(q.t) ? q.t : ""); if (!d || d.k !== "hit" || (R.atk && s.save && d.parts.length)) d = { k: "hit", w, h: "", parts: [], src: st }; // an attack and then a save, as with Ice Knife, are two things
      if (!(R.atk && d.h !== "")) Object.assign(d, sv); if (crit) d.crit = true; if (q.alt === "full") d.full = [p]; else { const o = d.parts.find((x) => x.type === p.type); if (!o) d.parts = d.parts.concat(p).slice(-4); else o.n = R.many && !R.atk ? o.n + p.n : p.n; } this.d = d;
    } this.draw();
  },

  // ---------- in words ----------
  amount(d) { const l = (p) => p.map((x) => x.n + (x.type ? " " + x.type : "")).join(" and "); return d.k === "hit" ? l(d.parts) + (d.full && d.full.length ? ", or " + l(d.full) + " if unhurt" : "") : (d.parts[0] || { n: 0 }).n + (d.k === "heal" ? " healing" : " temporary HP"); },
  tray() {
    const d = this.d; if (!d) return ""; const hit = d.k === "hit", to = this.picked(hit), none = !d.parts.length, i = /^a(\d)$/.exec(d.src), dm = i && txt("Attack." + i[1] + ".Damage");
    return '<div class="dtray" role="region" aria-label="Ready to send" data-quiet="1"><p><b>' + esc(d.w || (hit ? "Damage" : "Healing")) + "</b> " + esc([d.h !== "" ? d.h + " to hit" + (d.crit ? ", natural 20" : "") : "", none ? "" : this.amount(d)].filter(Boolean).join(" · ")) + "<small>" + (to.length ? "To " + esc(to.map((x) => x.n).join(", ")) : hit ? "Tap who you hit, under Who" : "Tap who it is for, under Who") + "</small></p>" + (this.bad && !this.dlg ? '<p class="warn" role="alert">' + this.bad + "</p>" : "") + '<div class="btns">' +
      (none && dm ? btn("adm", "Roll " + (d.crit ? "critical " : "") + "damage", "main", { i: i[1], ...(d.crit ? { crit: 1 } : {}) }) : btn("dsend", "Send to DM", "main").replace("<button", "<button" + (this.busy || none ? " disabled" : ""))) + btn("dtype", none ? "Type it in" : "Change", "") + btn("ddrop", none ? "Missed" : "Clear", "") + "</div></div>";
  },
  past() { const l = this.sent.filter((x, i) => i < (Ph.on ? 1 : 3) || x.st === "wait"); return l.length ? '<ul class="dsent" aria-label="What you sent">' + l.map((x) => "<li>" + esc(x.t) + " <small>" + { wait: "Waits for your DM", done: "Done", no: "Not used" }[x.st] + "</small></li>").join("") + "</ul>" : ""; },

  // ---------- sending ----------
  async send() {
    const d = this.d, f = Turns.f; if (!d || !f || !Party.tk || this.busy) return; const hit = d.k === "hit", no = (t) => { this.bad = t; this.draw(); }, whole = (v) => (/^\d{1,4}$/.test(String(v).trim()) ? Number(v) : 0), clean = (l) => (l || []).map((p) => ({ n: whole(p.n), type: p.type || "" })).filter((p) => p.n > 0);
    const to = this.picked(hit), parts = clean(d.parts), full = clean(d.full), h = String(d.h === undefined ? "" : d.h).trim().replace(/[−–]/g, "-"); if (!to.length) { no(hit ? "Tap who you hit first." : "Tap who it is for first."); const e = $(".dwho"); if (e && !this.dlg) e.scrollIntoView({ block: "center" }); return; } if (to.length > 12) return no("Up to 12 at once."); if (!parts.length) return no("Type the amount, a whole number."); if (h && !/^[+-]?\d{1,2}$/.test(h)) return no("Your total to hit is a whole number. Leave it empty if you didn't roll one.");
    const me = Turns.me(), self = !hit && to.includes(me), rest = to.filter((x) => x !== me || hit); this.busy = true; this.draw(); let id = "";
    try { if (rest.length) id = await Party.tk.say({ t: "deed", f: f.id, k: d.k, on: rest.map((x) => x.id), ...(hit ? { parts, ...(full.length ? { full } : {}), ...(d.sv ? { sv: d.sv } : {}), ...(d.half ? { half: true } : {}) } : { n: parts[0].n }), ...(d.w ? { w: d.w } : {}), ...(h ? { h: Number(h) } : {}), ...(d.crit ? { crit: true } : {}) }); } finally { this.busy = false; } if (rest.length && !id) return no("That could not be sent. Tell your DM.");
    if (rest.length) this.sent = [{ id, t: this.amount({ ...d, parts, full }) + " to " + rest.map((x) => x.n).join(", "), st: "wait" }].concat(this.sent).slice(0, 12); this.d = null; this.bad = ""; this.close(); this.draw(); { const D = $("#dice"); if (D.classList.contains("mini")) D.classList.remove("show", "mini"); } /* the roll is listed under Who now, and it lay over the next attack */ if (rest.length) toast("Sent to your DM."); if (self) await (d.k === "heal" ? heal(parts[0].n) : hpRun("Temporary hit points", { temp: parts[0].n })); // your own sheet is yours to change
  },
  // what the DM did with it. It needs no answer, so it is never a prompt
  answers() {
    if (!Party.tk || !S.ready || S.id !== Party.id || Party.over) return; for (const i of Party.tk.says) { if (!i.b.a || this.seen.has(i.id)) continue; this.seen.add(i.id); const s = this.sent.find((x) => x.id === i.b.re); if (s) s.st = i.b.no ? "no" : "done"; if (i.b.no) toast("Your DM didn't use what you sent" + (S.view === "fight" ? "." : " from the Fight screen.")); Party.tk.reply(i.id).then((ok) => { if (!ok) this.seen.delete(i.id); }); if (s) setTimeout(() => this.draw()); }
  },

  // ---------- typing it in ----------
  form() {
    const d = this.d, hit = d.k === "hit", in1 = (id, v, t, x) => '<label class="fl"><span>' + t + '</span><input id="' + id + '" autocomplete="off" ' + x + ' value="' + esc(v === undefined ? "" : v) + '"></label>', num = 'inputmode="numeric" maxlength="4"', type = (id, v, t) => '<label class="fl"><span>' + t + '</span><select id="' + id + '"><option value="">Any</option>' + Live.TYPES.map((x) => '<option value="' + x + '"' + (x === v ? " selected" : "") + ">" + x[0].toUpperCase() + x.slice(1) + "</option>").join("") + "</select></label>", p = d.parts, l = hit ? this.foes() : this.mates();
    return '<form class="dform" data-quiet="1"><div class="chips" role="group" aria-label="What it is">' + this.KINDS.map(([k, t]) => '<button type="button" data-d="k" data-v="' + k + '" class="' + (k === d.k ? "on" : "") + '" aria-pressed="' + (k === d.k) + '">' + t + "</button>").join("") + '</div><h3>Who is it for?</h3><div class="chips" role="group" aria-label="Who is it for?">' + (this.chips(l, hit).replace(/data-a="dto"/g, 'data-d="to"') || "Nobody you can see.") + '</div><div class="dtwo">' + in1("dn", p[0] && p[0].n, d.full ? "Amount, if it is already hurt" : "Amount", num) + (hit ? type("dt", p[0] && p[0].type, "Damage type") : "") + "</div>" +
      (d.full ? '<div class="dtwo">' + in1("du", d.full[0] && d.full[0].n, "Amount, if it has lost no hit points", num) + "</div>" : "") + (!hit ? "" : p.length > 1 || this.two ? '<div class="dtwo">' + in1("dn2", p[1] && p[1].n, "And", num) + type("dt2", p[1] && p[1].type, "Second type") + "</div>" : '<button type="button" class="lnk" data-d="two">Add a second damage type</button>') + '<div class="dtwo">' + (hit ? in1("dh", d.h, "Your total to hit, if you rolled one", 'inputmode="text" maxlength="3"') : "") + in1("dw", d.w, "With what. You can leave it empty", 'maxlength="60"') + "</div>" + (this.bad ? '<p class="warn" role="alert">' + this.bad + "</p>" : "") + '<footer><button class="main"' + (this.busy ? " disabled" : "") + '>Send to your DM</button><button type="button" data-d="x">Back</button></footer></form>';
  },
  // what is in the fields, into d
  read() { const d = this.d, D = this.dlg; if (!d || !D) return; const v = (i) => { const e = $("#" + i, D); return e ? e.value : undefined; }, p = (n, t, was) => ({ n: v(n) || "", type: v(t) === undefined ? (was || {}).type || "" : v(t) }); const l = [p("dn", "dt", d.parts[0])]; if (v("dn2") !== undefined) l.push(p("dn2", "dt2", d.parts[1])); d.parts = l.concat(d.parts.slice(2)); if (d.full) d.full = [{ n: v("du") || "", type: l[0].type }]; if (v("dh") !== undefined) { if (String(d.h) !== v("dh").trim()) d.crit = false; d.h = v("dh").trim(); } d.w = v("dw").trim(); },
  fill() { const D = this.dlg, b = D && $(".body", D); if (!b) return; if (!this.d || !Turns.f) return this.close(); const a = document.activeElement, id = a && D.contains(a) ? a.id : ""; b.innerHTML = this.form(); const e = id && $("#" + id, b); if (e) e.focus(); },
  open() {
    if (!Turns.f || this.dlg) return; if (!this.d) this.d = { k: "hit", w: "", h: "", parts: [], src: "typed" }; this.bad = ""; this.two = this.d.parts.length > 1; const d = (this.dlg = Dlg.open('<h2>Tell your DM what you did</h2><div class="body"></div>', "narrow", () => this.back())); this.fill();
    d.addEventListener("input", () => this.read()); d.addEventListener("change", () => this.read()); d.addEventListener("submit", (e) => { e.preventDefault(); this.read(); this.send().catch(oops); });
    d.addEventListener("input", () => { const w = this.bad && $(".warn", d); this.bad = ""; if (w) w.remove(); }); // what was wrong is being put right
    d.addEventListener("click", (e) => { const b = e.target.closest("[data-d]"), k = b && b.dataset.d; if (!b) return; this.read(); this.bad = ""; if (k === "x") return this.back(); if (k === "to") this.tick(b.dataset.id); else { if (k === "k") { this.d.k = b.dataset.v; if (this.d.k !== "hit") { this.d.parts = this.d.parts.slice(0, 1); delete this.d.full; } } else this.two = true; this.fill(); } }); const i = $("#dn", d); if (i && !Ph.on) i.focus();
  },
  back() { const d = this.d; if (d && d.src === "typed" && !d.parts.some((p) => String(p.n).trim())) this.d = null; this.close(); this.draw(); },
  close() { const d = this.dlg; this.dlg = null; this.two = false; if (d) Dlg.shut(d); },
  tick(id) { const hit = Turns.f && this.foes().some((x) => x.id === id), one = hit && !this.foes().some((x) => this.to[x.id]) && this.foes().length === 1; if (this.to[id] || one) delete this.to[id]; else this.to[id] = true; this.bad = ""; this.draw(); },

  // ---------- spells, as short as they can be ----------
  // when: "", or only those with that casting time
  spells(when) {
    const all = spellList().flatMap((g) => g.sp.map((s) => ({ g, s }))).filter(({ s }) => ready(s) && (!when || when.test(say.time(s.t)))), sl = K.points ? [] : slots(), pt = K.points ? pointsRow() : null, left = (n) => sl.filter((x) => x.l >= n).reduce((a, x) => a + Math.max(0, x.max - x.used), 0), seen = new Set(); let last = null;
    const l = all.map((o) => ({ ...o, nm: o.s.n.replace(/\s*\(R\)|\*/g, "").trim(), r: castable(o.g, o.s).r(o.s.lvl) })).filter((o) => { const k = o.nm + o.g.cls; if (seen.has(k) || (!o.s.lvl && !when && this.show === "all" && o.r.rolls.some((x) => x.t || x.lab === "damage" || / or /.test(x.lab)))) return false; seen.add(k); return true; }).sort((a, b) => a.s.lvl - b.s.lvl || a.nm.localeCompare(b.nm)); if (!l.length) return ""; // cantrips that deal damage are among the attacks
    return (when ? "" : '<div class="slotbar">' + (pt ? "<div><span>Spell points</span> <b>" + (pt.max - pt.used) + "</b> of " + pt.max + "</div>" : "") + sl.map((s) => '<div class="' + (s.used >= s.max ? "out" : "") + '"><span>Level ' + s.l + " slots</span>" + pips(s.max, s.used, "slot", { l: s.l }) + "</div>").join("") + "</div>") + '<div class="rows">' + l.map(({ g, s, nm, r }) => {
      const h = s.lvl === last || when ? "" : '<h3 class="slv">' + (s.lvl ? "Level " + s.lvl : "Cantrips") + (s.lvl && !pt ? "<small>" + (left(s.lvl) ? left(s.lvl) + " slot" + (left(s.lvl) > 1 ? "s" : "") + " can cast these" : "no slots left") + "</small>" : "") + "</h3>"; last = s.lvl;
      return h + '<div class="rw"><span class="nm">' + esc(nm) + "<small>" + esc([say.time(s.t), say.range(s.r), r.atk && g.atk ? g.atk + " to hit" : "", s.save && g.dc ? s.save + " save " + g.dc : "", r.rolls.filter((x) => x.lab && x.alt !== "full").map((x) => (r.count > 1 ? r.count + " × " : "") + x.e + " " + x.lab).join(", "), isConc(s.du) ? "Concentration" : ""].filter(Boolean).join(" · ")) + '</small></span><span class="rt">' + btn("cast", "Cast", "", { id: s.p + s.i }) + "</span></div>";
    }).join("") + "</div>";
  }
};
Views.fight = () => {
  if (!Live.on()) return Views.play(); // live games are hidden: the same as Actions, with nothing about a DM
  const f = Turns.f; if (!f || !Turns.me()) return '<div class="blank"><h2>' + (f ? "You aren't in this fight yet" : "No fight is on") + "</h2><p>" + (f ? "Your DM can add you to it." : "When your DM runs one, your attacks, spells and features are here together.") + "</p>" + btn("go", "Back to your sheet", "main", { v: "play" }) + "</div>";
  feLoad(); const D = Deeds, k = D.show, has1 = spellList().length, foes = D.foes(), part = Object.fromEntries(playCards("all").map(([a, h]) => [a, h])), one = (a) => (k === "all" || k === a ? part[a] || "" : ""), times = { bonus: /bonus/i, reaction: /reaction/i }, sp = (k === "all" || k === "spell") && has1 ? D.spells() : "", timed = times[k] && has1 ? D.spells(times[k]) : "";
  return '<div class="dfight"><div class="dtop"><section class="fr dwho" data-quiet="1"><h2>' + (!Ph.on ? "Who" : D.d && D.d.k !== "hit" ? "Who is it for?" : "Who do you hit?") + "</h2>" + (foes.length ? '<div class="chips" role="group" aria-label="Enemies">' + D.chips(foes, true) + "</div>" : '<p class="hint">No enemies you can see.</p>') + D.own() + D.past() + "</section>" + (Ph.on ? "" : hpBox()) + "</div>" +
    '<div class="chips flt" role="group" aria-label="What to show">' + D.SHOW.filter(([a]) => a !== "spell" || has1).map(([a, t]) => btn("dshow", t, k === a ? "on" : "", { v: a }).replace("<button", '<button aria-pressed="' + (k === a) + '"')).join("") + '</div><div class="pbody dall"><div>' + one("attack") + (sp ? card("Spells", sp) : "") + (timed ? card(k === "bonus" ? "Bonus action spells" : "Reaction spells", timed) : "") + "</div><div>" + one("bonus") + one("reaction") + one("limited") + one("action") + "</div></div>" + D.tray() + "</div>";
};
Object.assign(ACT, { dside: () => { Deeds.side = !Deeds.side; Deeds.draw(); }, dto: (d) => Deeds.tick(d.id), dsend: () => Deeds.send(), dtype: () => Deeds.open(), ddrop: () => { Deeds.d = null; Deeds.bad = ""; Deeds.draw(); }, dshow: (d) => { Deeds.show = d.v; UI.draw(); } });
Object.assign(Heard, { on: () => Deeds.on(), hit: (...a) => Deeds.on() && Deeds.hit(...a), dmg: (...a) => Deeds.on() && Deeds.dmg(...a), cast: (...a) => Deeds.on() && Deeds.cast(...a) });
// During a fight the button Actions is called Fight and leads here: what is rolled on Actions never reaches the DM. Editing is only possible there
Ph.to = (v) => (v === "play" && Deeds.inn() && !S.edit ? "fight" : v);
{ const f = Ph.bar; Ph.bar = function () { f.call(Ph); const inn = Deeds.inn(), b = $('#bbar [data-v="play"]'), t = $("span", b), tab = inn && !S.edit, w = tab ? "Fight" : "Actions"; if (t.textContent !== w) t.textContent = w; if (tab && S.view === "play") b.removeAttribute("aria-current"); if (S.view === "fight" && Live.on()) { $("#vt").textContent = inn ? "" : "Fight"; $("#vt").hidden = inn; if (inn) b.setAttribute("aria-current", "page"); $("#bmore").removeAttribute("aria-current"); document.body.classList.add("inpanel"); /* so the hit points stay at the top of a phone */ } }; }
