/* post.js: only in the party version, and used by both sides of a live game. What a change means on each side: a hit the DM sent, waiting for its player, taken by the sheet, and answered. No screen and no network. The counting and confirming is done by courier.js.
   The rule that keeps a sheet right: the hit points and the note that change 41 is done are saved in the same write, and only after that does the answer go out. If the app is closed before that write, the change is still waiting; if it is closed after it, the note is there and only the answer is left to send. */
"use strict";
const Post = {
  KEEP: 40, LIST: 60, // KEEP: notes in a sheet of what it has taken. LIST: changes the DM's side remembers for one player
  // ---------- the DM's side ----------
  // One record for each player, r: {c: the courier's record, l: [{id, b: what was sent, t: when, a: the answer}]}. These change the record they are given; whoever calls them saves it before anything is sent
  fresh: () => ({ c: Courier.fresh(), l: [] }), sound: (r) => !!r && Courier.sound(r.c) && Array.isArray(r.l) && r.l.every((x) => x && typeof x.id === "string" && !!x.b),
  // sends a change to a player. Gives back its name, or "" if it can't be sent
  give(r, to, b) { b = Live.order(b); const n = b && Courier.put(r.c, to, b); if (!n) return ""; const id = r.c.e + "-" + n; r.l.push({ id, b, t: Date.now() }); while (r.l.length > this.LIST) { const i = r.l.findIndex((x) => x.a); r.l.splice(i < 0 ? 0 : i, 1); } return id; },
  // something arrived from a player: "new", "again", "early" or "bad", as Courier.take says
  heard(r, m) { const k = Courier.take(r.c, m); if (k !== "new") return k; const b = Live.answer(r.c.inbox.pop().b), x = b && r.l.find((y) => y.id === b.re); if (x) { delete b.re; x.a = b; } return k; },
  // where a change is: "way" (their device doesn't have it yet), "wait" (it does, and they haven't answered) or "done". did: what the player's numbers say is already in the sheet
  where(r, to, x, did) { return x.a ? "done" : (did || []).includes(x.id) ? "in" : Courier.waiting(r.c, to).some((m) => r.c.e + "-" + m.n === x.id) ? "way" : "wait"; }
};

// ---------- the player's side ----------
// One character's place in a game. Everything it does goes through one queue, so an answer and whatever else arrives at the same moment come one after the other.
//   h.link()                 what this device keeps for the game: {q: the courier's record, told: {change: 1}}
//   h.edit(f)                changes that and saves it, or gives back null if another window has taken over
//   h.done()                 the notes in the sheet of what it has taken, newest last; null if this character isn't open
//   h.apply(b, how, note)    changes the sheet, and calls note(what it did) in the same moment
//   h.save()                 saves the sheet; true if that worked
//   h.send(m), h.shown()     to the DM; and: something is different, draw it again
class Taker {
  constructor(h) { this.h = h; this.line = Promise.resolve(); this.last = 0; this.n = 0; }
  queue(f) { const p = this.line.then(f); this.line = p.catch((e) => { this.h.oops(e); }); return p.catch(() => false); }
  get inbox() { const l = this.h.link(); return l && l.q ? l.q.inbox : []; } // waiting for an answer, oldest first
  // a message from the DM: "do" is a change, "ok" confirms what was sent from here
  arrive(m) {
    return this.queue(async () => {
      if (m.k === "ok") { await this.h.edit((l) => Courier.ok(l.q, m)); this.last = Date.now(); return; } let r = "";
      const l = await this.h.edit((l) => { r = Courier.take(l.q, m); if (r !== "new") return false; const i = l.q.inbox.at(-1), b = Live.order(i.b); if (b) { i.b = b; i.t = Date.now(); } else { l.q.inbox.pop(); Courier.put(l.q, "dm", { t: "took", re: i.id, how: "cant" }); } }); // from a newer version of the app, perhaps. Nobody is left waiting for it
      if (!l || (r !== "new" && r !== "again")) return; this.h.send(Courier.answer(l.q, "dm")); if (r === "new") { await this.settle(); this.post(); this.h.shown(); }
    });
  }
  // sends everything the DM's side has not confirmed. After every new connection, and then only if nothing has been confirmed for a while: more eager than that swamped the relay
  flush() { this.n = 0; this.post(); }
  // sends what has not been sent before. n: the last one that was
  post() { const l = this.h.link(); if (!l || !l.q) return; this.last = Date.now(); for (const m of Courier.waiting(l.q, "dm").filter((x) => x.n > this.n).slice(0, 40)) { this.h.send(Courier.pack(l.q, "dm", m)); this.n = m.n; } }
  nudge(ms = 4000) { const l = this.h.link(); if (l && l.q && Courier.waiting(l.q, "dm").length && Date.now() - this.last > ms) this.flush(); }
  // notes the sheet holds that the DM has not been told about: the app was closed in between, or a save had failed
  owes() { const l = this.h.link(), D = this.h.done(); return !l || !l.q || !D ? [] : D.filter((n) => l.told[n.id] !== n.st || l.q.inbox.some((i) => i.id === n.id)); }
  async settle() { const l = this.owes(); if (!l.length) return true; if (!(await this.h.save())) return false; for (const n of l) if (!(await this.tell(n))) return false; return true; }
  back() { return this.queue(async () => { await this.settle(); this.flush(); this.h.shown(); }); } // when the character is opened, and after every new connection
  // the player's answer to a change. True once it is in the sheet and saved
  take(id, how) { return this.queue(async () => { if (!(await this.h.edit(() => false))) return false; const i = this.inbox.find((x) => x.id === id), y = !!i && (await this.apply(i, how)); this.h.shown(); return y; }); }
  async apply(i, how) {
    let n = (this.h.done() || []).find((x) => x.id === i.id); if (!n) await this.h.apply(i.b, how, (r) => { const D = this.h.done(); n = { id: i.id, st: 1, ...r }; D.push(n); if (D.length > Post.KEEP) D.splice(0, D.length - Post.KEEP); });
    return !!n && (await this.h.save()) && this.tell(n);
  }
  // puts the answer on its way and takes the change off the waiting list, in one write
  async tell(n) {
    let full = false; const l = await this.h.edit((l) => { if (l.told[n.id] !== n.st && !Courier.put(l.q, "dm", { t: "took", re: n.id, ...n.a })) { full = true; return false; } l.told[n.id] = n.st; l.q.inbox = l.q.inbox.filter((i) => i.id !== n.id); const D = this.h.done() || []; for (const k in l.told) if (!D.some((x) => x.id === k)) delete l.told[k]; });
    if (!l || full) return false; this.post(); return true;
  }
}
