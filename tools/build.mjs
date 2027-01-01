// Builds every version of the app from src/. Works the same on macOS, Windows and Linux.
//   docs/                      the party version that GitHub Pages serves
//   out/claude/                the same app for the Claude artifact, with sync and without installing
//   out/Sheet-tracker.html     everything in one offline file
import { build } from "esbuild";
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), at = (...p) => path.join(ROOT, ...p), rd = (...p) => fs.readFileSync(at(...p), "utf8"), only = process.argv[2] || "all";
const JS = ["log", "report", "pdfio", "core", "dialogs", "spells", "table", "play", "effects", "spellbook", "cloud", "notes", "sheet", "main", "phone", "install", "hp", "features", "acro", "rules"]; // a new file also needs a <script> line in src/index.html
// Only in the party version: live games. LIVE goes into the player's page, DM is the DM's own page, and those of its files that no player needs (DMF) are downloaded only when it is opened
const LIVE = ["live", "courier", "post", "pwa", "party", "turns", "deeds"], DM = ["log", "live", "courier", "post", "fight", "battle", "calls", "import", "backup", "dm"], DMF = ["dm.html", "dm.css", "js/dm.js", "js/fight.js", "js/battle.js", "js/calls.js", "js/import.js", "js/backup.js", "monsters-2024.json", "vendor/htm-preact.js"], RELAYS = "wss://union-relay.character-union.workers.dev wss://union-test.character-union.workers.dev";
const FONTS = ["grenze-600", "grenze-700", "alegreya-sans-400", "alegreya-sans-700"], once = (t, a, b) => { if (t.split(a).length !== 2) throw new Error("expected exactly one: " + a); return t.replace(a, () => b); };
const notes = JSON.parse(rd("src", "changes.json")), ver = notes[0].v;
// two files that declare the same name would break the page, because every file shares one scope
for (const [l, n] of [[[...JS, ...LIVE], "all of src"], [DM, "all of the DM page"]]) new vm.Script(l.filter((f) => f !== "acro" && f !== "rules").map((f) => rd("src", f + ".js")).join("\n"), { filename: n });
if (!fs.existsSync(at("node_modules", "esbuild"))) throw new Error("Run npm ci first.");
const engine = (await build({ entryPoints: [at("src", "engine-worker.js")], bundle: true, format: "iife", platform: "browser", minify: true, write: false, logLevel: "error" })).outputFiles[0].contents;
function common(dir, css, js, party) {
  fs.rmSync(dir, { recursive: true, force: true }); for (const d of ["js", "vendor", "fonts"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(path.join(dir, "vendor", "engine.js"), engine); for (const f of fs.readdirSync(at("vendor"))) if (f.endsWith(".js") && (party || f !== "htm-preact.js")) fs.copyFileSync(at("vendor", f), path.join(dir, "vendor", f));
  for (const f of js) fs.copyFileSync(at("src", f + ".js"), path.join(dir, "js", f + ".js"));
  for (const f of FONTS) { const i = f.lastIndexOf("-"), n = f.slice(0, i), w = f.slice(i + 1); fs.copyFileSync(at("node_modules", "@fontsource", n, "files", n + "-latin-" + w + "-normal.woff2"), path.join(dir, "fonts", f + ".woff2")); }
  fs.writeFileSync(path.join(dir, "app.css"), css.map((f) => rd("src", f)).join("")); fs.copyFileSync(at("src", "icon-256.png"), path.join(dir, "icon-256.png")); fs.copyFileSync(at("THIRD-PARTY.txt"), path.join(dir, "THIRD-PARTY.txt"));
}
const list = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name.startsWith(".") ? [] : e.isDirectory() ? list(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name)).split(path.sep).join("/")])).sort((a, b) => (a < b ? -1 : 1));
// JSON spaced the way the first build script (in Python) wrote it, so the same content keeps the same build number
const js = (v, ascii) => (Array.isArray(v) ? "[" + v.map((x) => js(x, ascii)).join(", ") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).map((k) => js(k, ascii) + ": " + js(v[k], ascii)).join(", ") + "}" : ascii ? JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) : JSON.stringify(v));

function pages() {
  const D = at("docs"), wr = (f, s) => fs.writeFileSync(path.join(D, f), s), sha = (f, as) => crypto.createHash("sha256").update(fs.readFileSync(path.join(D, f))).digest(as); common(D, ["app.css", "phone.css", "pwa.css", "party.css"], [...new Set([...JS, ...LIVE, ...DM])], true);
  fs.mkdirSync(path.join(D, "icons")); for (const f of fs.readdirSync(at("src", "icons"))) fs.copyFileSync(at("src", "icons", f), path.join(D, "icons", f)); fs.copyFileSync(at("src", "manifest.webmanifest"), path.join(D, "manifest.webmanifest")); wr(".nojekyll", "");
  // the pages may only talk to their own site, and to the two relays: the party's and the test one. The built files are the same for both addresses, and the app picks its relay from the address it was opened from
  const csp = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src data: blob:; connect-src 'self' " + RELAYS + "; manifest-src 'self'; base-uri 'none'";
  let h = rd("src", "index.html").replace(/<meta name="claude:search"[^>]*>\n/, "");
  h = once(h, '<link rel="icon"', '<meta http-equiv="Content-Security-Policy" content="' + csp + '">\n<meta name="description" content="Play from an MPMB character sheet PDF: hit points, spells, features, gear, notes and dice."><meta name="robots" content="noindex">\n<meta property="og:title" content="Character Sheet"><meta property="og:description" content="Open your MPMB character sheet PDF and play from it. Installs on phones and computers, and works offline.">\n<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-title" content="Char Sheet"><meta name="mobile-web-app-capable" content="yes">\n<link rel="icon"');
  h = once(h, '<script src="js/report.js"></script>', '<script src="js/report.js"></script>\n' + LIVE.slice(1).map((f) => '<script src="js/' + f + '.js"></script>').join("\n")); h = once(h, '<script src="js/log.js"></script>', '<script src="js/log.js"></script>\n<script src="js/live.js"></script>'); wr("index.html", h);
  // the DM's page runs no sheet and shows only its own files, so its rules are tighter
  wr("monsters-2024.json", JSON.stringify(JSON.parse(rd("src", "monsters-2024.json")))); wr("dm.html", once(rd("src", "dm.html"), "%CSP%", "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' " + RELAYS + "; manifest-src 'self'; base-uri 'none'; form-action 'none'")); wr("dm.css", rd("src", "dm.css"));
  const b = crypto.createHash("sha256").update(list(D).map((f) => f + sha(f, "hex")).join("") + js(notes, true)).digest("hex").slice(0, 10); // same content, same number
  wr("js/main.js", once(fs.readFileSync(path.join(D, "js/main.js"), "utf8"), "Build: BUILD", "Build: " + ver + "-" + b));
  const about = js({ build: b, v: ver, date: notes[0].date, notes }); wr("about.json", about); const F = Object.fromEntries(list(D).map((f) => [f, sha(f, "base64")])); wr("version.json", about);
  const G = Object.fromEntries(DMF.map((f) => { const s = F[f]; if (!s) throw new Error("missing: " + f); delete F[f]; return [f, s]; }));
  wr("sw.js", once(once(once(rd("src", "sw.js"), "%BUILD%", b), "%FILES%", js(F)), "%DM%", js(G))); console.log("docs/: version", ver + ", build", b + ",", Object.keys(F).length, "files and", DMF.length, "for the DM");
}
function claude() {
  const D = at("out", "claude"), f = (n) => fs.readFileSync(path.join(D, n)), t = (n) => f(n).toString("utf8").replaceAll("</script", "<\\/script"); common(D, ["app.css", "phone.css"], JS); fs.copyFileSync(at("src", "index.html"), path.join(D, "index.html"));
  const now = new Date(), p2 = (n) => String(n).padStart(2, "0"); fs.writeFileSync(path.join(D, "js", "main.js"), once(t("js/main.js").replaceAll("<\\/script", "</script"), "Build: BUILD", "Build: " + ver + "-" + now.getFullYear() + "-" + p2(now.getMonth() + 1) + "-" + p2(now.getDate()) + "." + p2(now.getHours()) + p2(now.getMinutes())));
  let h = f("index.html").toString("utf8"); h = once(h, '<link rel="stylesheet" href="app.css">', "<style>\n" + t("app.css").replace(/url\((fonts\/[^)]+)\)/g, (_, u) => "url(data:font/woff2;base64," + f(u).toString("base64") + ")") + "</style>"); h = once(h, 'href="icon-256.png"', 'href="data:image/png;base64,' + f("icon-256.png").toString("base64") + '"');
  h = once(h, '<script src="vendor/pdf-lib.min.js">', ["vendor/engine.js", "js/acro.js", "js/rules.js"].map((n) => '<script type="text/plain" data-file="' + n + '">' + t(n) + "</script>\n").join("") + '<script src="vendor/pdf-lib.min.js">'); h = h.replace(/<script src="([^"]+)"><\/script>/g, (_, u) => "<script>" + t(u) + "</script>");
  fs.writeFileSync(at("out", "Sheet-tracker.html"), h); console.log("out/claude/ and out/Sheet-tracker.html:", Math.round(h.length / 1024), "K characters");
}
if (only !== "claude") pages(); if (only !== "pages") claude();
