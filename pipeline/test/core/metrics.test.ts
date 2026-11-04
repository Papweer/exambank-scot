// The site's faces against what the converter assumes of them: it fills a printed gap with InDesign's
// fixed spaces at their defined fractions, so every face draws them so (a monospace face's are its one width).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../core/root.ts";

const FIXED: Record<string, number> = { " ": 1 / 2, " ": 1, " ": 1 / 3, " ": 1 / 4, " ": 1 / 6, " ": 1 / 8, " ": 1 / 24 };

test("every face but the code faces draws the fixed spaces at their fractions (sqa-scheme's sixth space was a word space, 0.30 em)", () => {
  const faces: Record<string, { upem: number; adv: Record<string, number> }> = JSON.parse(fs.readFileSync(path.join(ROOT, "site", "fonts", "metrics.json"), "utf8"));
  const off: string[] = [];
  for (const [face, m] of Object.entries(faces)) {
    if (face.startsWith("Code")) continue;
    for (const [c, share] of Object.entries(FIXED)) if (c in m.adv && Math.abs(m.adv[c]! / m.upem - share) > 0.001) off.push(`${face} U+${c.codePointAt(0)!.toString(16)} ${(m.adv[c]! / m.upem).toFixed(4)}`);
  }
  assert.deepEqual(off, []);
});
