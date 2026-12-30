// npm test            builds, then runs every check
// npm test -- hit     only the checks whose name contains "hit"
// JOBS=1 npm test     one at a time, for a slow computer (normally three at once)
import { spawn, spawnSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url"; import relayPrint from "../tools/relay-print.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, ".."), want = process.argv[2] || "";
const ALL = [["hit-points", "sample-a.pdf", "desk"], ["hit-points", "sample-a.pdf", "mob"], ["hit-points", "sample-b.pdf", "desk"], ["hit-points", "sample-b.pdf", "mob"], ["play"], ["editing"], ["phone"], ["effects", "desk"], ["effects", "mob"], ["effects-older"], ["features-page"], ["spell-sources"], ["spell-levels"], ["note-typing"], ["note-sync"], ["report"], ["report-start"], ["install-update"], ["relay-attack"], ["relay-faults"], ["relay-settings"], ["courier"], ["post"], ["post", "relay"], ["live-faults"], ["live-hit"], ["live-gain"], ["live-race"], ["live-point"], ["live-away"], ["live-several"], ["live-line"], ["live-party"], ["live-drops"], ["live-awkward"], ["live-trust"], ["live-locked"], ["live-update"]];
if (spawnSync(process.execPath, [path.join(root, "tools", "build.mjs")], { stdio: "inherit" }).status) process.exit(1);
const srv = spawn(process.execPath, [path.join(here, "server.js")], { stdio: "ignore" }); await new Promise((r) => setTimeout(r, 800)); let failed = 0, skipped = 0, n = 0; const relayAtStart = relayPrint(root);
const run = (f, a) => new Promise((ok) => { const c = spawn(process.execPath, [path.join(here, f + (fs.existsSync(path.join(here, f + ".mjs")) ? ".mjs" : ".js")), ...a], { cwd: root, timeout: 400000 }); let out = ""; c.stdout.on("data", (d) => { out += d; }); c.stderr.on("data", (d) => { out += d; }); c.on("close", (status, signal) => ok({ out, status, signal })); });
const todo = ALL.filter((x) => x.join(" ").includes(want)); if (!todo.length) { console.log("No check has that name. There are: " + [...new Set(ALL.map((x) => x[0]))].join(", ")); srv.kill(); process.exit(1); }
const one = async () => { for (let x; (x = todo.shift()); ) {
  const [f, ...a] = x, t = Date.now(), r = await run(f, a), out = r.out, bad = out.split("\n").filter((l) => /^\s*FAIL|^CRASH/.test(l)), skip = /^SKIPPED/m.test(out), good = !bad.length && !r.status && !r.signal; n++; if (skip) skipped++; else if (!good) failed++;
  console.log((skip ? "skip" : good ? "ok  " : "FAIL") + "  " + [f, ...a].join(" ") + "  (" + Math.round((Date.now() - t) / 1000) + " s)"); if (!good && !skip) console.log((bad.length ? bad.join("\n") : out.slice(-1500)).replace(/^/gm, "      "));
} };
await Promise.all(Array.from({ length: Number(process.env.JOBS) || Math.min(3, os.cpus().length) }, one));
srv.kill(); if (!want && !failed && !skipped) fs.writeFileSync(path.join(root, "out", "passed.json"), JSON.stringify({ build: JSON.parse(fs.readFileSync(path.join(root, "docs", "version.json"), "utf8")).build, relay: relayAtStart, checks: n, at: new Date().toISOString() })); // tools/guard.mjs looks at this before a release
console.log(failed ? failed + " of " + n + " failed" : "all " + (n - skipped) + " passed" + (skipped ? ", " + skipped + " skipped for want of a sample sheet" : "")); process.exit(failed ? 1 : 0);
