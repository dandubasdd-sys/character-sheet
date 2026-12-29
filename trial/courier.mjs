// The reliable part, with no sockets in it. Each side keeps, for every other side: what it sent and isn't confirmed (out), its own count (n), and the last count it received (got).
export const fresh = () => ({ e: crypto.randomUUID().slice(0, 8), n: {}, out: {}, got: {}, inbox: [] });
export function put(d, to, b) { const n = d.n[to] = (d.n[to] || 0) + 1, m = { n, b }; (d.out[to] || (d.out[to] = [])).push(m); return n; }
export const pack = (d, to, m) => ({ k: "do", to, e: d.e, n: m.n, o: d.out[to][0].n, b: m.b });                                   // o: the oldest one not confirmed yet
export function take(d, m) { const g = d.got[m.from] && d.got[m.from].e === m.e ? d.got[m.from].n : 0; if (m.n <= g) return "again"; if (m.n !== g + 1 && m.n !== m.o) return "early"; d.got[m.from] = { e: m.e, n: m.n }; d.inbox.push({ from: m.from, id: m.e + "-" + m.n, b: m.b }); return "new"; }
export function ok(d, m) { if (m.e === d.e) d.out[m.from] = (d.out[m.from] || []).filter((x) => x.n > m.n); }                      // confirms this one and all before it
