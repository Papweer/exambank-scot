// The published site clean of the papers' fonts (docs/fonts.md, "Checking"; the user, 2026-10-22): no font file of
// theirs, no outline, no name except in question content. Searches site/build/ (what is published) and site/data/ (what
// it is built from) for the face table's names (shared/vocabulary.json faces, those that name a face: not the PDF-only
// patterns, a subset tag, MathType's unnamed faces) wherever a font is named:
//   - a stylesheet's or page's font declarations (font-family, font), a script's font stacks (a string naming a generic
//     family: serif, sans-serif, monospace, system-ui…);
//   - SVG anywhere (figure files, formulas, the glyph sheet, the relationships, the sheets' pages): font-family attributes
//     and properties, <text> elements, a font face or font file, a face's name anywhere but in an embedded picture's data;
//     a sheet's page (res/) MuPDF's glyph ids too ("font_1_83": sheets.ts renames them; the maintainer, 2026-10-28: no
//     word of a font in them);
//   - question data: every string but its text runs and LaTeX, which are content (a question about fonts, CSS); a
//     question's page (build/<course>/question/) its data block so, the rest of it its words, which are content too,
//     and the page every page is (index.html's checked);
//   - font files: only the site's own (sqa-*), and no name record of theirs naming one (site/fonts/*.ttf, which the
//     build's .woff2 are made from).
// Third-party libraries published as their authors made them (build/mathjax, mathlive, qrcode, pdf-lib, and ui-fonts:
// the pages' own fonts, from their @fontsource packages) are not the papers'.
//   node pipeline/tools/fontcheck.ts [--build | DIR]   (--build: site/build/ only; DIR: a build elsewhere, as
//   site/publish.py checks before it uploads) -> exit 1 listing each finding

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../core/root.ts";
import { vocabulary } from "../core/vocabulary.ts";

const LIBRARIES = new Set(["mathjax", "mathlive", "qrcode", "pdf-lib", "ui-fonts"]);
const GENERIC = /\b(?:serif|sans-serif|monospace|system-ui|ui-monospace|cursive|fantasy)\b/;
const CSS_FONT = /font(?:-family)?\s*:\s*([^;}"'`\\]+)/g;
const SVG_FONT = /font-family\s*=\s*\\?["']([^"'\\]*)/g;
const CONTENT = new Set(["s", "tex", "search"]);    // (a text run's words, a formula's LaTeX, the search text: the questions')

/** the face table's names as one pattern, case-insensitive, whole words (not its PDF-only patterns: anchored ones, a
 *  barcode's) */
export function facePattern(): RegExp {
  const names = vocabulary().faces.map((f) => f.match).filter((m) => !m.startsWith("^") && !/barcode|bc39/.test(m));
  return new RegExp(`\\b(?:${names.join("|")})\\b`, "i");
}

/** what a text names of the papers' fonts where it declares a font: CSS, SVG, a script's font stacks */
export function fontNames(text: string, kind: "css" | "js" | "svg", faces: RegExp): string[] {
  const out: string[] = [];
  const add = (v: string) => { const m = faces.exec(v); if (m) out.push(v.trim()); };
  for (const m of text.matchAll(CSS_FONT)) add(m[1]!);
  for (const m of text.matchAll(SVG_FONT)) add(m[1]!);
  if (kind === "js") for (const m of text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) if (GENERIC.test(m[2]!)) add(m[2]!);
  return out;
}

/** a JSON file's strings but its content (text runs, LaTeX), each named by its path */
function* strings(v: unknown, at = ""): Generator<[string, string]> {
  if (typeof v === "string") yield [at, v];
  else if (Array.isArray(v)) for (const [i, x] of v.entries()) yield* strings(x, `${at}[${i}]`);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!CONTENT.has(k)) yield* strings(x, `${at}.${k}`);
}

/** a TrueType file's name records (the name table: Windows' UTF-16, Macintosh's single bytes) */
export function ttfNames(buf: Buffer): string[] {
  const tables = buf.readUInt16BE(4), out: string[] = [];
  for (let t = 0; t < tables; t++) {
    const rec = 12 + 16 * t;
    if (buf.toString("latin1", rec, rec + 4) !== "name") continue;
    const at = buf.readUInt32BE(rec + 8), n = buf.readUInt16BE(at + 2), strs = at + buf.readUInt16BE(at + 4);
    for (let r = 0; r < n; r++) {
      const p = at + 6 + 12 * r, platform = buf.readUInt16BE(p), len = buf.readUInt16BE(p + 8), off = strs + buf.readUInt16BE(p + 10);
      const raw = buf.subarray(off, off + len);
      out.push(platform === 3 || platform === 0 ? Buffer.from(raw).swap16().toString("utf16le") : raw.toString("latin1"));
    }
  }
  return out;
}

function* files(dir: string, top = true): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (top && LIBRARIES.has(d.name)) continue;
    const p = path.join(dir, d.name);
    if (d.isDirectory()) yield* files(p, false); else yield p;
  }
}

/** what an SVG holds of a font beyond a font-family: text elements, a font face or file, a face's name anywhere (an
 *  embedded picture's data aside); a sheet's page, MuPDF's own glyph ids */
export function svgFonts(text: string, faces: RegExp, sheet: boolean): string[] {
  const out: string[] = [], bare = text.replace(/data:[^"')]*/g, "");
  if (/<text[\s>]/.test(bare)) out.push("a <text> element");
  if (/@font-face|<font[\s>]|<font-face/.test(bare)) out.push("a font face");
  if (/\.(?:ttf|otf|woff2?)\b/i.test(bare)) out.push("a font file");
  const name = faces.exec(bare);
  if (name) out.push(`the name "${name[0]}"`);
  if (sheet && /\bfont_\d/.test(bare)) out.push("MuPDF's glyph ids (font_…)");
  return out;
}

export function fontcheck(dirs: readonly string[]): string[] {
  const faces = facePattern(), found: string[] = [], rel = (f: string) => path.relative(ROOT, f);
  for (const dir of dirs) for (const f of files(dir)) {
    const ext = path.extname(f);
    if ([".ttf", ".otf", ".woff", ".woff2"].includes(ext)) {
      if (!path.basename(f).startsWith("sqa-")) found.push(`${rel(f)}: a font file not the site's own`);
      continue;
    }
    if (![".json", ".js", ".css", ".html", ".svg"].includes(ext) || /^search(\.[0-9a-f]+)?\.json$/.test(path.basename(f))) continue;   // (search: the questions' words; the build's versioned, search.<v>.json)
    const text = fs.readFileSync(f, "utf8"), block = ext === ".html" && /<script type="application\/json" id="q-data"[^>]*>(.*?)<\/script>/s.exec(text);
    if (ext === ".json" || block) {
      const json = block ? block[1]! : text;
      if (!/font-family|font\s*:/.test(json) || !faces.test(json)) continue;   // (a name only in a font declaration: most files hold none)
      for (const [at, s] of strings(JSON.parse(json))) for (const n of fontNames(s, "svg", faces).concat(fontNames(s, "css", faces))) found.push(`${rel(f)} ${at}: ${n}`);
      continue;
    }
    for (const n of fontNames(text, ext === ".js" ? "js" : ext === ".svg" ? "svg" : "css", faces)) found.push(`${rel(f)}: ${n}`);
    if (ext === ".svg") for (const n of svgFonts(text, faces, f.split(path.sep).includes("res"))) found.push(`${rel(f)}: ${n}`);
  }
  for (const f of fs.readdirSync(path.join(ROOT, "site", "fonts")).filter((x) => x.endsWith(".ttf")))
    for (const n of ttfNames(fs.readFileSync(path.join(ROOT, "site", "fonts", f)))) if (faces.test(n)) found.push(`site/fonts/${f}: its name record "${n}"`);
  return found;
}

if (import.meta.main) {
  const build = path.join(ROOT, "site", "build"), data = path.join(ROOT, "site", "data");
  const arg = process.argv[2], found = fontcheck(arg === "--build" ? [build] : arg ? [path.resolve(arg)] : [build, data]);
  for (const f of found.slice(0, 50)) process.stdout.write(`${f}\n`);
  process.stdout.write(found.length ? `fontcheck: ${found.length} findings\n` : "fontcheck: the site names none of the papers' fonts\n");
  process.exitCode = found.length ? 1 : 0;
}
