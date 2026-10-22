// One-off (stage 1, task 1.5; deleted at stage 5): shared/glyph_names.json and every name Python's names.py gave,
// re-keyed by the new outline keys into shared/glyph_keys.json, so the run names every glyph as Python did without
// what it no longer reads (glyph names, installed fonts, the SVG subset attribution).
//   node pipeline/tools/rekey.ts [--report FILE]
// For each course: where each glyph named by hand prints (cache/oracle/glyph_keys.json, stage 0) gives its new key;
// then every glyph Python named (cache/convert/names.json) is looked up the new way (by place, by hand, by vote), and
// where that differs, Python's name is frozen: a hand key where the text layer names the glyph otherwise (it must win
// over it, as names.py's by_hand did), a frozen key for an unnamed glyph, its place where one key needs two names.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { allCourses, loadCourse, type Course } from "../core/course.ts";
import { canonical, readJson, readJsonOr, writeIfChanged } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import { GLYPH_KEYS, inkedKey, mergeVotes, namesFrom, placeKey, textName, voteSummary, voterRaws, type GlyphKeys, type NameTable } from "../pdf/names.ts";
import { rawDoc } from "../pdf/raw.ts";
import { blankCode } from "../pdf/symbols.ts";
import { glyphOrigin, type RawDoc } from "../pdf/trace.ts";

interface PyNames { named: Record<string, Record<string, string>>; unresolved: Record<string, [number, number, number, string, string | null][]> }
type Place = [string, number, number, number, string, string];        // source, page, x, y, character as coded, font

const hex = (k: bigint) => k.toString(16).padStart(16, "0");
const { values } = parseArgs({ options: { report: { type: "string" } } });
const old = readJson<{ about: string; keys: Record<string, { c: string; font?: string; seen?: string }>; positions: Record<string, { c: string; seen?: string }> }>(
  path.join(ROOT, "shared", "glyph_names.json"));

/** a course's glyphs by place: "<page>:<x>:<y>" -> [source raw, page, glyph] (Python's places: origins to 2 dp) */
function glyphsAt(raw: RawDoc): Map<string, [number, number][]> {
  const at = new Map<string, [number, number][]>();
  raw.pages.forEach((page, p) => {
    for (let g = 0; g < page.glyphs.n; g++) {
      const [x, y] = glyphOrigin(page, g), k = placeKey("", "", p, x, y).slice(2);   // (drop "/:" of the empty names)
      const list = at.get(k);
      if (list) list.push([p, g]); else at.set(k, [[p, g]]);
    }
  });
  return at;
}

const out: GlyphKeys = { about: "", keys: {}, frozen: {}, positions: {} };
const report: Record<string, unknown> = {};
const missing: string[] = [];
const handFound = new Map<string, Set<string>>();         // old key -> new keys

// 1. the glyphs named by hand, by where they print and Python named them so (the empty outline's key, Python's for
// every glyph whose outline it could not read, lists letters too: its name applied only to unnamed ones)
for (const c of allCourses()) {
  const course = loadCourse(c);
  const oracle = readJsonOr<Record<string, Place[]>>(path.join(course.dir, "cache", "oracle", "glyph_keys.json"), {});
  const pyNamed = readJson<PyNames>(path.join(course.dir, "cache", "convert", "names.json")).named;
  const raws = new Map<string, { raw: RawDoc; at: Map<string, [number, number][]> }>();
  for (const [oldKey, places] of Object.entries(oracle)) {
    if (old.keys[oldKey]?.c === " ") continue;            // (the empty outline's: a glyph without ink is a space)
    for (const [source, page, x, y, ch] of places) {
      if (pyNamed[source]?.[`${page}:${x.toFixed(2)}:${y.toFixed(2)}`] !== old.keys[oldKey]?.c) continue;
      if (!raws.has(source)) { const raw = rawDoc(course, source); raws.set(source, { raw, at: glyphsAt(raw) }); }
      const { raw, at } = raws.get(source)!;
      for (const [p, g] of at.get(`${page}:${x.toFixed(2)}:${y.toFixed(2)}`) ?? []) {
        const pg = raw.pages[p]!;
        const u = pg.glyphs.ucs[g]!;                      // (names.py recorded an inked blank code as U+FFFD)
        if ((blankCode(u) ? "\uFFFD" : String.fromCodePoint(u)) !== ch) continue;
        const key = inkedKey(raw, pg.glyphs.kind[g]!);
        if (key === null) continue;
        if (!handFound.has(oldKey)) handFound.set(oldKey, new Set());
        handFound.get(oldKey)!.add(hex(key));
      }
    }
  }
}
for (const [oldKey, entry] of Object.entries(old.keys)) {
  const found = handFound.get(oldKey);
  if (entry.c === " ") continue;
  if (!found?.size) { missing.push(oldKey); continue; }
  for (const k of found) {
    const prev = out.keys[k];
    if (prev && prev.c !== entry.c) throw new Error(`rekey: ${k} named both ${prev.c} and ${entry.c}`);
    out.keys[k] = { c: entry.c, note: entry.seen ?? "" };
  }
}
for (const [place, entry] of Object.entries(old.positions)) out.positions[place] = { c: entry.c, note: entry.seen ?? "" };

// 2. every name Python gave, looked up the new way; differences frozen
interface Need { course: string; place: string; key: bigint | null; want: string; text: string | null; ours: string | null }
type Check = (c: string, place: string, key: bigint | null, text: string | null, ours: string | null, want: string | null | undefined) => void;

/** every glyph of a course's papers and schemes that takes part in naming, with Python's name for it: a string (named),
 *  null (unresolved), undefined (not pending: its text layer's name) */
function scan(c: string, table: NameTable, check: Check): void {
  const course = loadCourse(c);
  const py = readJson<PyNames>(path.join(course.dir, "cache", "convert", "names.json"));
  for (const source of course.sources().filter((s) => !s.endsWith("_supp"))) {
    const raw = rawDoc(course, source), named = py.named[source] ?? {};
    const unresolved = new Set((py.unresolved[source] ?? []).map(([p, x, y]) => `${p}:${x.toFixed(2)}:${y.toFixed(2)}`));
    raw.pages.forEach((page, p) => {
      for (let g = 0; g < page.glyphs.n; g++) {
        const text = textName(raw, page, g);
        if (text === undefined) continue;
        const [x, y] = glyphOrigin(page, g), place = placeKey(c, source, p, x, y), short = place.slice(c.length + source.length + 2);
        const key = inkedKey(raw, page.glyphs.kind[g]!);
        const ours = text === null ? table.lookup(key, place) : table.rename(key, place, text);
        check(c, place, key, text, ours, short in named ? named[short]! : unresolved.has(short) ? null : undefined);
      }
    });
  }
}

const needs: Need[] = [];
const votesOf = new Map<string, Map<bigint, Map<string, number>>>();
const before: Record<string, Record<string, number>> = {};
for (const c of allCourses()) {
  const votes = mergeVotes(voterRaws(loadCourse(c)).map((v) => voteSummary(v.raw())));
  votesOf.set(c, votes);
  const n = (before[c] = { same: 0, inked: 0, frozenNeeded: 0 });
  scan(c, namesFrom(votes, out), (c, place, key, text, ours, want) => {
    if (typeof want !== "string" || ours === want) { if (typeof want === "string") n.same++; return; }
    if (want === " " && key !== null && ours !== null) { n.inked++; return; }   // (Python saw no ink: improved)
    n.frozenNeeded++;
    needs.push({ course: c, place, key, want, text, ours });
  });
}

// 3. freezing: by key where one key needs one name, by place otherwise
const byKey = new Map<string, Need[]>();
for (const need of needs) {
  if (need.key === null) { out.positions[need.place] = { c: need.want, note: "frozen from names.py (no ink to key it by)" }; continue; }
  if (need.text === null && need.ours !== null) {          // (votes name it otherwise: only its place can, before them)
    out.positions[need.place] = { c: need.want, note: "frozen from names.py (its key's votes name it otherwise)" };
    continue;
  }
  const k = hex(need.key);
  if (!byKey.has(k)) byKey.set(k, []);
  byKey.get(k)!.push(need);
}
let frozenKeys = 0, frozenHand = 0, frozenPlaces = 0;
for (const [k, list] of byKey) {
  const tally = new Map<string, number>();
  for (const need of list) tally.set(need.want, (tally.get(need.want) ?? 0) + 1);
  const top = [...tally].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
  const overrides = list.some((need) => need.text !== null && need.want === top);
  const first = list.find((need) => need.want === top)!, where = `${first.place} and ${tally.get(top)! - 1} more`;
  if (overrides) {
    out.keys[k] = { c: top, note: `frozen from names.py, over the text layer's ${JSON.stringify(first.text)} as its by_hand (MT Extra's outlines): ${where}` };
    frozenHand++;
  } else {
    out.frozen[k] = { c: top, note: `names.py's name (a glyph name, an installed font or its old keys' votes): ${where}` };
    frozenKeys++;
  }
  for (const need of list) if (need.want !== top) { out.positions[need.place] = { c: need.want, note: "frozen from names.py" }; frozenPlaces++; }
}

out.about = "Glyphs named as data, for every course (stage1-pdf 4.3; made from shared/glyph_names.json by pipeline/tools/rekey.ts). " +
  "keys: an outline key (16 hex digits, glyphkeys.ts) named by hand, over the text layer too. frozen: names Python's names.py found " +
  "through what the run no longer reads (glyph names, installed fonts), for glyphs the text layer cannot name. positions: " +
  "\"<course>/<source>:<page>:<x>:<y>\", a glyph whose key cannot carry its name. A note says where it prints and why.";
const sorted = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
writeIfChanged(GLYPH_KEYS, canonical({ about: out.about, keys: sorted(out.keys), frozen: sorted(out.frozen), positions: sorted(out.positions) },
  { indent: 1, order: (at) => (at.length === 0 ? ["about", "keys", "frozen", "positions"] : undefined) }) + "\n");

// 4. the check: every glyph again, with the table as written
const after: Record<string, Record<string, number>> = {};
for (const c of allCourses()) {
  const n = (after[c] = { pyNamed: 0, same: 0, improved: 0, differs: 0, pyUnresolved: 0, unresolved: 0, nowNamed: 0, textKept: 0, textChanged: 0, unnamedNow: 0 });
  scan(c, namesFrom(votesOf.get(c)!, out), (c, place, key, text, ours, want) => {
    if (typeof want === "string") {
      n.pyNamed++;
      if (ours === want) n.same++;
      else if (want === " " && key !== null && ours !== null) n.improved++;
      else { n.differs++; if (n.differs <= 5) ((report[`differs ${c}`] ??= []) as unknown[]).push({ place, want, ours, text }); }
    } else if (want === null) {
      n.pyUnresolved++;
      if (ours === null) n.unresolved++; else n.nowNamed++;
    } else if (ours === text) n.textKept++;
    else {
      if (ours === null) n.unnamedNow++; else n.textChanged++;
      if (n.textChanged + n.unnamedNow <= 5) ((report[`changed ${c}`] ??= []) as unknown[]).push({ place, text, ours });
    }
  });
}

const summary = { handKeys: Object.keys(old.keys).length, handFound: Object.keys(old.keys).length - missing.length, missing,
  newHandKeys: Object.keys(out.keys).length - frozenHand, frozenHand, frozenKeys, frozenPlaces, positions: Object.keys(out.positions).length,
  before, after };
console.log(JSON.stringify({ ...summary, before: undefined }, null, 1));
if (values.report) fs.writeFileSync(values.report, JSON.stringify({ ...summary, ...report }, null, 1));
