// Naming the glyphs a PDF cannot name (docs/converter/1_reading.md, "Naming glyphs"). The same glyph has
// the same outline in every subset of a font, so a glyph unnamed in one document is named by the documents whose text
// layer names its outline key: each document's summary counts the votes, and a course's table merges its papers', its
// schemes' and the shared voters' (shared/font_sources). Names given as data (shared/glyph_keys.json) come first.
//   textName(raw, page, g) -> what the PDF names a glyph (docs/converter/1_reading.md, "What the text layer says"), or
//     null when it names nothing, or undefined for a glyph that takes no part (ignore or clip text, invisible, a space
//     without ink)
//   voteSummary(raw) -> VoteSummary
//   buildNames(course, keys?) -> NameTable: rename(key, place, text) for a glyph the PDF names (by place, by hand, else
//     the text layer's); lookup(key, place) for one it does not (by place; without ink a space; then by
//     hand, by vote, frozen; docs/converter/1_reading.md, "The names table")
//   placeKey(course, source, page, x, y): a glyph's place, as glyph_keys.json "positions" spell it
//   courseVotes(course): the merged votes, cached by the voters' trace keys and this code
// A glyph the PDF names in the wrong case takes its outline's agreed case (recased: Trebuchet capitals coded small).

import fs from "node:fs";
import path from "node:path";
import type { Course, SourceName } from "../core/course.ts";
import { roundEven } from "../core/geom.ts";
import { readJsonOr, writeAtomic } from "../core/json.ts";
import { pack, unpack } from "../core/packed.ts";
import { ROOT } from "../core/root.ts";
import { DATA, fileStamp, moduleStamp, sha256, stamp } from "../core/stamp.ts";
import { FAMILIES, familyOf } from "./faces.ts";
import { rawDoc, rawKey, rawOf } from "./raw.ts";
import { acceptedOutlines, type Accepted } from "./outlinereads.ts";
import { blankCode, fontChar, isUnnamed } from "./symbols.ts";
import { Op, glyphOrigin, type RawDoc, type RawPage } from "./trace.ts";

export const AGREE = 0.8;                         // the share of a key's votes its top character needs
export const GLYPH_KEYS = path.join(ROOT, "shared", "glyph_keys.json");
const VOTERS = path.join(ROOT, "shared", "font_sources");
const VOTER_CACHE = path.join(ROOT, "cache", "pipeline", "raw");

export interface GlyphKeys {
  about?: string;
  keys: Record<string, { c: string; note?: string }>;       // named by hand: over the text layer too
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
  digest: string;                 // of the votes and the hand keys: what every name came from (a cache's stamp), and of
                                  // the outline characters read and accepted (outlinereads.ts), where there are any
  outlines: Accepted;             // those: by source, by cluster
  positions: Readonly<Record<string, unknown>>;   // glyph_keys.json's places, and those a glyph was named at so far
  placed: Set<string>;            //  (one naming no glyph is stale: the index lists it)
  placesOn: ReadonlySet<string>;  // "<course>/<source>:<page>" of each place: a page with none needs no glyph's place
}

const hex = (key: bigint) => key.toString(16).padStart(16, "0");

export function placeKey(course: string, source: SourceName, page: number, x: number, y: number): string {
  return `${course}/${source}:${page}:${roundEven(x, 2).toFixed(2)}:${roundEven(y, 2).toFixed(2)}`;
}

/** the kind's outline key when the kind has ink, else null */
export function inkedKey(raw: RawDoc, kind: number): bigint | null {
  return kind >= 0 && !Number.isNaN(raw.kinds.ink[4 * kind]!) ? raw.kinds.key[kind]! : null;
}

const UNSEEN = 0.02;                // a text's opacity this low prints nothing: a copy laid over the same words in a picture or
                                    // artwork (N5 Geography 2023 Q14, N5 Modern Studies 2023 Q14's headlines, at 0.01). Text in
                                    // 46 courses is painted at 0, 0.01, or 0.95 and over

/** an op's text no one sees printed */
export const unseen = (page: RawPage, op: number) => page.ops.alpha[op]! * page.ops.galpha[op]! <= UNSEEN;

export function textName(raw: RawDoc, page: RawPage, g: number): string | null | undefined {
  const op = page.glyphs.op[g]!, kind = page.glyphs.kind[g]!, opKind = page.ops.kind[op]!;
  if ((opKind !== Op.FILL_TEXT && opKind !== Op.STROKE_TEXT) || unseen(page, op)) return undefined;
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
      if (kind >= 0 && raw.kinds.gid[kind] === 0) continue;   // (a font's .notdef, a box no character: never voted)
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

/** the sources whose glyphs vote: the course's papers and schemes (no supplementary sheet), and the
 *  shared voters */
export function voterRaws(course: Course): { name: string; pdf: string; raw: () => RawDoc }[] {
  const out = course.sources().filter((s) => !s.endsWith("_supp")).map((s) => ({ name: s, pdf: course.pdf(s), raw: () => rawDoc(course, s) }));
  if (fs.existsSync(VOTERS)) {
    for (const f of fs.readdirSync(VOTERS).filter((f) => f.endsWith(".pdf")).sort()) {
      const name = `shared_${f.slice(0, -4)}`, pdf = path.join(VOTERS, f);
      out.push({ name, pdf, raw: () => rawOf(pdf, VOTER_CACHE, name) });
    }
  }
  return out;
}

const VOTES = 0x31544f56;                         // "VOT1": a course's merged votes, cached
const NAMES_CODE = new URL("./names.ts", import.meta.url).href;

/** the course's merged votes, from its cache (pipeline/cache/votes.bin) when the voters' traces and this code are
 *  what it was counted from: counting reads every trace, 14 s a course */
export function courseVotes(course: Course): Map<bigint, Map<string, number>> {
  const voters = voterRaws(course), file = path.join(course.path.cache, "votes.bin");
  const key = stamp(moduleStamp(NAMES_CODE), fileStamp(DATA.vocabulary), ...voters.map((v) => `${v.name}:${rawKey(v.pdf)}`));   // (the face
                                                                                                                                    //  table: each font's encoding)
  try {
    const got = unpack<{ key: string; votes: [string, [string, number][]][] }>(fs.readFileSync(file), VOTES);
    if (got.key === key) return new Map(got.votes.map(([k, cs]) => [BigInt(`0x${k}`), new Map(cs)]));
  } catch {
    // (none yet, or unreadable: counted again)
  }
  const votes = mergeVotes(voters.map((v) => voteSummary(v.raw())));
  writeAtomic(file, pack({ key, votes: [...votes].map(([k, cs]) => [hex(k), [...cs]]) }, VOTES));
  return votes;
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

/** a letter the file names in the wrong case: its outline's votes agree on the other case (H D&M 2016's "Oleksii",
 *  its capital O's outline voted O 468 times and o twice) */
function recased(votes: Map<bigint, Map<string, number>>, key: bigint, text: string): string | null {
  if ([...text].length !== 1 || text.toLowerCase() === text.toUpperCase()) return null;
  const top = voted(votes, key);
  return top !== null && top !== text && [...top].length === 1 && top.toLowerCase() === text.toLowerCase() ? top : null;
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

export function namesFrom(votes: Map<bigint, Map<string, number>>, keys: GlyphKeys, outlines: Accepted = {}): NameTable {
  const tally = [...votes].map(([k, m]) => [hex(k), [...m].sort()] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const placed = new Set<string>(), at = (place: string) => { const c = keys.positions[place]?.c; if (c !== undefined) placed.add(place); return c; };
  const placesOn = new Set(Object.keys(keys.positions).map((k) => k.slice(0, k.lastIndexOf(":", k.lastIndexOf(":") - 1))));
  return {
    votes, outlines, positions: keys.positions, placed, placesOn,
    digest: sha256(JSON.stringify([...(Object.keys(outlines).length ? [tally, keys, outlines] : [tally, keys]), fileStamp(DATA.vocabulary)])),   // (and the
                                    // face table the text layer's names are read through)
    rename: (key, place, text) => at(place) ?? (key === null ? null : keys.keys[hex(key)]?.c ?? recased(votes, key, text)) ?? text,
    // (a glyph that prints nothing is a space: every unnamed glyph of the empty outline was one, named by hand)
    lookup: (key, place) => at(place)
      ?? (key === null ? " " : keys.keys[hex(key)]?.c ?? voted(votes, key) ?? keys.frozen[hex(key)]?.c ?? null),
  };
}

export function buildNames(course: Course, keys: GlyphKeys = readGlyphKeys()): NameTable {
  return namesFrom(courseVotes(course), keys, acceptedOutlines(course));
}
