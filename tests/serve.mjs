// The built website (site/build/, made by `.venv/bin/python site/build.py`) served for a browser test on a free local
// port by site/serve.py, as a host serves it (the page at every address): {base, out, close}.
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(HERE, "../site/build");

export async function serveBuild() {
  if (!fs.existsSync(path.join(BUILD, "index.html"))) { console.error("No build: run .venv/bin/python site/build.py first"); process.exit(1); }
  const port = await new Promise(ok => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const server = spawn("python3", [path.resolve(HERE, "../site/serve.py"), "--port", String(port), "--bind", "127.0.0.1", "--dir", BUILD], { stdio: "ignore" });
  const base = `http://127.0.0.1:${port}/`;
  for (let k = 0; k < 50; k++) { try { await fetch(base); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const out = path.resolve(HERE, "out");
  fs.mkdirSync(out, { recursive: true });
  return { base, out, close: () => server.kill() };
}
