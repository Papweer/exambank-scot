// Every exported question drawn by the site's rendering core (stage2-assembly 6.6's check): each paper piece through
// renderPiece and the scheme through renderScheme, in Chromium, from the course's pipeline/export/.
//   node pipeline/tools/drawcheck.ts --course C [ids…] [--shot out.png]   (--shot: the first id drawn, as a picture)
// A question fails when drawing it throws, or a piece comes out with no size or a size that is not a number.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { corePage } from "./corepage.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, shot: { type: "string" } } });
if (!values.course) { process.stderr.write("usage: drawcheck.ts --course C [ids…]\n"); process.exit(2); }
const course = loadCourse(values.course), dir = path.join(course.path.export, "q");
const ids = positionals.length ? positionals : fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".work.json")).map((f) => f.slice(0, -5)).sort();

const SCRIPT = `
import { addMaths } from "/core/maths.js";
import { renderPiece } from "/core/piece.js";
import { renderScheme } from "/core/scheme.js";
window.draw = async (id) => {
  const q = await (await fetch("/q/" + id + ".json")).json(), out = [];
  addMaths(q.maths || {});
  document.body.innerHTML = "";
  for (const [key, piece] of Object.entries(q.pieces)) {
    if (piece.same) continue;                         // (a merged part: drawn by the piece holding it)
    try {
      const el = renderPiece(piece, q.style);
      el.style.margin = "12px 40px"; el.style.outline = "1px dashed #ccc";
      document.body.appendChild(el);
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height >= 0) || !Number.isFinite(r.width + r.height)) out.push(key + ": drawn " + r.width + "×" + r.height);
    } catch (e) { out.push(key + ": " + e.message); }
  }
  if (Object.keys(q.ms || {}).length) {
    try { const el = renderScheme(q); if (el) document.body.appendChild(el); } catch (e) { out.push("scheme: " + e.message); }
  }
  return out;
};`;

const { page, errors, close } = await corePage({ dir, script: SCRIPT });
try {
  let bad = 0;
  for (const id of ids) {
    const problems = await page.evaluate((qid) => (globalThis as unknown as { draw(id: string): Promise<string[]> }).draw(qid), id);
    if (problems.length) { bad++; console.log(`${id}: ${problems.join("; ")}`); }
    if (values.shot && id === ids[0]) await page.screenshot({ path: values.shot, fullPage: true });
  }
  console.log(`${course.id}: ${ids.length - bad} of ${ids.length} questions drawn${errors.length ? `; ${errors.length} page errors: ${errors.slice(0, 3).join("; ")}` : ""}`);
  process.exitCode = bad || errors.length ? 1 : 0;
} finally {
  await close();
}
