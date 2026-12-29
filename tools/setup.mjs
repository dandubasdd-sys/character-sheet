// Runs after npm ci. Switches on the checks in tools/hooks for this copy of the project, and fetches the relay's own tools.
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "hooks");
try { for (const f of fs.readdirSync(dir)) fs.chmodSync(path.join(dir, f), 0o755); execFileSync("git", ["config", "core.hooksPath", "tools/hooks"], { stdio: "ignore" }); console.log("Commit and push checks are on."); } catch { console.log("Commit and push checks are NOT on: this isn't a git folder."); }
// relay/ has its own list, because Cloudflare installs only that one
const npm = process.env.npm_execpath; try { if (!npm) throw 0; execFileSync(process.execPath, [npm, "ci", "--no-audit", "--no-fund"], { cwd: path.join(dir, "..", "..", "relay"), stdio: "ignore" }); console.log("The relay's tools are ready."); } catch { console.log("The relay's tools are NOT ready, so the relay checks will fail: run npm ci inside the relay folder."); }
