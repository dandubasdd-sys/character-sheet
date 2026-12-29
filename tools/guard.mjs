// Runs by itself before every commit and push (see tools/hooks). It enforces the two rules that can't have exceptions:
//   1. nothing private goes into this public repository
//   2. nothing reaches the players that isn't built from src/, tested and given a new version number. That goes for the relay too, which Cloudflare deploys from main
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import relayPrint from "./relay-print.mjs";
const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28 }), tryGit = (...a) => { try { return git(...a); } catch { return null; } };
const top = git("rev-parse", "--show-toplevel").trim(), home = path.dirname(path.resolve(top, git("rev-parse", "--git-common-dir").trim())), wrong = [];
const stop = () => { if (!wrong.length) return; console.error("\nSTOPPED by tools/guard.mjs:\n" + [...new Set(wrong)].slice(0, 20).map((x) => "  - " + x).join("\n") + "\nFix the cause. Don't go around this check.\n"); process.exit(1); };

const list = [top, home].map((d) => path.join(d, "private", "never-public.txt")).find((f) => fs.existsSync(f));
const words = list ? fs.readFileSync(list, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")) : [];
if (!list) console.error("guard: private/never-public.txt is missing, so names were not checked.");
const names = words.length ? new RegExp("(?<![\\p{L}\\p{N}])(" + words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\p{L}\\p{N}])", "iu") : null;
const KEYS = /-----BEGIN [A-Z ]*PRIVATE KEY|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}|\bsk-[A-Za-z0-9_-]{30,}|\bAKIA[0-9A-Z]{16}\b|HOST_PASSWORD\s*[:=]\s*["']?[^\s"',;)\]}]{6,}/;
const FILES = /(\.pdf|\.zip)$|^private\/|(^|\/)CLAUDE\.local\.md$|(^|\/)\.(dev\.vars|env)|(^|\/)(Problem report|Suggestion).*\.txt$/i;

const [what, arg] = process.argv.slice(2);
if (what === "commit") {
  for (const f of git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").split("\0").filter(Boolean)) {
    if (FILES.test(f)) wrong.push(f + " is a private kind of file"); if (names && names.test(f)) wrong.push("a file name holds a private name: " + f);
    if (/^(docs\/)?vendor\/|package-lock\.json$/.test(f)) continue;
    for (const l of git("diff", "--cached", "-U0", "--no-color", "--", f).split("\n")) { if (!l.startsWith("+") || l.startsWith("+++")) continue; const m = names && l.match(names); if (m) wrong.push(`${f} holds the private name "${m[1]}"`); if (KEYS.test(l)) wrong.push(f + " seems to hold a key or password"); }
  }
}
if (what === "message") { const m = names && fs.readFileSync(arg, "utf8").match(names); if (m) wrong.push(`the commit message holds the private name "${m[1]}"`); }
if (what === "push") {
  for (const l of fs.readFileSync(0, "utf8").split("\n").filter(Boolean)) {
    const [, local, ref, remote] = l.split(" "); if (ref !== "refs/heads/main" || /^0+$/.test(local) || /^0+$/.test(remote)) continue;
    if (tryGit("cat-file", "-e", remote) === null) { wrong.push("GitHub has newer work than this folder: git fetch first"); continue; }
    const [app, relay] = ["docs", "relay"].map((d) => git("diff", "--name-only", remote, local, "--", d).trim()); if (!app && !relay) continue;                     // players won't see this one
    if (git("rev-parse", "HEAD").trim() !== local || git("status", "--porcelain", "--", "src", "docs", "vendor", "tools", "relay").trim()) { wrong.push("commit everything first, and push from the branch you are on"); continue; }
    let p = {}; try { p = JSON.parse(fs.readFileSync(path.join(top, "out", "passed.json"), "utf8")); } catch {}
    if (relay && p.relay !== relayPrint(top)) wrong.push("the full set of checks hasn't passed on this relay: run npm test"); if (!app) continue;
    execFileSync(process.execPath, [path.join(top, "tools", "build.mjs"), "pages"], { cwd: top, stdio: "ignore" });
    if (git("status", "--porcelain", "--", "docs").trim()) { git("checkout", "--", "docs"); wrong.push("docs/ is not what src/ builds: run npm run build and commit it"); continue; }
    const at = (c) => JSON.parse(git("show", c + ":docs/version.json")), now = at(local), was = at(remote), num = (v) => v.split(".").map(Number), a = num(now.v), b = num(was.v);
    if (!((a[0] - b[0] || (a[1] || 0) - (b[1] || 0) || (a[2] || 0) - (b[2] || 0)) > 0)) wrong.push(`players already have ${was.v}: add a newer entry at the top of src/changes.json`);
    if (p.build !== now.build) wrong.push("the full set of checks hasn't passed on this build: run npm test");
  }
}
stop();
