/* turns.js: only in the party version. What a player sees of a fight: whose turn it is, the turn order, End turn, and what the DM asks to be rolled: initiative, a check or a save.
   All of it comes from the DM's page, already without anything secret (see seen in fight.js), and is checked again here. It is only shown: nothing in this file changes the sheet, and nothing of a fight is kept. */
"use strict";
const Turns = {
  f: null, ended: "", at: 0, total: false, bad: "", qid: "", shut: new Set(), d: null, knew: false, born: Date.now(), felt: new Set(), hinted: false, on: "", out: null, badc: "", // on: the monster a martial check is being typed for. out: the check that waits for the DM, {m: its name, v: the total, f: the fight, t}. badc: what was wrong with it. bad: what was wrong with the number that was typed. shut: the questions that were closed to look at the sheet first. qid: the one on the screen. d: the open turn order
  // v: the players' copy of the fight, or false when there is none. Anything else changes nothing. knew: this page has heard before how things stand, so what it hears now is news, and the phone may shake
  hear(v) {
    const f0 = this.f; if (v === false) this.f = null; else { const f = Live.fight(v); if (!f) return; this.f = f; } if (this.f && this.knew) { if (this.mine()) this.buzz([180, 90, 180], "mine " + this.key()); else if (this.next()) this.buzz(120, "next " + this.key()); } this.knew = true;
    if (this.f && !f0 && !this.hinted) { this.hinted = true; setTimeout(() => { if (this.f && !Awake.can) toast(this.LOCK); }, 1500); } if (!this.mine()) this.ended = ""; if (this.out && (!this.f || this.f.id !== this.out.f)) this.out = null; this.list(); Deeds.hear(f0);
  },
  LOCK: "This device can't keep its screen on by itself. Set a longer screen timeout or Auto-Lock for tonight.",
  // a prompt is felt if what it asks came after this page was opened, so not again after a reload
  shake(o) { const t = o.i ? o.i.t : o.l ? Math.max(...o.l.map((i) => i.t)) : Date.now() - this.born > 4000 ? Date.now() : 0; if (o.k !== "conc" && t > this.born) this.buzz(80, o.id); },
  // once for each thing. Phones only allow it once the page has been touched, and iPhones never do
  buzz(p, id) { if (this.felt.has(id)) return; this.felt.add(id); const a = navigator.userActivation; if (navigator.vibrate && !document.hidden && (!a || a.hasBeenActive)) try { navigator.vibrate(p); } catch (e) { /* not on this device */ } },
  me() { const f = this.f, l = Party.link; return (f && l && f.l.find((x) => x.k === "p" && x.s === l.seat)) || null; }, mine() { const m = this.me(); return !!m && this.f.t === m.id; }, next() { const m = this.me(); return !!m && this.f.nx === m.id; },
  who(id) { const x = id !== "dm" && this.f.l.find((y) => y.id === id); return id === "dm" ? "the DM" : x ? esc(x.n) : ""; },

  // ---------- the bar ----------
  // It stays on the screen, under whatever else stays at the top, so End turn is always in reach
  pin() { const e = [$("#vit"), $("#nav")].find((x) => x && x.offsetHeight && getComputedStyle(x).position === "sticky"); document.documentElement.style.setProperty("--pin", (e ? e.offsetHeight : 0) + "px"); },
  key() { return this.f.id + " " + this.f.r; }, ending() { return this.ended === this.key() && Date.now() - this.at < 8000; }, // after that the button is there again: the DM may have gone back to this very turn
  // bad: what is wrong with the connection, if anything is
  bar(bad) {
    const f = this.f, mine = this.mine(), next = !mine && this.next(), now = this.who(f.t), t = mine ? (this.ending() ? "Ending your turn…" : "Your turn") : next ? "You're next" : f.t === "dm" ? "The DM is up" : now ? now + "'s turn" : "A fight is on", s = "Round " + f.r + (bad ? ". " + bad : next && now ? ". Now: " + now : !next && this.who(f.nx) ? ". Next: " + this.who(f.nx) : "");
    const go = S.view === "fight" ? "" : '<button type="button" class="sm" data-pt="fight">Fight</button>'; // the turn order is behind the words, and behind a button once the Fight screen is open
    return '<div class="lt' + (mine ? " mine" : next ? " next" : "") + '"><button type="button" class="ltb" data-pt="order"><b>' + t + "</b><small>" + s + "</small></button>" + go + (mine ? '<button type="button" class="lte" data-pt="endturn"' + (this.ending() ? " disabled" : "") + ">End turn</button>" : go ? "" : '<button type="button" class="sm" data-pt="order">Turn order</button>') + "</div>";
  },
  // it says which fight and round it means, so one that arrives late ends nobody else's turn
  async end() { if (!this.mine() || this.ending() || !Party.tk) return; const f = this.f; this.ended = this.key(); this.at = Date.now(); setTimeout(() => Party.bar(), 8100); Party.bar(); if (!(await Party.tk.say({ t: "endturn", f: f.id, r: f.r }))) { this.ended = ""; Party.bar(); toast("That could not be sent. Tell your DM."); } },

  // ---------- the turn order ----------
  rows() {
    const f = this.f, m = this.me(), q = f && this.on && f.l.find((x) => x.id === this.on && x.k === "m" && !x.dn); if (q) return this.form(q); this.on = ""; const wait = this.waiting(), can = f && f.l.some((x) => x.k === "m" && !x.dn); return !f ? "<p>The fight is over.</p>" : "<p>Round " + f.r + (f.t === "dm" ? ". The DM is up" : "") + '.</p>' + (wait ? '<p class="ltw" role="status"><b>Your check on ' + esc(wait.m) + ": " + wait.v + ".</b> It waits for your DM.</p>" : can ? '<p class="hint"><b>Check</b> is a martial check: a d20 and your proficiency bonus. It is free, at any time.</p>' : "") + '<ol class="lto">' + f.l.map((x) => { const h = x.hp, l = [x === m ? "You" : x.k === "a" ? "Ally" : "", f.t === x.id ? "Now" : f.nx === x.id ? "Next" : "", x.w && x.w !== "Down" ? esc(x.w) : "", x.dn || x.w === "Down" ? "Down" : h && h.m > 0 && h.c <= h.m / 2 ? "Bloodied" : "", ...(x.c || []).map(esc)].filter(Boolean); return '<li class="' + (f.t === x.id ? "now" : "") + (x.dn ? " dn" : "") + '"><b>' + esc(x.n) + "</b>" + (h ? "<span>" + (h.m ? h.c + " / " + h.m : h.c || "–") + (h.t ? " +" + h.t : "") + "</span>" : x.k === "m" && !x.dn ? '<button type="button" class="sm" data-x="check" data-id="' + x.id + '" aria-label="Martial check on ' + esc(x.n) + '"' + (wait ? " disabled" : "") + ">Check</button>" : "") + (l.length ? "<small>" + l.join(" · ") + "</small>" : "") + "</li>"; }).join("") + "</ol>" + (Awake.can ? "" : '<p class="hint">' + this.LOCK + "</p>");
  },
  open() { if (!this.f) return; this.on = ""; this.was = ""; const d = (this.d = Dlg.open('<h2>Turn order</h2><div class="body" id="lorder" data-quiet="1">' + this.rows() + '</div><footer><button type="button" class="main" data-x="shut">Close</button></footer>', "narrow", () => Dlg.shut(d))); d.addEventListener("click", (e) => { const b = e.target.closest("[data-x]"), x = b && b.dataset.x; if (x === "shut") Dlg.shut(d); else if (x === "check") { this.on = b.dataset.id; this.badc = ""; this.list(); const i = $("#lchk"); if (i) i.focus(); } else if (x === "back") { this.on = ""; this.list(); } else if (x === "here") this.check(true); }); d.addEventListener("submit", (e) => { e.preventDefault(); this.check(false); }); },
  close() { if (this.d) Dlg.shut(this.d); this.d = null; Deeds.close(); }, // something from the DM has to be answered, and this lies on top of it
  list() { const e = $("#lorder"); if (e && !Party.waitFor("order", () => this.list())) { const h = this.rows(); if (this.was === h) return; const i = $("#lchk", e), v = i && i.value, had = i && document.activeElement === i; e.innerHTML = this.was = h; const j = i && $("#lchk", e); if (j) { j.value = v; if (had) j.focus(); } } }, // the die that is being typed stays, also when the monster gets a number

  // ---------- a martial check ----------
  // One at a time. If no answer has come after two minutes, they may ask again
  waiting() { return this.out && Date.now() - this.out.t < 12e4 && !(Party.tk && Party.tk.says.some((i) => !i.b.a)) ? this.out : null; }, pb: () => Math.max(-20, Math.min(40, num("Proficiency Bonus") || 0)),
  form(x) { const n = this.pb(); return '<form><h3>Martial check on ' + esc(x.n) + '</h3><label class="fl"><span>What your d20 shows</span><input id="lchk" inputmode="numeric" maxlength="2" autocomplete="off"></label><p class="hint">Your proficiency bonus, ' + (n < 0 ? "−" + -n : "+" + n) + ", is added. Only you hear the answer.</p>" + (this.badc ? '<p class="warn" role="alert">' + this.badc + "</p>" : "") + '<div class="btns"><button class="main">Send</button><button type="button" data-x="here">Roll it here</button><button type="button" data-x="back">Back</button></div></form>'; },
  async check(here) {
    const f = this.f, x = f && f.l.find((y) => y.id === this.on), i = $("#lchk"), pb = this.pb(); if (!x || !Party.tk || this.waiting()) return; let d = 0; if (here) { const r = Dice.roll(d20(pb), "Martial check"); d = r.v - pb; } else { const v = i ? i.value.trim() : ""; if (!/^([1-9]|1\d|20)$/.test(v)) { this.badc = "A d20 shows 1 to 20. Leave your bonus out: it is added for you."; this.list(); const j = $("#lchk"); if (j) { j.value = v; j.focus(); j.select(); } return; } d = Number(v); }
    this.out = { m: x.n, v: d + pb, f: f.id, t: Date.now() }; setTimeout(() => this.list(), 120100); this.on = ""; this.list(); if (await Party.tk.say({ t: "check", f: f.id, on: x.id, d, pb })) toast("Your martial check: " + (d + pb) + ". Your DM answers."); else { this.out = null; this.list(); toast("That could not be sent. Tell your DM."); }
  },
  // the answer, as a prompt
  said(b) { return Party.box("<h2>" + (b.no ? "No answer" : esc(b.w)) + "</h2><p>" + (b.m ? "Your martial check on " + esc(b.m) + ". " : "Your martial check. ") + (b.no ? "Ask your DM if you want to try again." : "Only you see this.") + '</p><div class="btns">' + Party.b("fine", "OK", "main") + "</div>"); },

  // ---------- initiative, checks and saves ----------
  // what the DM asks for, as the sheet has it: t: its name, s: the same in a sentence, kind, key and x as mods() wants them, v: the bonus
  q(b) {
    if (b.t === "init") return { t: "Roll initiative", n: "Initiative", s: "your initiative", kind: "init", key: "", v: txt("Initiative bonus"), none: "initiative bonus" }; const [a, k] = b.k.split(":"), s = a === "sk" && SK.find((x) => x[0] === k), n = s ? s[1] + " check" : AB.find((x) => x[0] === k)[1] + (a === "sv" ? " save" : " check");
    return { t: n, n, s: (/^[AEIOU]/.test(n) ? "an " : "a ") + n, none: "number for this", ...(s ? { kind: "chk", key: k, v: txt(skillField(k)), x: { ab: s[2] } } : a === "sv" ? { kind: "save", key: k, v: txt(k + " ST Mod") } : { kind: "chk", key: "", v: txt(k + " Mod"), x: { ab: k } }) };
  },
  // what is added to the die: the bonus on the sheet, and whatever else applies. Dice among that are the player's to roll, and then the total is easier
  adds(q) { const m = mods(q.kind, q.key, q.x), n = Number(d20(q.v).slice(4)) || 0, flat = m.add.filter(([, v]) => !/d/i.test(v)); return { n: flat.reduce((a, [, v]) => a + (Number(String(v).replace(/[−–]/g, "-")) || 0), n), dice: m.add.filter(([, v]) => /d/i.test(v)), net: m.net, fail: m.fail }; },
  ask(o) {
    if (this.qid !== o.id) { this.qid = o.id; this.total = false; this.bad = ""; } const q = this.q(o.i.b), a = this.adds(q), B = (...x) => Party.b(...x), t = this.total, some = a.dice.map(([s, v]) => dstr(String(v)) + " from " + esc(s)).join(", ");
    if (a.fail && !t) return Party.box("<h2>" + q.t + '</h2><p>Your sheet says this fails by itself: <b>' + esc(a.fail) + '</b>.</p><div class="btns">' + B("fails", "It fails", "main") + B("other", "Type a total instead") + "</div>", 1);
    return Party.box("<h2>" + q.t + '</h2><label class="fl"><span>' + (t ? "Your total" : "What your d20 shows") + '</span><input id="lamt" data-calm="1" inputmode="' + (t ? "text" : "numeric") + '" maxlength="3" autocomplete="off"></label><p class="hint">' + (t ? "With your bonus already in it." : (a.net > 0 ? "You have advantage: roll two, and type the higher. " : a.net < 0 ? "You have disadvantage: roll two, and type the lower. " : "") + (some ? "You also add " + some + ", so roll that too and type the total instead." : (q.v === "" ? "Your sheet has no " + q.none + ", so " : "") + (a.n < 0 ? "−" + -a.n : "+" + a.n) + " is added.")) + "</p>" + (this.bad ? '<p class="warn" role="alert">' + this.bad + "</p>" : "") + '<div class="btns">' + B("typed", "Send", "main") + B("rollit", "Roll it here") + B("other", t ? "Type the die" : "Type the total") + "</div>", 1);
  },
  async answer(k, o) {
    if (k === "other") { this.total = !this.total; this.bad = ""; const i = $("#lamt"); if (i) i.value = ""; return Party.prompt(); } let n; const i = $("#lamt"), q = this.q(o.i.b), init = o.i.b.t === "init"; let fail = k === "fails";
    if (k === "rollit") { const r = rollD20(q.kind, q.key, q.v, q.n, q.x); if (r) n = r.v; else if (init) return; else fail = true; }
    else if (k === "typed") { const v = i ? i.value.trim().replace(/[−–]/g, "-") : ""; if (!(this.total ? /^[+-]?\d{1,2}$/ : /^([1-9]|1\d|20)$/).test(v)) { this.bad = this.total ? "Type your total, a whole number." : "A d20 shows 1 to 20. If you added your bonus already, choose Type the total."; await Party.prompt(); const j = $("#lamt"); if (j) { j.focus(); j.select(); } return; } n = Number(v) + (this.total ? 0 : this.adds(q).n); } else if (!fail) return;
    if (!fail) n = Math.max(-20, Math.min(99, Math.round(n))); this.bad = ""; Party.going = o.id; Party.prompt(); let ok = false; try { ok = await Party.tk.reply(o.id, init ? { t: "rolled", re: o.id, n } : { t: "made", re: o.id, ...(fail ? { fail: true } : { n }) }); } finally { Party.going = ""; Party.draw(); } if (ok) { this.total = false; toast(q.n + (fail ? ": a failure, sent to your DM." : " " + n + " sent to your DM.")); }
  }
};
document.addEventListener("DOMContentLoaded", () => { const o = new ResizeObserver(() => Turns.pin()); for (const q of ["#vit", "#nav"]) if ($(q)) o.observe($(q)); });
