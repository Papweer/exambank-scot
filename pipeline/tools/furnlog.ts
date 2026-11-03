// Every furniture decision of a course's documents, for the before and after of a furniture change (audit
// plan-converter-fixes.md, group F; docs/converter/run_and_tools.md, "furnlog"): each line of a page holding a word
// furniture took, its words, each marked with the reason it took ("Turn/FIXED over/FIXED"), one line a row. The
// documents are measured fresh (measureDoc), never read from the cache, so the log is the code's as it stands.
//   node pipeline/tools/furnlog.ts COURSE… > furn.tsv   (course, document, page, y, x, the marked words)
// Two logs are diffed by their first five columns: a row whose words changed reason, one taken or released.

import { allCourses, loadCourse } from "../core/course.ts";
import { isSpace } from "../core/chars.ts";
import { measureDoc } from "../measures/document.ts";
import { Furn } from "../measures/furn.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";

const NAME = Object.fromEntries(Object.entries(Furn).map(([k, v]) => [v, k])) as Record<number, string>;

function logCourse(id: string): void {
  const course = loadCourse(id), names = buildNames(course), have = new Set(course.sources());
  for (const paper of course.papers()) {
    for (const source of [`${paper}_paper`, `${paper}_ms`, `${paper}_supp`]) {
      if (!have.has(source)) continue;
      const doc = loadDoc(course, source as never, names), fu = measureDoc(doc).furniture;
      for (let p = 0; p < doc.pages; p++) {
        const pg = doc.page(p), g = pg.glyphs, ls = pg.lines(), mark = fu[p]!.glyph, out: string[] = [];
        for (let l = 0; l < ls.n; l++) {
          const words: string[] = [];
          let word = "", why = 0, any = false;
          const end = () => { if (word) words.push(why ? `${word}/${NAME[why]}` : word); word = ""; why = 0; };
          for (let i = ls.start[l]!; i < ls.start[l + 1]!; i++) {
            const k = ls.order[i]!, c = g.c[k]!;
            if (isSpace(c) || c === "\t") { end(); continue; }
            word += c;
            if (mark[k] && !why) { why = mark[k]!; any = true; }
          }
          end();
          if (!any) continue;
          const k0 = ls.order[ls.start[l]!]!;
          out.push(`${id}\t${source}\t${p}\t${g.box[4 * k0 + 1]!.toFixed(1)}\t${g.box[4 * k0]!.toFixed(0)}\t${words.join(" ")}`);
        }
        if (out.length) process.stdout.write(out.join("\n") + "\n");
      }
    }
  }
}

const wanted = process.argv.slice(2);
for (const id of wanted.length ? wanted : allCourses()) logCourse(id);
