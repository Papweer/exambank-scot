// site/js/core's layout modules with sqa-font's metrics loaded once, so the converter places and measures text exactly
// as the site draws it.

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./root.ts";
import { getMetrics, setMetrics, type FaceMetrics } from "../../site/js/core/fontmetrics.js";

setMetrics(JSON.parse(fs.readFileSync(path.join(ROOT, "site", "fonts", "metrics.json"), "utf8")) as Record<string, FaceMetrics>);

export * as layout from "../../site/js/core/layout.js";
export { face } from "../../site/js/core/fontmetrics.js";
export const metrics = (faceName: string): FaceMetrics => getMetrics()[faceName]!;
export const hasChar = (c: string): boolean => c in getMetrics().Regular!.adv;
export const hasSerifChar = (c: string): boolean => c in getMetrics().SerifRegular!.adv;
