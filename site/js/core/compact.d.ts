// Types for compact.js (the converter's re-setting and text overrides compact with the editor's own push-down)
import type { Obj } from "./frame.js";
export const ABOVE: number;
export interface Anchor { to: Obj; line: number; dy: number }
export interface Measure {
  height?(o: Obj): number | undefined;
  was?(o: Obj): [number, number] | undefined;
  anchors?: Map<Obj, Anchor>;
  lineTop?(t: Obj, line: number): number;
}
export function compact(container: { objects?: Obj[]; children?: Obj[]; h?: number; [k: string]: unknown }, measure?: Measure): number;
