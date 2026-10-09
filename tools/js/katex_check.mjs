// Compile LaTeX fragments with KaTeX: reads a JSON array of strings on stdin, prints a JSON array of error strings
// (null = ok). Each fragment is split into lines exactly as the site renders it (content.js mathLines).
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mathLines } from "../../site/js/content.js";
const require = createRequire(join(dirname(fileURLToPath(import.meta.url)), "package.json"));
const katex = require("katex");

let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
const list = JSON.parse(input || "[]");
const out = list.map(tex => {
  const lines = mathLines(tex).map(l => l.body);
  for (const l of lines.length ? lines : [tex]) {
    try {
      katex.renderToString(l, { displayMode: true, throwOnError: true, strict: "ignore" });
    } catch (e) {
      return String(e.message || e).slice(0, 160);
    }
  }
  return null;
});
process.stdout.write(JSON.stringify(out));
