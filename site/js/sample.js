// Stand-ins for what the bank does not have yet, so the pages can be used: until papers are kept for real, saved
// papers and starred questions, all made from the course's questions. Everything here goes when the real
// data comes.

const sampleNewest = test => C.entries.filter(e => e.in_spec !== "no" && test(e)).sort((a, b) => year(b) - year(a) || a.source.paper.localeCompare(b.source.paper) || a.source.q - b.source.q);
const sampleUnits = () => C.units.filter(u => !u.off);
// three saved papers: a prelim's Section 1, a homework on the first unit, a starter on the last
function sampleSaved() {
  const on = sampleUnits(), first = on[0], last = on[on.length - 1], day = 864e5;
  return [
    calcCourse() ? { title: "Prelim, Paper 1", days: 7, ids: sampleNewest(e => sectionOf(e) === "noncalc").slice(0, 6) }
      : namedSections() ? { title: "Prelim, Section 1", days: 7, ids: sampleNewest(e => sectionOf(e) === courseSections()[0][0]).slice(0, 6) }
      : sectioned() ? { title: "Prelim, Section 1", days: 7, ids: sampleNewest(e => e.type === "mcq").slice(0, 25) }
      : { title: "Prelim", days: 7, ids: sampleNewest(e => e.type === "written").slice(0, 6) },
    { title: `${first?.name || C.subject} homework`, days: 14, ids: sampleNewest(e => e.type === "written" && e.unit === first?.id).slice(0, 4) },
    { title: `${last?.short || C.subject} starter`, days: 18, ids: sampleNewest(e => e.unit === last?.id).slice(0, 3) },
  ].map(p => ({ title: p.title, at: Date.now() - p.days * day, ids: p.ids.map(e => e.id) }));
}
const sampleStarred = () => { const pool = sampleNewest(e => e.type === "written"); return [pool[1], pool[10]].filter(Boolean).map(e => e.id); };
