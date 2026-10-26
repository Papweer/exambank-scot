// A course's formula glyph sheet (docs/converter/5_assembly.md, "The site export"): MathJax writes each glyph's outline
// into every formula that draws it (fontCache "none": a <path data-c d> per glyph drawn), 142 MB of 163 MB of the
// courses' formula SVG for 459 shapes. The site's copy draws each glyph by <use href="#g…"> instead, from one hidden
// sheet per course (site/data/<course>/glyphs.svg), which the page holds once (site/js/core/maths.js useGlyphs);
// MathJax's own working attributes (data-*, role, focusable: nothing the site reads) go too. Ids are content: g and the
// first 12 hex digits of the sha1 of a glyph's path data, so equal outlines share an id across formulas, papers,
// courses and runs, and depend on no MathJax id scheme.
//   const sheet = new GlyphSheet(); sheet.use(svg) -> the SVG drawing its glyphs from the sheet; sheet.text() -> the sheet

import crypto from "node:crypto";

const GLYPH = /<path data-c="[^"]*" d="([^"]*)"( transform="[^"]*")?\s*(?:\/>|><\/path>)/g;
const WORKING = / (?:data-[\w-]+|role|focusable)="[^"]*"/g;

export class GlyphSheet {
  private paths = new Map<string, string>();         // id -> path data

  /** a formula's SVG with each glyph a <use> of the sheet's (its transform kept), MathJax's working attributes left out */
  use(svg: string): string {
    return svg.replace(GLYPH, (_, d: string, transform: string | undefined) => {
      const id = `g${crypto.createHash("sha1").update(d).digest("hex").slice(0, 12)}`, had = this.paths.get(id);
      if (had !== undefined && had !== d) throw new Error(`glyph sheet: two outlines share the id ${id}`);
      this.paths.set(id, d);
      return `<use href="#${id}"${transform ?? ""}/>`;
    }).replace(WORKING, "");
  }

  get size(): number { return this.paths.size; }

  /** the sheet: a hidden SVG of every glyph used, by id */
  text(): string {
    const ids = [...this.paths.keys()].sort();
    return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><defs>\n` +
      ids.map((id) => `<path id="${id}" d="${this.paths.get(id)}"/>\n`).join("") + "</defs></svg>\n";
  }
}
