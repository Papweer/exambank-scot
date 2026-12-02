// Colours are 0xRRGGBB as the page model holds them: near-black is already settled to 0 (pdf/colour.ts).

export const DARK = 0x40, LIGHT = 0xa0, HUE = 0x50;

export const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;

const channels = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

export function dark(c: number): boolean {
  const [r, g, b] = channels(c);
  return r <= DARK && g <= DARK && b <= DARK;
}

export function pale(c: number): boolean {
  const [r, g, b] = channels(c);
  return Math.min(r, g, b) >= LIGHT || Math.max(r, g, b) - Math.min(r, g, b) > HUE;
}
