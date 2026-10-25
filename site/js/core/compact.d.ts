// Types for compact.js (the converter's re-setting and text overrides compact with the editor's own push-down)
import type { Obj } from "./frame.js";
export const ABOVE: number;
export interface Anchor<O = Obj> { to: O; line: number; dy: number }
export interface Measure<O = Obj> {               // (O: the caller's own object type, its children of the same)
  height?(o: O): number | undefined;
  was?(o: O): [number, number] | undefined;
  anchors?: Map<O, Anchor<O>>;
  lineTop?(t: O, line: number): number;
}
export function compact<O extends object = Obj>(container: { objects?: O[]; children?: O[]; h?: number }, measure?: Measure<O>): number;
