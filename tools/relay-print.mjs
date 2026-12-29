// A fingerprint of relay/, so that npm test and tools/guard.mjs can agree on which relay was checked
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path";
export default (root) => { const d = path.join(root, "relay"), h = crypto.createHash("sha256"); for (const f of fs.readdirSync(d).filter((f) => f !== "node_modules" && !f.startsWith(".")).sort()) h.update(f + "\0" + fs.readFileSync(path.join(d, f), "utf8").replace(/\r\n/g, "\n") + "\0"); return h.digest("hex").slice(0, 10); };
