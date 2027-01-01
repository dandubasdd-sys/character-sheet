/* post.js: only in the party version, and used by both sides of a live game. What a change means on each side: a hit the DM sent, waiting for its player, taken by the sheet, and answered. No screen and no network. The counting and confirming is done by courier.js.
   The rule that keeps a sheet right: the hit points and the note that change 41 is done are saved in the same write, and only after that does the answer go out. If the app is closed before that write, the change is still waiting; if it is closed after it, the note is there and only the answer is left to send. */
"use strict";
const Post = {
  KEEP: 40, LIST: 30, ORDERS: ["push", "undo"], ASIDE: ["init", "roll", "say"], FIGHT: ["rolled", "endturn", "check", "made", "deed"], // ASIDE: what the DM sends that never touches the sheet
  // KEEP: notes in a sheet of what it has taken. LIST: changes the DM's side remembers for one player. Fewer, so that whatever is still listed can be taken back
  // ---------- the DM's side ----------
  // One record for each player, r: {c: the courier's record, l: [{id, b: what was sent, t: when, a: the answer, z: what became of it if it was undone, p, u: the DM has asked to push it through or take it back, ask: the player asks for that, lost: see moved}]}. These change the record they are given; whoever calls them saves it before anything is sent
  fresh: () => ({ c: Courier.fresh(), l: [] }), sound: (r) => !!r && Courier.sound(r.c) && Array.isArray(r.l) && r.l.every((x) => x && typeof x.id === "string" && !!x.b),
  // sends a change to a player. Gives back its name, or "" if it can't be sent
  give(r, to, b) { b = Live.order(b); const open = (x) => !x.a && !x.z && !x.lost, n = b && r.l.filter(open).length < this.LIST && Courier.put(r.c, to, b); if (!n) return ""; const id = r.c.e + "-" + n; r.l.push({ id, b, t: Date.now() }); while (r.l.length > this.LIST) r.l.splice(r.l.findIndex((x) => !open(x)), 1); return id; }, // one that is still open is never dropped
  // a question for a player, or taking one back. It isn't a change to their sheet, so it is in no list
  tell(r, to, b) { b = Live.order(b); const n = b && Courier.put(r.c, to, b); return n ? r.c.e + "-" + n : ""; },
  // puts a waiting change through, or takes one back. "" if there is nothing to do
  order(r, to, id, t) { const x = r.l.find((y) => y.id === id); if (!x || x.z || x.u || x.lost || (t === "push" && (x.a || x.p)) || !Courier.put(r.c, to, Live.order({ t, re: id }))) return ""; x[t === "push" ? "p" : "u"] = 1; delete x.ask; return id; },
  // This player has joined again, from a new device or after leaving. What the old device had received but not answered is not on the new one, so the DM is told and can send it again
  moved(r, to) { const out = Courier.waiting(r.c, to).map((m) => r.c.e + "-" + m.n); for (const x of r.l) { delete x.p; delete x.u; if (!x.a && !x.z && !out.includes(x.id)) x.lost = 1; } },
  // something arrived from a player: "new", "again", "early" or "bad", as Courier.take says. turn(b, id): what belongs to the fight and not to a change, and its name
  heard(r, m, turn) { const k = Courier.take(r.c, m); if (k !== "new") return k; const b = Live.answer(r.c.inbox.pop().b); if (b && this.FIGHT.includes(b.t)) { if (turn) turn(b, m.e + "-" + m.n); return k; } const x = b && r.l.find((y) => y.id === b.re); if (x) { delete b.re; delete x.lost; if (b.t === "please") x.ask = 1; else if (this.UNDONE.includes(b.how)) { x.z = b; delete x.ask; delete x.u; } else { x.a = b; delete x.z; } } return k; },
  UNDONE: ["back", "own", "drop", "gone"],
  // where a change is: "way" (their device doesn't have it yet), "wait" (it does, and they haven't answered), "done", "undone" or "lost". did: what the player's numbers say is already in the sheet
  where(r, to, x, did) { return x.z ? "undone" : x.a ? "done" : (did || []).includes(x.id) ? "in" : x.lost ? "lost" : Courier.waiting(r.c, to).some((m) => r.c.e + "-" + m.n === x.id) ? "way" : "wait"; }
};

// ---------- the player's side ----------
// One character's place in a game. Everything it does goes through one queue, so an answer and whatever else arrives at the same moment come one after the other.
//   h.link()                 what this device keeps for the game: {q: the courier's record, told: {change: 1}, by: {change: who it was from, for one the player hasn't seen yet}}
//   h.edit(f)                changes that and saves it, or gives back null if another window has taken over
//   h.done()                 the notes in the sheet of what it has taken, newest last; null if this character isn't open
//   h.apply(b, how, note)    changes the sheet, and calls note(what it did) in the same moment
//   h.back(n, note)          the same for undoing: gives back what note n says it took
//   h.first()                true once the sheet is kept as it was before this session. Nothing is applied before that
//   h.save()                 saves the sheet; true if that worked
//   h.send(m), h.shown()     to the DM; and: something is different, draw it again
class Taker {
  constructor(h) { this.h = h; this.line = Promise.resolve(); this.last = 0; this.n = 0; }
  queue(f) { const p = this.line.then(f); this.line = p.catch((e) => { this.h.oops(e); }); return p.catch(() => false); }
  get inbox() { const l = this.h.link(); return l && l.q ? l.q.inbox : []; } // what has arrived and isn't dealt with, oldest first
  get waits() { const D = this.h.done(); return D ? this.inbox.filter((i) => !Post.ORDERS.includes(i.b.t) && !Post.ASIDE.includes(i.b.t) && !D.some((n) => n.id === i.id)) : []; } // waiting for the player. One that is in the sheet already only waits for its save
  get asks() { return this.inbox.filter((i) => i.b.t === "init" || i.b.t === "roll"); } // the DM asks for initiative, or for a check or a save. That never touches the sheet
  get says() { return this.inbox.filter((i) => i.b.t === "say"); } // the answer to a martial check, or that something the player did couldn't be used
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
  get stuck() { return this.owes().length > 0 || (!!this.h.done() && this.inbox.some((i) => Post.ORDERS.includes(i.b.t))); } // something here could not be finished the first time
  async settle() { const l = this.owes(); if (l.length) { if (!(await this.h.save())) return false; for (const n of l) if (!(await this.tell(n))) return false; } for (let i; (i = this.inbox.find((x) => Post.ORDERS.includes(x.b.t))); ) if (!(await this.obey(i))) return false; return true; }
  // the DM puts a change through, or takes it back. Whether the player answered first is settled by the order in the queue: a push for something already answered does nothing
  async obey(i) {
    if (this.asks.some((x) => x.id === i.b.re)) return this.clear([i.id, i.b.re]); const D = this.h.done(), w = this.waits.find((x) => x.id === i.b.re), n = D && D.find((x) => x.id === i.b.re); if (!D) return false;
    if (i.b.t === "push") return (!w || (await this.apply(w, { k: "push" }))) && this.clear([i.id]); if (w) return this.clear([i.id, w.id], { t: "took", re: w.id, how: "drop" }); if (n && n.st && !(await this.undo(n, "back"))) return false; return this.clear([i.id], n ? null : { t: "took", re: i.b.re, how: "gone" });
  }
  // off the waiting list, with an answer if there is one to give. Gives back the name of that answer, which is how the DM's side speaks of it
  async clear(ids, b) { let full = false, id = ""; const l = await this.h.edit((l) => { const n = b ? Courier.put(l.q, "dm", b) : 0; if (b && !n) { full = true; return false; } if (n) id = l.q.e + "-" + n; if (b && b.how === "gone") delete l.told[b.re]; /* it may come back with a newer copy from History, and then the DM hears of it again */ l.q.inbox = l.q.inbox.filter((x) => !ids.includes(x.id)); }); if (!l || full) return false; this.post(); return id || true; }
  async undo(n, how) { if (!(await this.h.first())) return false; await this.h.back(n, (a) => { n.st = 0; n.a = { how, ...a }; }); return !n.st && (await this.h.save()) && this.tell(n); }
  // the player takes back their own answer, or asks the DM to undo something
  own(id) { return this.queue(async () => { if (!(await this.h.edit(() => false)) || !(await this.settle())) return false; const n = this.h.done().find((x) => x.id === id), y = !!n && !!n.st && (await this.undo(n, "own")); this.h.shown(); return y; }); }
  please(id) { return this.say({ t: "please", re: id }); }
  say(b) { return this.queue(() => this.clear([], b)); } // something for the DM that answers nothing
  reply(id, b) { return this.queue(async () => { const y = this.asks.concat(this.says).some((x) => x.id === id) && (await this.clear([id], b)); this.h.shown(); return y; }); } // the answer to a question, once, or an answer that has been read
  back() { return this.queue(async () => { await this.settle(); this.flush(); this.h.shown(); }); } // when the character is opened, and after every new connection
  // the player's answer to a change. True once it is in the sheet and saved
  take(id, how) { return this.queue(async () => { if (!(await this.h.edit(() => false))) return false; const i = this.waits.find((x) => x.id === id), y = !!i && (await this.apply(i, how)); this.h.shown(); return y; }); }
  async apply(i, how) {
    let n = (this.h.done() || []).find((x) => x.id === i.id); if (!n && !(await this.h.first())) return false; if (!n) await this.h.apply(i.b, how, (r) => { const D = this.h.done(); n = { id: i.id, st: 1, ...r }; D.push(n); if (D.length > Post.KEEP) D.splice(0, D.length - Post.KEEP); return n; });
    return !!n && (await this.h.save()) && this.tell(n);
  }
  // puts the answer on its way and takes the change off the waiting list, in one write
  async tell(n) {
    let full = false; const l = await this.h.edit((l) => { if (l.told[n.id] !== n.st && !Courier.put(l.q, "dm", { t: "took", re: n.id, ...n.a })) { full = true; return false; } l.told[n.id] = n.st; if (n.see) { const i = l.q.inbox.find((x) => x.id === n.id); if (i && i.b.by) (l.by = l.by || {})[n.id] = i.b.by; } l.q.inbox = l.q.inbox.filter((i) => i.id !== n.id); const D = this.h.done() || []; for (const k in l.told) if (!D.some((x) => x.id === k)) delete l.told[k]; for (const k in l.by) if (!D.some((x) => x.id === k && x.see)) delete l.by[k]; }); // who a change was from is kept here, and never in the sheet
    if (!l || full) return false; this.post(); return true;
  }
}
