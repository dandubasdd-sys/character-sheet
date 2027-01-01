/* courier.js: the reliable part of a live game. It counts changes, confirms them and keeps them in order. It never touches the network or the screen.
   Each side keeps, for every other side: its own count (n), what it sent that is not confirmed yet (out), and the last count it received (got). e names this record: a record made afresh, or an older copy of it, starts a new count under a new name.
   Everything that arrives is checked for kind, shape and size first, because the other device could send anything. */
"use strict";
const Courier = {
  BIG: 16384, MOST: 400, WHO: /^(?!__proto__$)[A-Za-z0-9_-]{1,40}$/, NAME: /^[0-9a-f]{8}$/, // BIG: letters in one change. MOST: changes waiting for one side
  fresh() { return { e: crypto.randomUUID().slice(0, 8), n: {}, out: {}, got: {}, inbox: [] }; },
  own: (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined), // a side called "constructor" is not one we know
  is: (v, shape) => typeof v === "string" && shape.test(v),
  count: (v) => Number.isSafeInteger(v) && v > 0,
  thing: (v) => !!v && typeof v === "object" && !Array.isArray(v),
  // is this record in one piece? One that is not is replaced by a fresh one, and never repaired by guessing
  sound(d) {
    const T = this.thing, C = this.count; if (!T(d) || !this.is(d.e, this.NAME) || !T(d.n) || !T(d.out) || !T(d.got) || !Array.isArray(d.inbox)) return false;
    return Object.values(d.n).every(C) && Object.values(d.got).every((g) => T(g) && this.is(g.e, this.NAME) && C(g.n)) && d.inbox.every((i) => T(i) && typeof i.from === "string" && typeof i.id === "string" && T(i.b)) &&
      Object.keys(d.out).every((to) => Array.isArray(d.out[to]) && d.out[to].every((m, i, l) => T(m) && C(m.n) && m.n <= (this.own(d.n, to) || 0) && T(m.b) && (!i || m.n === l[i - 1].n + 1)));
  },
  // a change to send. Returns its count, or 0 if it can't be taken
  put(d, to, b) { if (!this.is(to, this.WHO) || !this.thing(b) || JSON.stringify(b).length > this.BIG) return 0; const l = this.own(d.out, to) || (d.out[to] = []); if (l.length >= this.MOST) return 0; const n = d.n[to] = (this.own(d.n, to) || 0) + 1; l.push({ n, b }); return n; },
  waiting(d, to) { return this.own(d.out, to) || []; },
  pack(d, to, m) { return { k: "do", to, e: d.e, n: m.n, o: d.out[to][0].n, b: m.b }; }, // o: the oldest one not confirmed yet
  // a change that arrived: "new" (now in the inbox), "again" (had it already), "early" (one before it is missing) or "bad"
  take(d, m) {
    if (!this.thing(m) || !this.is(m.from, this.WHO) || !this.is(m.e, this.NAME) || !this.count(m.n) || !this.count(m.o) || m.o > m.n || !this.thing(m.b) || JSON.stringify(m.b).length > this.BIG) return "bad";
    const g = this.own(d.got, m.from), had = g && g.e === m.e ? g.n : 0; if (m.n <= had) return "again"; if (m.n !== had + 1 && m.n !== m.o) return "early"; if (d.inbox.length >= this.MOST) return "early"; // full: it is sent again later
    d.got[m.from] = { e: m.e, n: m.n }; d.inbox.push({ from: m.from, id: m.e + "-" + m.n, b: m.b }); return "new";
  },
  // the answer to a change that is new or came again
  answer(d, from) { const g = this.own(d.got, from); return g ? { k: "ok", to: from, e: g.e, n: g.n } : null; },
  // an answer that arrived: confirms that change and all before it. True if anything was still waiting for it
  ok(d, m) { if (!this.thing(m) || !this.is(m.from, this.WHO) || m.e !== d.e || !this.count(m.n) || m.n > (this.own(d.n, m.from) || 0)) return false; const l = this.waiting(d, m.from), left = l.filter((x) => x.n > m.n); if (left.length === l.length) return false; d.out[m.from] = left; return true; }
};
