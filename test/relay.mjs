// Runs the relay on this computer the way Cloudflare runs it, for the relay checks. Each check gets its own, with an empty storage folder and a made-up host password.
// With RELAY_URL (https://union-test...) and RELAY_PASSWORD set, relay-live and relay-faults use that real one instead. Only ever the test relay
import { spawn, spawnSync } from "node:child_process"; import { randomBytes } from "node:crypto"; import fs from "node:fs"; import https from "node:https"; import net from "node:net"; import os from "node:os"; import path from "node:path"; import { DatabaseSync } from "node:sqlite"; import { fileURLToPath } from "node:url";
const RELAY = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "relay"), WRANGLER = path.join(RELAY, "node_modules", "wrangler", "bin", "wrangler.js"), WIN = process.platform === "win32";
export const wait = (ms) => new Promise((r) => setTimeout(r, ms)), LIVE = process.env.RELAY_URL, ORIGIN = LIVE || "http://localhost:8123", DIAL = { origin: ORIGIN, ...(/^https/.test(LIVE) && { agent: new https.Agent({ proxyEnv: process.env }) }) };
export const until = async (f, ms = 4000) => { for (const end = Date.now() + ms; ; ) { const v = f(); if (v || Date.now() > end) return v; await wait(10); } };
const free = () => new Promise((r) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });

// password: null leaves it unset. allow: null keeps the address list in the settings file
export async function relay({ config = "wrangler.jsonc", password = randomBytes(24).toString("base64url"), allow = ORIGIN } = {}) {
  if (LIVE) return { url: LIVE.replace(/^http/, "ws"), web: LIVE, password: process.env.RELAY_PASSWORD, live: true, restart: async () => {} };
  if (!fs.existsSync(WRANGLER)) { console.log("CRASH: the relay's tools are missing. Run npm ci first"); process.exit(1); }
  let port = await free(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), "union-relay-")), vars = [...(password === null ? [] : ["--var", "HOST_PASSWORD:" + password]), ...(allow === null ? [] : ["--var", "ALLOW:" + allow])]; let child, out = "", began = false;
  const start = async (tries = 4) => {
    let said = ""; child = spawn(process.execPath, [WRANGLER, "dev", "-c", config, "--ip", "127.0.0.1", "--port", port, "--inspector-port", await free(), "--persist-to", dir, "--show-interactive-dev-session=false", ...vars], { cwd: RELAY, detached: !WIN, env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", FORCE_COLOR: "0" } });
    const hear = (d) => { said += d; out += d; }; child.stdout.on("data", hear); child.stderr.on("data", hear); const gone = new Promise((r) => child.on("close", () => r(true)));
    if (!(await Promise.race([until(() => /Ready on/.test(said), 60000), gone.then(() => false)]))) {
      if (tries > 1 && /address already in use|different port/i.test(said)) { kill(); out = out.slice(0, -said.length); await wait(300); if (!began) port = await free(); return start(tries - 1); }                 // another program took the port in the meantime
      console.log("CRASH: the relay didn't start\n" + said.slice(-2000)); process.exit(1); }
    began = true; out = out.slice(0, -said.length) + said.slice(said.indexOf("Ready on"));                                                                              // what comes before lists the settings, password included
  };
  const kill = () => { if (!child || !child.pid) return; try { if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]); else process.kill(-child.pid, "SIGKILL"); } catch {} child = null; };   // all at once and without warning, as a crash would
  process.on("exit", () => { kill(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch {} }); for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(1));
  await start();
  return {
    url: "ws://127.0.0.1:" + port, web: "http://127.0.0.1:" + port, password,
    log: () => out.split("\n").filter((l) => !l.startsWith("[wrangler:")).join("\n"),                                                                          // all but the simulator's own list of visits, which Cloudflare's settings switch off (invocation_logs)
    restart: async () => { kill(); await wait(300); await start(); },
    // everything any room has saved: a list of rows, and how many rooms hold a table at all. The simulator adds a table of its own, __miniflare_do_name, which Cloudflare doesn't have
    saved: () => { const rows = [], root = path.join(dir, "v3", "do"); let rooms = 0; if (fs.existsSync(root)) for (const f of fs.readdirSync(root, { recursive: true })) { if (!f.endsWith(".sqlite") || f.endsWith("metadata.sqlite")) continue; const d = new DatabaseSync(path.join(root, f), { readOnly: true }); const t = d.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'sqlite_%' AND name <> '__miniflare_do_name'").all(); if (t.length) rooms++; for (const { name } of t) rows.push(...d.prepare('SELECT * FROM "' + name + '"').all()); d.close(); } return { rooms, rows }; },
  };
}
