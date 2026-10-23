// Types for rebreak.js (the converter's re-setting re-breaks lines with the editor's own rule)
import type { Section, Style } from "./layout.js";
export const TX_STYLE: string[];
export const TX_OVER: number;
export function txReflow(o: Section, base: Style): void;
