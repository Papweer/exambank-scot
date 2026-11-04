// The built website (site/build/, made by `.venv/bin/python site/build.py`) served for a browser test on a free local
// port by site/serve.py, as a host serves it (the page at every address): {base, out, close}. The test serves its own
// copy, tests/out/build-<pid>/, linked to the build's files (instant, no space): a build run meanwhile (another
// session's) deletes and writes the build's files afresh, so the copy keeps the ones the test started with.
import { execFileSync, spawn } from "node:child_process";
import { firefox } from "playwright";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(HERE, "../site/build");
const OUT = path.resolve(HERE, "out");
const pause = ms => new Promise(r => setTimeout(r, ms));
const inode = () => { try { return fs.statSync(path.join(BUILD, "index.html")).ino; } catch { return null; } };

// a copy of a whole build: index.html is a build's last file and the first it deletes, so the copy is whole when the
// same index.html stands before and after it (a build under way: wait for it)
async function snapshot() {
  const dir = path.join(OUT, `build-${process.pid}`);
  for (let k = 0; k < 120; k++) {
    const before = inode();
    if (before !== null) {
      fs.rmSync(dir, { recursive: true, force: true });
      try { execFileSync("cp", ["-al", BUILD, dir]); } catch { fs.cpSync(BUILD, dir, { recursive: true }); }
      if (inode() === before && fs.existsSync(path.join(dir, "index.html"))) return dir;
    }
    await pause(1000);
  }
  console.error("No build: run .venv/bin/python site/build.py first"); process.exit(1);
}

// the browser a suite runs in: BROWSER=chromium or firefox, else Firefox where Playwright has it and Chromium where it
// has not (the run machine: ), said once
export function useChromium() {
  const want = process.env.BROWSER || (fs.existsSync(firefox.executablePath()) ? "firefox" : "chromium");
  if (!process.env.BROWSER) console.log(`(in ${want}: BROWSER=chromium or firefox to choose)`);
  return want === "chromium";
}

export async function serveBuild() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const old of fs.readdirSync(OUT).filter(f => /^build-\d+$/.test(f))) {      // (copies left by tests that stopped)
    const pid = Number(old.slice(6));
    try { process.kill(pid, 0); } catch { fs.rmSync(path.join(OUT, old), { recursive: true, force: true }); }
  }
  const dir = await snapshot();
  const port = await new Promise(ok => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const server = spawn("python3", [path.resolve(HERE, "../site/serve.py"), "--port", String(port), "--bind", "127.0.0.1", "--dir", dir], { stdio: "ignore" });
  const base = `http://127.0.0.1:${port}/`;
  for (let k = 0; k < 50; k++) { try { await fetch(base); break; } catch { await pause(100); } }
  return { base, out: OUT, close: () => { server.kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
