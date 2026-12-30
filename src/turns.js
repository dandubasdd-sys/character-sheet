/* turns.js: only in the party version. What a player sees of a fight: whose turn it is, the turn order, End turn, and the question for initiative.
   All of it comes from the DM's page, already without anything secret (see seen in fight.js), and is checked again here. It is only shown: nothing in this file changes the sheet, and nothing of a fight is kept. */
"use strict";
const Turns = {
  f: null, ended: "", at: 0, total: false, bad: "", shut: "", d: null, // bad: what was wrong with the number that was typed. shut: the question that was closed to look at the sheet first. d: the open turn order
  // v: the players' copy of the fight, or false when there is none. Anything else changes nothing
  hear(v) { if (v === false) this.f = null; else { const f = Live.fight(v); if (!f) return; this.f = f; } if (!this.mine()) this.ended = ""; this.list(); },
  me() { const f = this.f, l = Party.link; return (f && l && f.l.find((x) => x.k === "p" && x.s === l.seat)) || null; }, mine() { const m = this.me(); return !!m && this.f.t === m.id; }, next() { const m = this.me(); return !!m && this.f.nx === m.id; },
  who(id) { const x = id !== "dm" && this.f.l.find((y) => y.id === id); return id === "dm" ? "the DM" : x ? esc(x.n) : ""; },

  // ---------- the bar ----------
  key() { return this.f.id + " " + this.f.r; }, ending() { return this.ended === this.key() && Date.now() - this.at < 8000; }, // after that the button is there again: the DM may have gone back to this very turn
  // bad: what is wrong with the connection, if anything is
  bar(bad) {
    const f = this.f, mine = this.mine(), next = !mine && this.next(), now = this.who(f.t), t = mine ? (this.ending() ? "Ending your turn…" : "Your turn") : next ? "You're next" : f.t === "dm" ? "The DM is up" : now ? now + "'s turn" : "A fight is on", s = "Round " + f.r + (bad ? ". " + bad : next && now ? ". Now: " + now : !next && this.who(f.nx) ? ". Next: " + this.who(f.nx) : "");
    return '<div class="lt' + (mine ? " mine" : next ? " next" : "") + '"><button type="button" class="ltb" data-pt="order"><b>' + t + "</b><small>" + s + "</small></button>" + (mine ? '<button type="button" data-pt="endturn"' + (this.ending() ? " disabled" : "") + ">End turn</button>" : '<button type="button" class="sm" data-pt="order">Turn order</button>') + "</div>";
  },
  // it says which fight and round it means, so one that arrives late ends nobody else's turn
  async end() { if (!this.mine() || this.ending() || !Party.tk) return; const f = this.f; this.ended = this.key(); this.at = Date.now(); setTimeout(() => Party.bar(), 8100); Party.bar(); if (!(await Party.tk.say({ t: "endturn", f: f.id, r: f.r }))) { this.ended = ""; Party.bar(); toast("That could not be sent. Tell your DM."); } },

  // ---------- the turn order ----------
  rows() {
    const f = this.f, m = this.me(); return !f ? "<p>The fight is over.</p>" : "<p>Round " + f.r + (f.t === "dm" ? ". The DM is up" : "") + '.</p><ol class="lto">' + f.l.map((x) => { const h = x.hp, l = [x === m ? "You" : x.k === "a" ? "Ally" : "", f.t === x.id ? "Now" : f.nx === x.id ? "Next" : "", x.w && x.w !== "Down" ? esc(x.w) : "", x.dn || x.w === "Down" ? "Down" : h && h.m > 0 && h.c <= h.m / 2 ? "Bloodied" : "", ...(x.c || []).map(esc)].filter(Boolean); return '<li class="' + (f.t === x.id ? "now" : "") + (x.dn ? " dn" : "") + '"><b>' + esc(x.n) + "</b>" + (h ? "<span>" + (h.m ? h.c + " / " + h.m : h.c || "–") + (h.t ? " +" + h.t : "") + "</span>" : "") + (l.length ? "<small>" + l.join(" · ") + "</small>" : "") + "</li>"; }).join("") + "</ol>";
  },
  open() { if (!this.f) return; const d = (this.d = Dlg.open('<h2>Turn order</h2><div class="body" id="lorder">' + this.rows() + '</div><footer><button type="button" class="main" data-x="shut">Close</button></footer>', "narrow", () => Dlg.shut(d))); d.addEventListener("click", (e) => { if (e.target.closest("[data-x=shut]")) Dlg.shut(d); }); },
  close() { if (this.d) Dlg.shut(this.d); this.d = null; }, // something from the DM has to be answered, and this lies on top of it
  list() { const e = $("#lorder"); if (e && !Party.waitFor("order", () => this.list())) { const h = this.rows(); if (this.was !== h) e.innerHTML = this.was = h; } },

  // ---------- initiative ----------
  // what is added to the die: the bonus on the sheet, and whatever else applies. Dice among that are the player's to roll, and then the total is easier
  adds() { const m = mods("init", ""), n = Number(d20(txt("Initiative bonus")).slice(4)) || 0, flat = m.add.filter(([, v]) => !/d/i.test(v)); return { n: flat.reduce((a, [, v]) => a + (Number(String(v).replace(/[−–]/g, "-")) || 0), n), dice: m.add.filter(([, v]) => /d/i.test(v)), net: m.net }; },
  ask() {
    const a = this.adds(), B = (...x) => Party.b(...x), t = this.total, some = a.dice.map(([s, v]) => dstr(String(v)) + " from " + esc(s)).join(", ");
    return Party.box('<h2>Roll initiative</h2><label class="fl"><span>' + (t ? "Your total" : "What your d20 shows") + '</span><input id="lamt" data-calm="1" inputmode="' + (t ? "text" : "numeric") + '" maxlength="3" autocomplete="off"></label><p class="hint">' + (t ? "With your bonus already in it." : (a.net > 0 ? "You have advantage: roll two, and type the higher. " : a.net < 0 ? "You have disadvantage: roll two, and type the lower. " : "") + (some ? "You also add " + some + ", so roll that too and type the total instead." : (txt("Initiative bonus") === "" ? "Your sheet has no initiative bonus, so " : "") + (a.n < 0 ? "−" + -a.n : "+" + a.n) + " is added.")) + "</p>" + (this.bad ? '<p class="warn" role="alert">' + this.bad + "</p>" : "") + '<div class="btns">' + B("typed", "Send", "main") + B("rollit", "Roll it here") + B("other", t ? "Type the die" : "Type the total") + "</div>", 1);
  },
  async answer(k, o) {
    if (k === "other") { this.total = !this.total; this.bad = ""; const i = $("#lamt"); if (i) i.value = ""; return Party.prompt(); } let n; const i = $("#lamt");
    if (k === "rollit") { const r = rollD20("init", "", txt("Initiative bonus"), "Initiative"); if (!r) return; n = r.v; }
    else if (k === "typed") { const v = i ? i.value.trim().replace(/[−–]/g, "-") : ""; if (!(this.total ? /^[+-]?\d{1,2}$/ : /^([1-9]|1\d|20)$/).test(v)) { this.bad = this.total ? "Type your total, a whole number." : "A d20 shows 1 to 20. If you added your bonus already, choose Type the total."; await Party.prompt(); const j = $("#lamt"); if (j) { j.focus(); j.select(); } return; } n = Number(v) + (this.total ? 0 : this.adds().n); } else return;
    n = Math.max(-20, Math.min(99, Math.round(n))); this.bad = ""; Party.going = o.id; Party.prompt(); let ok = false; try { ok = await Party.tk.reply(o.id, { t: "rolled", re: o.id, n }); } finally { Party.going = ""; Party.draw(); } if (ok) { this.total = false; toast("Initiative " + n + " sent to your DM."); }
  }
};
