// The site's layout model in the pipeline (docs/converter/5_assembly.md, "Frames"): site/js/core's modules with
// sqa-font's metrics loaded once (site/fonts/metrics.json), so the converter places and measures text exactly as the
// site draws it.
//   layout: step, first, textWidth, width, place, wordsOf, textBox, size, lineSize (site/js/core/layout.js)
//   metrics(face) -> the face's metrics; hasChar(c): sqa-font has the character

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./root.ts";
import { getMetrics, setMetrics, type FaceMetrics } from "../../site/js/core/fontmetrics.js";

setMetrics(JSON.parse(fs.readFileSync(path.join(ROOT, "site", "fonts", "metrics.json"), "utf8")) as Record<string, FaceMetrics>);

export * as layout from "../../site/js/core/layout.js";
export { face } from "../../site/js/core/fontmetrics.js";
export const metrics = (faceName: string): FaceMetrics => getMetrics()[faceName]!;
export const hasChar = (c: string): boolean => c in getMetrics().Regular!.adv;
export const hasSerifChar = (c: string): boolean => c in getMetrics().SerifRegular!.adv;   // (sqa-serif's: not ⇒ ∴ ∘ ⇌ yet)
