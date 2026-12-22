// The built website (site/build/, made by `.venv/bin/python site/build.py`) served on a free local port by
// site/serve.py, as a host serves it (the page at every address), from the run's own copy, tests/out/build-<pid>/,
// hard-linked to the build's files: a build meanwhile writes its files afresh, the copy keeps the ones the run started
// with. For the tests (site.mjs) and the scripts beside them; `close` stops the server and removes the copy.
import { execFileSync, spawn } from "node:child_process";

import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(HERE, "../site/build");
export const OUT = path.resolve(HERE, "out");
const index = () => { try { return fs.statSync(path.join(BUILD, "index.html")).ino; } catch { return null; } };

// a copy of a whole build: index.html is a build's last file and the first it deletes, so the copy is whole when the
// same index.html stands before and after it (a build under way: wait for it to end)
async function snapshot(dir) {
  for (let k = 0; k < 120; k++) {
    const before = index();
    if (before !== null) {
      fs.rmSync(dir, { recursive: true, force: true });
      try { execFileSync("cp", ["-al", BUILD, dir]); } catch { fs.cpSync(BUILD, dir, { recursive: true }); }
      if (index() === before && fs.existsSync(path.join(dir, "index.html"))) return;
    }
    await new Promise(r => setTimeout(r, 1000));          // (the build's own progress: nothing of the page's)
  }
  throw new Error("No build: run .venv/bin/python site/build.py first");
}

export const want = () => process.env.TEST_BROWSER || "chromium";

// the site served and the browser launched, once for the run: {base, dir, browser}
export async function serveBuild() {
  const dir = path.join(OUT, `build-${process.pid}`);
  let server;
  const close = () => { server?.kill(); fs.rmSync(dir, { recursive: true, force: true }); };
  process.once("exit", close);
  // Before anything is waited for: Playwright's own handler for a signal closes the browsers and lets the run go on.
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(sig, () => process.exit(128 + os.constants.signals[sig]));
  fs.mkdirSync(OUT, { recursive: true });
  for (const old of fs.readdirSync(OUT).filter(f => /^build-\d+$/.test(f))) {      // (copies left by runs that stopped)
    try { process.kill(Number(old.slice(6)), 0); } catch { fs.rmSync(path.join(OUT, old), { recursive: true, force: true }); }
  }
  await snapshot(dir);
  const port = await new Promise(ok => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
  server = spawn("python3", [path.resolve(HERE, "../site/serve.py"), "--port", String(port), "--bind", "127.0.0.1", "--dir", dir, "--with-parent"],
    { stdio: ["pipe", "ignore", "ignore"] });
  const base = `http://127.0.0.1:${port}/`;
  for (let k = 0; k < 100; k++) { try { await fetch(base); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  return { base, dir, out: OUT, close };
}
