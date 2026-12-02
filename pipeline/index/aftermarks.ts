// What a paper answered in a booklet prints after a mark (docs/converter/2_index.md, "After a mark"): it leaves no space
// to end a part, so a block printed past a part's last mark belongs to what comes next.
//   byMarks(course): whether a course's parts end at their marks
//   pastMark(ix, regions, column, up, own) -> { keep, rest }: the regions up to and past that block's top, or null (up:
//     what leads into them, a parent part's; own: their question's number, whose numbered material stays with it)

import { strip } from "../core/chars.ts";
import { centreAt } from "../core/geom.ts";
import type { Course } from "../core/course.ts";
import { empty, linesOf, wordsIn, type IxDoc } from "./doc.ts";
import { paperMarks, type MarksColumn } from "./marks.ts";
import type { Region } from "./questions.ts";

const BLOCK_GAP = 6;                // pt: a line this far under the one before starts a block; less runs on from it (a mark set
                                    // against its text's first line, its sentence going on under it)
const OWN = /\b(?:following|below)\b|:$/i;   // (the part's words sending the reader to it: "Define the following terms.  3", bullets under)
const TOLD = /^(?:You\s+(?:should|must|may)\b|Use\b|Refer\b|Choose\b|In\s+your\b|[([])/;   // (an instruction under its mark, the part's: "(Compare the sources …)")
const NAMED = /^(?:Diagram|Figure|Table|Graph|Chart|Map|Extract|Exhibit)s?\b/;   // (material by its title: N5 Geography's "Diagram Q14B", text alone at times)
const NUMBERED = /^(?:Diagram|Figure|Table|Graph|Chart|Map|Extract|Exhibit)s?\s+Q(\p{Nd}{1,2})[A-Z]?\b/u;   // (a title numbering its question: "Map Q1A")
const FIGURE = 24;                  // pt: a drawn block at least this tall; less is a formula's bar or a rule under its line

/** a band's own drawing or picture */
function drawn(ix: IxDoc, x: Region): boolean {
  const pg = ix.doc.page(x.page), fu = ix.measures.furniture[x.page]!;
  for (let i = 0; i < pg.pictures.n; i++) if (centreAt(pg.pictures.box, i, x.rect)) return true;
  for (let d = 0; d < pg.drawings.n; d++) if (!fu.drawing[d] && centreAt(pg.drawings.box, d, x.rect)) return true;
  return false;
}

/** a booklet course with no ruled space to end a part, and no formulas: a formula's bars and working under a mark would
 *  read as a block */
export const byMarks = (course: Pick<Course, "config">) => course.config.answers === "booklet" && course.config.answer_space !== "ruled" && course.config.formulas === false;

export function pastMark(ix: IxDoc, regions: readonly Region[], column: MarksColumn, up: readonly Region[] = [], own?: number): { keep: Region[]; rest: Region[] } | null {
  const mark = paperMarks(ix, regions, column).at(-1), mid = mark ? (mark.word.box[1] + mark.word.box[3]) / 2 : 0;
  const ri = mark ? regions.findIndex((r) => r.page === mark.page && r.rect[1] <= mid && mid <= r.rect[3]) : -1;
  if (ri < 0) return null;
  const r = regions[ri]!, page = ix.page(r.page);
  let foot = mark!.word.box[3];
  for (const l of linesOf(page)) {
    const ws = l.words.filter((w) => !w.furn && strip(w.text));
    if (!ws.length || Math.min(...ws.map((w) => w.box[3])) <= foot || l.y > r.rect[3]) continue;
    if (Math.min(...ws.map((w) => w.box[1])) - foot >= BLOCK_GAP && !TOLD.test(strip(ws.map((w) => w.text).join(" ")))) break;
    foot = Math.max(foot, ...ws.map((w) => w.box[3]));
  }
  const rest = [{ page: r.page, rect: [r.rect[0], foot + 1, r.rect[2], r.rect[3]] as Region["rect"] }, ...regions.slice(ri + 1)]
    .filter((x) => x.rect[3] - x.rect[1] > 3 && !empty(ix, x.page, x.rect));
  if (!rest.length) return null;
  const text = (xs: readonly Region[]) => xs.flatMap((x) => wordsIn(ix.page(x.page), x.rect).map((w) => w.text)).join(" ").trim();
  if (!NAMED.test(text(rest)) && !rest.some((x) => x.rect[3] - x.rect[1] >= FIGURE && drawn(ix, x))) return null;   // (an instruction under its part's mark stays: "You should …", "(Compare the sources …)", "OR")
  if (own !== undefined && Number(NUMBERED.exec(text(rest))?.[1]) === own) return null;   // (material its title numbers the question's own,
                                                    // printed after its last mark, stays: Higher Geography 2016's "Map Q1A")
  const said = [...regions.slice(0, ri), { page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], foot + 1] as Region["rect"] }];
  if (OWN.test(text(said)) || OWN.test(text(up))) return null;
  const top = rest[0]!.page === r.page ? rest[0]!.rect[1] : null;
  return { keep: [...regions.slice(0, ri), ...(top === null ? [r] : [{ page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], top] as Region["rect"] }])], rest };
}
