// Naming the glyphs a PDF cannot name (stage1-pdf 5.6, from names.py). The same glyph has the same outline in every
// subset of a font, so a glyph unnamed in one document is named by the documents whose text layer names its outline
// key: each document's summary counts the votes, and a course's table merges its papers', its schemes' and the shared
// voters' (shared/font_sources). Names given as data (shared/glyph_keys.json) come first.
//   textName(raw, page, g) -> what the PDF names a glyph (5.4 steps 1-3), or null when it names nothing, or undefined
//     for a glyph that takes no part (ignore or clip text, invisible, a space without ink)
//   voteSummary(raw) -> VoteSummary
//   buildNames(course, keys?) -> NameTable: rename(key, place, text) for a glyph the PDF names (by place, by hand, else
//     the text layer's: 5.4 step 4); lookup(key, place) for one it does not (by place; without ink a space; then by
//     hand, by vote, frozen: step 5, names.py's order)
//   placeKey(course, source, page, x, y): a glyph's place, as names.py and glyph_keys.json "positions" spell it

import fs from "node:fs";
import path from "node:path";
import type { Course, SourceName } from "../core/course.ts";
import { pyRound } from "../core/py.ts";
import { readJsonOr } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import { sha256 } from "../core/stamp.ts";
import { FAMILIES, familyOf } from "./faces.ts";
import { rawDoc, rawOf } from "./raw.ts";
import { blankCode, fontChar, isUnnamed } from "./symbols.ts";
import { Op, glyphOrigin, type RawDoc, type RawPage } from "./trace.ts";

export const AGREE = 0.8;                         // the share of a key's votes its top character needs
export const GLYPH_KEYS = path.join(ROOT, "shared", "glyph_keys.json");
const VOTERS = path.join(ROOT, "shared", "font_sources");
const VOTER_CACHE = path.join(ROOT, "cache", "pipeline", "raw");

export interface GlyphKeys {
  about?: string;
  keys: Record<string, { c: string; note?: string }>;       // named by hand: over the text layer too (5.4 step 4)
  frozen: Record<string, { c: string; note?: string }>;     // names Python found through what the run no longer reads
                                                            // (glyph names, installed fonts): unnamed glyphs only
  positions: Record<string, { c: string; note?: string }>;  // "<course>/<source>:<page>:<x>:<y>"
}

export interface VoteSummary {
  votes: Map<bigint, Map<string, number>>;
  unnamed: { page: number; x: number; y: number; key: bigint | null; font: string }[];
}

export interface NameTable {
  rename(key: bigint | null, place: string, text: string): string;
  lookup(key: bigint | null, place: string): string | null;
  votes: Map<bigint, Map<string, number>>;
  digest: string;                 // of the votes and the hand keys: what every name came from (a cache's stamp)
}

const hex = (key: bigint) => key.toString(16).padStart(16, "0");

export function placeKey(course: string, source: SourceName, page: number, x: number, y: number): string {
  return `${course}/${source}:${page}:${pyRound(x, 2).toFixed(2)}:${pyRound(y, 2).toFixed(2)}`;
}

/** the kind's outline key when the kind has ink, else null */
export function inkedKey(raw: RawDoc, kind: number): bigint | null {
  return kind >= 0 && !Number.isNaN(raw.kinds.ink[4 * kind]!) ? raw.kinds.key[kind]! : null;
}

export function textName(raw: RawDoc, page: RawPage, g: number): string | null | undefined {
  const op = page.glyphs.op[g]!, kind = page.glyphs.kind[g]!, opKind = page.ops.kind[op]!;
  if ((opKind !== Op.FILL_TEXT && opKind !== Op.STROKE_TEXT) || page.ops.alpha[op] === 0) return undefined;
  let u = page.glyphs.ucs[g]!;
  if (u === 32 && (kind < 0 || raw.kinds.gid[kind]! <= 0)) return undefined;
  if (blankCode(u)) {
    if (inkedKey(raw, kind) === null) return undefined;    // (a space is a space; with ink, a glyph called a space)
    u = 0xFFFD;
  }
  const c = fontChar(String.fromCodePoint(u), FAMILIES[familyOf(raw.fonts.name[page.glyphs.font[g]!]!)].encoding);
  return c === null || isUnnamed(c) ? null : c;
}

export function voteSummary(raw: RawDoc): VoteSummary {
  const votes = new Map<bigint, Map<string, number>>(), unnamed: VoteSummary["unnamed"] = [];
  raw.pages.forEach((page, p) => {
    for (let g = 0; g < page.glyphs.n; g++) {
      const c = textName(raw, page, g);
      if (c === undefined) continue;
      const kind = page.glyphs.kind[g]!, key = inkedKey(raw, kind);
      if (c === null) {
        const [x, y] = glyphOrigin(page, g);
        unnamed.push({ page: p, x, y, key, font: raw.fonts.name[page.glyphs.font[g]!]! });
      } else if (key !== null) {
        let m = votes.get(key);
        if (!m) votes.set(key, (m = new Map()));
        m.set(c, (m.get(c) ?? 0) + 1);
      }
    }
  });
  return { votes, unnamed };
}

export function readGlyphKeys(file = GLYPH_KEYS): GlyphKeys {
  const data = readJsonOr<Partial<GlyphKeys>>(file, {});
  return { about: data.about, keys: data.keys ?? {}, frozen: data.frozen ?? {}, positions: data.positions ?? {} };
}

/** the sources whose glyphs vote: the course's papers and schemes (as names.py: no supplementary sheet), and the
 *  shared voters */
export function voterRaws(course: Course): { name: string; raw: () => RawDoc }[] {
  const out = course.sources().filter((s) => !s.endsWith("_supp")).map((s) => ({ name: s, raw: () => rawDoc(course, s) }));
  if (fs.existsSync(VOTERS)) {
    for (const f of fs.readdirSync(VOTERS).filter((f) => f.endsWith(".pdf")).sort()) {
      const name = `shared_${f.slice(0, -4)}`;
      out.push({ name, raw: () => rawOf(path.join(VOTERS, f), VOTER_CACHE, name) });
    }
  }
  return out;
}

export function mergeVotes(summaries: Iterable<VoteSummary>): Map<bigint, Map<string, number>> {
  const votes = new Map<bigint, Map<string, number>>();
  for (const s of summaries) {
    for (const [key, cs] of s.votes) {
      let m = votes.get(key);
      if (!m) votes.set(key, (m = new Map()));
      for (const [c, n] of cs) m.set(c, (m.get(c) ?? 0) + n);
    }
  }
  return votes;
}

/** the key's top character, if it has at least AGREE of the key's votes (ties: the first counted) */
export function voted(votes: Map<bigint, Map<string, number>>, key: bigint): string | null {
  const m = votes.get(key);
  if (!m) return null;
  let top: string | null = null, best = 0, total = 0;
  for (const [c, n] of m) {
    total += n;
    if (n > best) { best = n; top = c; }
  }
  return top !== null && best >= AGREE * total ? top : null;
}

export function namesFrom(votes: Map<bigint, Map<string, number>>, keys: GlyphKeys): NameTable {
  const tally = [...votes].map(([k, m]) => [hex(k), [...m].sort()] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return {
    votes,
    digest: sha256(JSON.stringify([tally, keys])),
    rename: (key, place, text) => keys.positions[place]?.c ?? (key === null ? null : keys.keys[hex(key)]?.c) ?? text,
    // (a glyph that prints nothing is a space: names.py named every unnamed glyph of the empty outline so, by hand)
    lookup: (key, place) => keys.positions[place]?.c
      ?? (key === null ? " " : keys.keys[hex(key)]?.c ?? voted(votes, key) ?? keys.frozen[hex(key)]?.c ?? null),
  };
}

export function buildNames(course: Course, keys: GlyphKeys = readGlyphKeys()): NameTable {
  return namesFrom(mergeVotes(voterRaws(course).map((v) => voteSummary(v.raw()))), keys);
}
