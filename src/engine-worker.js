// Runs the sheet's scripts in QuickJS (a JavaScript engine compiled to WebAssembly), away from the page.
// The sheet's dialogs are blocking calls; the asyncify build lets the sandbox pause while the person answers.
import { newQuickJSAsyncWASMModuleFromVariant } from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-singlefile-browser-release-asyncify";
let ctx, answer, chain = Promise.resolve();
const say = (m) => self.postMessage(m);
async function ev(code, name) {
  const r = await ctx.evalCodeAsync(code, name || "call");
  if (r.error) { const e = ctx.dump(r.error); r.error.dispose(); throw new Error(e && e.message ? (e.name || "Error") + ": " + e.message : String(e)); }
  const v = ctx.dump(r.value); r.value.dispose(); return v;
}
function put(k, s) { const h = ctx.newString(s); ctx.setProp(ctx.global, k, h); h.dispose(); }
async function boot(m) {
  say({ t: "progress", p: 0.02, s: "Starting the rules engine" });
  const mod = await newQuickJSAsyncWASMModuleFromVariant(variant);
  const rt = mod.newRuntime(); rt.setMaxStackSize(4 << 20); ctx = rt.newContext();
  const h = ctx.newAsyncifiedFunction("__host", async (j) => { const o = JSON.parse(ctx.getString(j)); const r = await new Promise((ok) => { answer = ok; say({ t: "ask", o }); }); return ctx.newString(r === null || r === undefined ? "" : JSON.stringify(r)); });
  ctx.setProp(ctx.global, "__host", h); h.dispose();
  await ev(m.acro, "acro.js");
  put("__j", m.dump); put("__d", m.delta || "");
  await ev("__acro.init(JSON.parse(__j), __d ? JSON.parse(__d) : null); __j = __d = null; 1", "init");
  const total = m.scripts.reduce((a, s) => a + s.src.length, 0) * 1.9; let done = total * 0.12; const bad = [];
  for (let i = 0; i < m.scripts.length; i++) {
    const s = m.scripts[i]; say({ t: "progress", p: done / total, s: i === m.scripts.length - 1 ? "Loading your source books and add-ons" : "Loading the sheet's rules" });
    await new Promise((ok) => setTimeout(ok)); put("__c", s.src); put("__n", s.name); const e = await ev("__acro.script(__n, __c)", s.name); if (e) bad.push(s.name + ": " + e);
    if (s.name === "Functions0") await ev("__acro.tune()"); done += s.src.length;
  }
  say({ t: "progress", p: 0.95, s: "Checking the numbers" });
  await ev("__acro.ready()", "ready");
  return { all: await ev("__acro.all()", "all"), bad };
}
say({ t: "hello" });
self.onmessage = (e) => {
  const m = e.data;
  if (m.t === "ans") { const a = answer; answer = null; if (a) a(m.r); return; }
  chain = chain.then(async () => {
    try {
      let r; if (m.t === "boot") r = await boot(m); else { put("__a", JSON.stringify(m.a)); r = await ev("__acro." + m.m + ".apply(null, JSON.parse(__a))", m.m); }
      say({ t: "res", id: m.id, r });
    } catch (x) { say({ t: "res", id: m.id, err: String(x && x.message || x) }); }
  });
};
