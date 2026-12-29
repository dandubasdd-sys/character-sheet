// Opens the app in a real browser with one of the sample sheets. Samples are private: private/samples/sample-a.pdf and sample-b.pdf, never in git.
const path = require("path"), fs = require("fs"), os = require("os"), pw = require("playwright");
const ROOT = path.join(__dirname, ".."), SHOTS = path.join(ROOT, "out", "shots"), TMP = path.join(os.tmpdir(), "character-sheet-test"); fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
const sample = (f) => { const p = path.join(ROOT, "private", "samples", f); if (!fs.existsSync(p)) { console.log("SKIPPED: " + f + " is not in private/samples"); process.exit(0); } return p; };
async function page(o = {}) {
  const b = await pw[process.env.ENGINE || "chromium"].launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] } : {}), c = await b.newContext({ viewport: o.vp || { width: 1280, height: 900 }, deviceScaleFactor: o.dpr || 1, acceptDownloads: true, colorScheme: o.dark ? "dark" : "light", isMobile: !!(o.mobile || o.mob), hasTouch: !!(o.mobile || o.mob) }), p = await c.newPage();
  p.errs = []; p.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/fonts.g|ERR_|Failed to load resource/.test(m.text())) p.errs.push(m.text().slice(0, 400)); }); p.on("pageerror", (e) => p.errs.push("PAGEERR " + String(e.stack).slice(0, 500)));
  const shot = p.screenshot.bind(p); p.screenshot = (x) => shot(x && x.path ? { ...x, path: path.join(SHOTS, path.basename(x.path)) } : x); // pictures go to out/shots
  const put = p.setInputFiles.bind(p); p.setInputFiles = (s, f, x) => put(s, typeof f === "string" && /^sample-[ab]\.pdf$/.test(f) ? sample(f) : f, x);
  await p.goto(o.url || "http://localhost:8123/"); if (!o.noload) { await p.setInputFiles("#file", o.pdf || "sample-a.pdf"); await p.waitForFunction(() => document.body.classList.contains("has") || document.querySelector("dialog"), null, { timeout: 90000 }); } return { b, c, p };
}
module.exports = page; module.exports.sample = sample; module.exports.tmp = (f) => path.join(TMP, f);
