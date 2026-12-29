// Runs files from src/ in Node, the way a page would: one after another, in one shared scope. For checks that need no browser.  load(["courier"], ["Courier"])
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
export const load = (files, names) => new Function(files.map((f) => fs.readFileSync(path.join(SRC, f + ".js"), "utf8")).join("\n") + "\nreturn {" + names.join() + "};")();
