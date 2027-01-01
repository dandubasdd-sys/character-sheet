/* calls.js: only on the DM's page, and loaded after battle.js. What goes back and forth between the DM and the players in a fight, besides damage: asking someone for initiative, a check or a save, and what the players do on their turn, sent from their own device or said at the table.
   What a roll has to beat never leaves this page. Nothing a player sends changes a monster before the DM has said so. */
"use strict";
Object.assign(B, {
  // ---------- asking one person for initiative ----------
  // whoever joined late, closed the question, or has to roll again. The old question is taken back in the same step
  askOne(id) {
    return this.run((f) => { const x = f.list.find((y) => y.id === id && y.k === "p"); if (!x || f.st !== "on") return null; const g = x.ask ? Fight.shut(f, new Map([...Fight.asks(f)].filter(([k]) => k !== x.ask))) : f; return { ...g, n: f.n + 1 }; }, {}, (g) => g.list.filter((x) => x.id === id && G.seats[x.seat] && !G.seats[x.seat].gone));
  },
  // that player is on a new device, which never got the questions
  async again(seat) { if (!this.on || this.f.st !== "on") return; const x = this.f.list.find((x) => x.seat === seat && x.ask), l = (this.f.rolls || []).filter((r) => r.l.some((e) => e.seat === seat && e.ask)); if (x) await this.askOne(x.id); for (const r of l) await this.rollAgain(r, [seat]); },
  // in the party and here, but not in this fight, and nobody plays for them
  late() { const l = this.f.list; return !G.live ? [] : Object.values(G.seats).filter((s) => G.here.has(s.id) && !s.gone && !(G.wait[s.id] && G.wait[s.id].fresh) && !l.some((x) => x.seat === s.id || x.of === s.id)); },

  // ---------- asking for a check or a save ----------
  ask(k, dc, seats) { const id = this.id(); return this.rollOut(id, k, seats, (f) => Fight.want(f, { id, k, ...(dc ? { dc } : {}), l: seats.map((seat) => ({ seat })) })); },
  rollAgain(r, seats) { return this.rollOut(r.id, r.k, seats, (f) => Fight.anew(f, r.id, seats)); },
  rollOut(id, k, seats, next) { return this.run(next, {}, null, {}, Object.fromEntries(seats.map((s) => [s, { t: "roll", k }])), (g, told) => Fight.wanted(g, id, told)); },

  // ---------- where damage comes from ----------
  // For the field "From": everyone else who could have done it, as the player may know them, and what was typed before in this fight. Whoever's turn it is isn't in it, because that is what an empty field means
  sources() {
    const f = this.f; if (!this.on || f.st !== "on") return []; const cur = this.by(), l = f.list.filter((x) => !Fight.party(x)), up = l.filter((x) => !x.out), one = [...new Set(up.map((x) => this.from(x)))], near = (one.length > 8 ? [...new Set(up.map((x) => (x.hid ? "Something" : x.name.slice(0, 60))))].slice(0, 8) : one).filter((w) => w !== cur), names = new Set([...l.flatMap((x) => [this.from(x), x.name, Fight.label(f, x)]), ...this.EVER, "Something"]);
    const said = Object.values(G.posts).flatMap((r) => r.l).filter((x) => x.b.by && x.t >= f.t && !names.has(x.b.by) && !f.list.some((y) => y.k === "p" && this.name(y) === x.b.by)).sort((a, b) => b.t - a.t).map((x) => x.b.by); return [...near, ...[...new Set(said)].slice(0, 4), ...this.EVER];
  },
  EVER: ["A spell effect", "The environment"],

  // ---------- what a player did ----------
  // a: see deed in fight.js. What the DM has changed about it so far: n, u: the amounts, and those for someone who has lost nothing; to: target → "all", "half" or "none"; alt: target → the other amount; sv: target → what it rolled
  minds: {}, mind(a) { return this.minds[a.id] || (this.minds[a.id] = { n: (a.parts || [{ n: a.n }]).map((p) => String(p.n)), u: (a.full || []).map((p) => String(p.n)), to: {}, alt: {}, sv: {}, raw: false }); },
  // what one target gets of it
  share(a, x) {
    const o = this.mind(a), ac = Number(x.ac) || 0, how = o.to[x.id] || (a.h !== undefined && !a.crit && ac && a.h < ac ? "none" : "all"), whole = !!a.full && x.hp >= x.max !== !!o.alt[x.id], from = whole ? a.full : a.parts, typed = whole ? o.u : o.n, parts = from.map((p, i) => ({ n: /^\d{1,4}$/.test(typed[i]) ? Number(typed[i]) : 0, type: p.type })).filter((p) => p.n > 0), half = how === "half";
    return { how, whole, parts, half, ...Fight.sum(x, parts, { half, raw: o.raw }) };
  },
  targets(a) { return a.on.map((i) => this.f.list.find((y) => y.id === i)).filter(Boolean); },
  // their saves, all at once, with what their stat blocks say
  saves(a) { const o = this.mind(a), i = Object.keys(SAVES).indexOf(a.sv[0]); for (const x of this.targets(a)) { const m = x.b && this.f.blocks[x.b], b = m && m.sv && Number.isInteger(m.sv[i]) ? m.sv[i] : m && m.ab ? Math.floor((m.ab[i] - 10) / 2) : 0, n = this.die(20) + b; o.sv[x.id] = n; o.to[x.id] = n < a.sv[1] ? "all" : a.half ? "half" : "none"; } G.draw(); },
  gist(a) { return ((a.k === "hit" ? a.parts.map((p) => p.n + (p.type ? " " + p.type : "")).join(" and ") + " to " : a.n + (a.k === "heal" ? " healing for " : " temporary for ")) + a.m.join(", ")).slice(0, 60); },
  // the DM agrees: one step in the fight, so one press of Undo takes all of it back
  agree(a) {
    const l = this.targets(a), sends = {}, done = { [a.seat]: { t: "say", re: a.id, a: true } }; let act = null; this.told = Date.now();
    if (a.k === "hit") { const each = {}; for (const x of l) { const s = this.share(a, x); if (s.how !== "none" && s.parts.length) each[x.id] = { parts: s.parts, half: s.half }; } if (Object.keys(each).length) act = { t: "hurt", ids: Object.keys(each), parts: a.parts, each, raw: this.mind(a).raw }; }
    else { const n = Number(this.mind(a).n[0]) || 0, by = ((this.who(a.seat) || {}).name || "").slice(0, 60) || undefined; if (!n) return G.say("Type the amount first."); for (const x of l) if (x.k === "p" && G.seats[x.seat]) sends[x.seat] = { t: a.k, by, n }; if (Object.keys(sends).length && !G.live) return G.say("Start the session first. Until then nothing reaches a player's sheet."); const ids = l.filter((x) => x.k !== "p").map((x) => x.id); if (ids.length) act = { t: a.k, ids, n }; }
    return this.run((f) => { const g = act && Fight.act(f, act); return Fight.settled(g || f, a.id, !!g); }, sends, null, {}, done);
  },
  refuse(a) { this.told = Date.now(); return this.run((f) => Fight.settled(f, a.id), {}, null, {}, { [a.seat]: { t: "say", re: a.id, a: true, no: true, m: this.gist(a) } }); },

  // a condition for everyone ticked. A monster has it at once, and a player is asked as always
  stick(ids, c, by) { const sends = {}; for (const x of this.f.list) if (x.k === "p" && ids.includes(x.id) && G.seats[x.seat]) sends[x.seat] = { t: "cond", by, c }; if (Object.keys(sends).length && !G.live) return G.say("Start the session first. Until then nothing reaches a player's sheet."); return this.act(this.f.list.some((x) => x.k !== "p" && ids.includes(x.id)) ? { t: "cond", ids, c, on: true } : null, sends); }
});

// ---------- what it looks like ----------
const rollName = (k) => { const [a, b] = k.split(":"); return a === "sk" ? SKN[b] + " check" : SAVES[b] + (a === "sv" ? " save" : " check"); };
// the field "From", with everyone it could be one press away
const From = ({ v, set, t }) => { const l = B.sources(), cur = B.by(), chip = (w, say) => { const on = v === w || (!v && !w); return html`<button type="button" key=${w} class=${on ? "on" : ""} aria-pressed=${String(on)} onClick=${() => set(w)}>${say || w}</button>`; }; return html`<label><span>${t}</span><input name="by" maxlength="60" autocomplete="off" placeholder=${cur} value=${v} onInput=${(e) => set(e.target.value)} /></label>${l.length ? html`<div class="chips btv2" role="group" aria-label="Where it comes from">${cur ? chip("", cur) : ""}${l.map((w) => chip(w))}</div>` : ""}`; };

// what one player can be asked for, above their numbers
const Inq = ({ s }) => {
  if (!B.on || B.f.st !== "on" || !G.live || s.gone) return ""; const x = B.f.list.find((y) => y.k === "p" && y.seat === s.id); if (!x && B.f.list.some((y) => y.of === s.id)) return "";
  return html`<div class="btns btq3">${x ? html`<button type="button" class="sm" onClick=${() => B.askOne(x.id)}>${x.ask ? "Ask for their initiative again" : x.ini === undefined ? "Ask for their initiative" : "Have them roll initiative again"}</button>` : html`<button type="button" class="sm main" onClick=${() => B.put([B.player(s)])}>Add ${s.name} to the fight</button>`}<button type="button" class="sm" onClick=${() => { B.want = { k: "sk:Perc", dc: "", to: { [s.id]: true } }; G.draw(); }}>Ask ${s.name} for a check</button></div>`;
};
// in the turn order: whoever has no number yet, and whoever isn't in the fight at all
const Late = () => { const l = B.late(), no = B.f.list.filter((x) => x.k === "p" && x.ask && x.ini === undefined && G.live && G.seats[x.seat]); return l.length || no.length ? html`<div class="btns btq3">${l.map((s) => html`<button type="button" class="main" key=${s.id} onClick=${() => B.put([B.player(s)])}>Add ${s.name} to the fight</button>`)}${no.map((x) => html`<button type="button" class="sm" key=${x.id} onClick=${() => B.askOne(x.id)}>Ask ${B.name(x)} again</button>`)}</div>` : ""; };

const Want = () => {
  const w = B.want; if (!w || !G.live) return ""; const l = Object.values(G.seats).filter((s) => !s.gone && !(G.wait[s.id] && G.wait[s.id].fresh)).sort((a, b) => a.t - b.t), to = l.filter((s) => w.to[s.id]), set = (o) => { Object.assign(w, { bad: "" }, o); G.draw(); }, opt = ([k, t]) => html`<option key=${k} value=${k} selected=${k === w.k}>${t}</option>`;
  const go = (e) => { e.preventDefault(); if (!to.length) return set({ bad: "Tick who rolls." }); B.want = null; G.draw(); B.ask(w.k, Number(w.dc) || 0, to.map((s) => s.id)).then((ok) => { if (!ok && !B.want) { B.want = w; G.draw(); } }); };
  return html`<form class="fr btw3" aria-label="Ask for a check" onSubmit=${go}><h2>Ask for a check or a save</h2><div class="btk"><label class="w2"><span>What they roll</span><select name="roll" onChange=${(e) => set({ k: e.target.value })}><optgroup label="Skills">${Object.entries(SKN).map(([k, t]) => opt(["sk:" + k, t]))}</optgroup><optgroup label="Saves">${Object.entries(SAVES).map(([k, t]) => opt(["sv:" + k, t + " save"]))}</optgroup><optgroup label="Ability checks">${Object.entries(SAVES).map(([k, t]) => opt(["ab:" + k, t + " check"]))}</optgroup></select></label><label><span>DC. Only you see it</span><input name="dc" inputmode="numeric" maxlength="2" autocomplete="off" value=${w.dc} onInput=${(e) => set({ dc: digits(e.target.value, 2) })} /></label></div>
    <fieldset><legend>Who rolls?</legend>${l.length > 1 ? html`<${Tick} on=${to.length === l.length} f=${(v) => set({ to: v ? Object.fromEntries(l.map((s) => [s.id, true])) : {} })}><b>Everyone</b><//>` : ""}${l.map((s) => html`<${Tick} key=${s.id} on=${w.to[s.id]} f=${(v) => set({ to: { ...w.to, [s.id]: v } })}>${s.name}${G.here.has(s.id) ? "" : " (not here)"}<//>`)}</fieldset>${w.bad ? html`<p class="dme" role="alert">${w.bad}</p>` : ""}
    <div class="btns"><button class="main">Ask them</button><button type="button" onClick=${() => { B.want = null; G.draw(); }}>Cancel</button></div></form>`;
};
const Rolls = () => (B.f.rolls || []).slice().reverse().map((r) => html`<section class="fr btr2" key=${r.id} role="status" aria-label=${rollName(r.k)}><h2><span>${rollName(r.k)}${r.dc ? html` <small>DC ${r.dc}</small>` : ""}</span><button type="button" class="sm" onClick=${() => B.run((f) => Fight.unwant(f, r.id))}>${r.l.some((e) => e.ask) ? "Stop asking" : "Done"}</button></h2><ul class="btl">${r.l.map((e) => {
  const s = G.seats[e.seat], got = e.n !== undefined, no = e.fail || (got && r.dc && e.n < r.dc); return html`<li key=${e.seat} class="btq2"><div><b>${s ? s.name : "Someone who left"}</b><small>${e.fail ? "Fails without a roll" : got ? "" : !e.ask ? "Not sent: too much is waiting for them" : !G.live || !G.here.has(e.seat) ? "Not here. They are asked when they are back" : "Waiting for them"}</small></div>${got ? html`<span class="btn4"><b>${e.n}</b>${r.dc ? (no ? " fails" : " passes") : ""}</span>` : ""}${s && G.live ? html`<button type="button" class="sm" onClick=${() => B.rollAgain(r, [e.seat])}>${got || e.fail ? "Roll again" : "Ask again"}</button>` : ""}</li>`; })}</ul></section>`);

// something a player did, waiting for the DM: who it was for, whether it hits, and what it comes to
const HOWS = [["all", "All"], ["half", "Half"], ["none", "None"]];
const Deed = ({ a }) => {
  const o = B.mind(a), who = (B.who(a.seat) || {}).name || "Someone", l = B.targets(a), hit = a.k === "hit", set = (k, i, v) => { o[k][i] = v; G.draw(); }, box = (k, p, i, t) => html`<label key=${k + i}><span>${t}</span><input name=${k + i} inputmode="numeric" maxlength="4" autocomplete="off" value=${o[k][i]} onInput=${(e) => set(k, i, digits(e.target.value))} /></label>`, any = l.length > 0 && (!hit || l.some((x) => { const s = B.share(a, x); return s.how !== "none" && s.parts.length; }));
  return html`<section class="fr bty" role="status" aria-label=${"What " + who + " did"}><h2>${who}${a.w ? ": " + a.w : hit ? " deals damage" : a.k === "heal" ? " heals" : " gives temporary hit points"}</h2>
    ${a.h !== undefined || a.sv ? html`<p>${a.h !== undefined ? html`<b>${a.h}</b> to hit${a.crit ? ", a natural 20" : ""}. ` : ""}${a.sv ? SAVES[a.sv[0]] + " save, DC " + a.sv[1] + (a.half ? ", half damage if they make it." : ".") : ""}</p>` : ""}
    <div class="btk">${hit ? a.parts.map((p, i) => box("n", p, i, upTo(p.type) || "Damage")) : box("n", a, 0, a.k === "heal" ? "Healing" : "Temporary hit points")}${(a.full || []).map((p, i) => box("u", p, i, "If it has lost no hit points"))}${hit && a.sv ? html`<button type="button" onClick=${() => B.saves(a)}>Roll their saves</button>` : ""}</div>
    ${l.length ? html`<ul class="btl">${l.map((x) => { const s = hit ? B.share(a, x) : null, miss = hit && a.h !== undefined && !a.crit && Number(x.ac) > a.h; return html`<li key=${x.id} class="btq2"><div><b>${B.name(x)}</b><small>${[x.k === "p" ? "Asked on their own sheet" : x.hp + " of " + x.max + " HP", hit && a.h !== undefined ? "AC " + dash(x.ac) + (miss ? ": misses" : ": hits") : "", hit && o.sv[x.id] !== undefined ? "Saved with " + o.sv[x.id] + (o.sv[x.id] >= a.sv[1] ? ": makes it" : ": fails") : ""].filter(Boolean).join(" · ")}</small>
      ${hit && a.full ? html`<small>${s.whole ? "Uses the amount for someone unhurt." : "Uses the amount for someone already hurt."} <button type="button" class="lnk" onClick=${() => set("alt", x.id, !o.alt[x.id])}>Use the other one</button></small>` : ""}${hit && s.how !== "none" ? html`<small>Loses <b>${s.took}</b>${s.why.length ? " (" + s.why.join(", ") + ")" : ""}</small>` : ""}</div>${hit ? html`<span class="chips" role="group" aria-label=${"What " + B.name(x) + " takes"}>${HOWS.map(([k, t]) => html`<button type="button" key=${k} class=${s.how === k ? "on" : ""} aria-pressed=${String(s.how === k)} onClick=${() => set("to", x.id, k)}>${t}</button>`)}</span>` : ""}</li>`; })}</ul>` : html`<p>${a.m.join(", ")}: not in the fight any more.</p>`}
    ${hit && l.some((x) => Fight.sum(x, B.share(a, x).parts).why.length) ? html`<${Tick} on=${o.raw} f=${(v) => { o.raw = v; }}>Take all of it, whatever they resist<//>` : ""}
    <div class="btns"><button type="button" class=${hit ? "red" : "heal"} disabled=${!any} onClick=${() => B.agree(a)}>${hit ? "Deal it" : a.k === "heal" ? "Heal them" : "Give it"}</button><button type="button" onClick=${() => B.refuse(a)}>${hit && !a.sv ? "It misses" : "Don't use it"}</button></div></section>`;
};

// A player's turn, as they say it at the table: who it is for, how much, and done. What was ticked stays for the next attack
const Does = ({ x, now }) => {
  const d = B.does && B.does.of === x.id ? B.does : (B.does = { of: x.id, to: {}, n: "", type: "", n2: "", type2: "", w: "", two: false, half: false, raw: false, bad: "" }), set = (o) => { B.hold(); Object.assign(d, { bad: "" }, o); G.draw(); }, who = B.name(x), s = x.k === "p" && G.seats[x.seat], atk = (s && s.card && s.card.atk) || [], amt = (v) => (/^[1-9]\d{0,3}$/.test(v) ? Number(v) : 0);
  const rank = (y) => (y.out ? 3 : y.k === "m" ? 0 : y.k === "a" ? 1 : 2), l = B.f.list.filter((y) => !(y.k === "p" && !G.seats[y.seat])).sort((p, q) => rank(p) - rank(q)), ids = () => l.filter((y) => d.to[y.id]).map((y) => y.id), parts = () => { const n = amt(d.n), m = d.two ? amt(d.n2) : 0; return (n ? [{ n, type: d.type }] : []).concat(m ? [{ n: m, type: d.type2 }] : []); };
  const go = (t) => { const to = ids(), n = amt(d.n), i = document.querySelector(".bts [name=n]"); if (!to.length) return set({ bad: "Tick who it is for." }); if (!n) { set({ bad: "Type the amount." }); if (i) i.focus(); return; } const was = { ...d }, o = { by: who.slice(0, 60), n, parts: parts(), half: d.half, raw: d.raw }; Object.assign(d, { n: "", n2: "", half: false, raw: false, bad: "" }); if (i) i.focus(); G.draw(); B.deal(t, to, o).then((ok) => { if (!ok && !d.n) { Object.assign(d, was); G.draw(); } }); };
  const kind = (k, w) => html`<select name=${k} aria-label=${w} value=${d[k]} onChange=${(e) => set({ [k]: e.target.value, w: "" })}><option value="">Any</option>${Live.TYPES.map((t) => html`<option key=${t} value=${t} selected=${t === d[k]}>${upTo(t)}</option>`)}</select>`;
  const body = html`<form onSubmit=${(e) => { e.preventDefault(); go("hurt"); }}><fieldset><legend>Who is it for?</legend>${l.map((y) => html`<${Tick} key=${y.id} on=${d.to[y.id]} f=${(v) => set({ to: { ...d.to, [y.id]: v } })}>${B.name(y)}${y.k === "p" ? "" : html` <small>AC ${dash(y.ac)}${y.out ? ", down" : ""}</small>`}<//>`)}</fieldset>
    ${atk.length ? html`<div class="chips btv2" role="group" aria-label=${who + "'s attacks"}>${atk.map(([n, h, g, t], i) => html`<button type="button" key=${i} class=${d.w === n ? "on" : ""} aria-pressed=${String(d.w === n)} onClick=${() => set({ w: n, type: t })}>${n} <small>${[h, g].filter(Boolean).join(", ")}</small></button>`)}</div>` : ""}
    <div class="btk"><label><span data-key=${now ? "D" : undefined}>Amount</span><input name="n" inputmode="numeric" maxlength="4" autocomplete="off" value=${d.n} onInput=${(e) => set({ n: digits(e.target.value) })} /></label><label><span>Damage type</span>${kind("type", "Damage type")}</label>${d.two ? html`<label><span>And</span><input name="n2" aria-label="Second amount" inputmode="numeric" maxlength="4" autocomplete="off" value=${d.n2} onInput=${(e) => set({ n2: digits(e.target.value) })} /></label><label><span>Second type</span>${kind("type2", "Second damage type")}</label>` : html`<button type="button" class="lnk" onClick=${() => set({ two: true })}>Add a second damage type</button>`}<${Tick} on=${d.half} f=${(v) => set({ half: v })}>Half<//></div>
    <${Comes} ids=${ids()} parts=${parts()} o=${d} raw=${(v) => set({ raw: v })} />${d.bad ? html`<p class="dme" role="alert">${d.bad}</p>` : ""}
    <div class="btns"><button type="button" class="red" onClick=${() => go("hurt")}>Deal it</button><button type="button" class="heal" onClick=${() => go("heal")}>Heal them</button><button type="button" onClick=${() => go("temp")}>Give temporary HP</button></div>
    <details class="btx"><summary>Put a condition on them</summary><div class="chips">${Live.CONDS.map((c) => html`<button type="button" key=${c} onClick=${() => { const to = ids(); if (!to.length) return set({ bad: "Tick who it is for." }); B.hold(); B.stick(to, c, who.slice(0, 60)); }}>${c}</button>`)}</div></details></form>`;
  return now ? html`<section class="fr bts" aria-label=${"What " + who + " does"}><h2>What ${who} does</h2>${body}</section>` : html`<details class="fr bts btx"><summary>What ${who} does, out of turn</summary>${body}</details>`;
};
