// What a run of the tests leaves behind when it doesn't get to its end (tests/serve.mjs).
import { test } from "node:test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assert, happens, OUT } from "./site.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const run = (cwd, code) => spawn(process.execPath, ["--input-type=module", "-e", code], { cwd, stdio: ["ignore", "pipe", "inherit"] });

test("a run told to stop while it waits for a build ends", async () => {
  const dir = path.join(OUT, "no-build/tests");           // (no site/build beside it)
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(HERE, "serve.mjs"), path.join(dir, "serve.mjs"));
  const child = run(dir, `import { chromium } from "playwright"; import { serveBuild } from "./serve.mjs";
    await chromium.launch(); serveBuild(); console.log("waiting");`);
  try {
    await happens(child.stdout, "data");
    child.kill("SIGTERM");
    const [code] = await happens(child, "exit");
    assert.equal(code, 143, "it ended because it was told to");
  } finally { child.kill("SIGKILL"); }
});

test("a run killed outright leaves no server", async () => {
  const child = run(HERE, `import { serveBuild } from "./serve.mjs"; console.log((await serveBuild()).base);`);
  let open;
  try {
    const [base] = await happens(child.stdout, "data");
    open = net.connect(new URL(String(base)).port, "127.0.0.1");
    await happens(open, "connect");
    child.kill("SIGKILL");
    open.resume();
    await happens(open, "close");
  } finally {
    open?.destroy();
    child.kill("SIGKILL");
    fs.rmSync(path.join(OUT, `build-${child.pid}`), { recursive: true, force: true });
  }
});
