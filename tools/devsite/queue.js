// The review page's model, without the DOM (docs/converter/6_checks.md, "The review page"): the course on show, where
// each of its sides stands, and the list the filters leave.

export const SIDES = { paper: "Paper", ms: "Scheme", labels: "Labels" };
export const CHANGED = "changed since your verdict";            // (the reason the server puts first: pipeline/tools/serve.ts)

/** what a side's state means, for the list's dots */
export const STATES = { open: "not yet judged", cleared: "cleared: the checks and the comparison found nothing", ok: "OK", wrong: "Wrong", changed: CHANGED };
export const STATUSES = { look: "To look at", "": "All", none: "No verdict", changed: "Changed", ok: "OK", wrong: "Wrong" };
export const CHECKS = { "": "Any", malformed: "Malformed", fail: "Failing" };
export const DOUBTS = { "": "Any", unsure: "The model unsure", reports: "Challenging, unlike the reports", none: "No labels yet" };

/** the course on show: its review list, its verdicts, and the site's labels with what explains them */
export const course = { id: "", items: [], verdicts: {}, index: {}, answers: {}, reports: {}, tax: {}, series: [] };

export const key = (it, s) => `${it.id}:${s}`;
export const natural = id => id.replace(/\d+/g, d => d.padStart(4, "0"));
export const verdictOf = (it, s) => course.verdicts[key(it, s)];
/** the note a side's box opens with: its verdict's, none where the side changed since (the earlier note judged what showed
 *  before: question.js shows it greyed, and a new verdict does not carry it) */
export const noteOf = (it, s) => (it.todo[s]?.verdict === "changed" ? "" : verdictOf(it, s)?.note ?? "");
export const sidesOf = it => Object.keys(SIDES).filter(s => (s === "labels" ? course.index[it.id] : it.todo[s]));   // (multiple choice: no scheme)
export const labelOf = it => course.index[it.id]?.source?.label ?? it.id.replace(/_/g, " ");
/** the paper and section a question is in, and its number within them */
export const groupOf = it => labelOf(it).replace(/ q\w+$/i, "");
export const numberOf = it => `Q${it.id.match(/_q(\w+)$/)?.[1] ?? it.id}`;

const year = it => +it.paper.match(/_(\d{4})_/)[1];
const seriesOf = it => course.series.find(s => it.paper.startsWith(`${s.folder}_`) && year(it) >= (s.from ?? 0) && year(it) <= (s.to ?? 9999));

/** where a side stands: changed (its verdict judged what it showed before), ok, wrong, cleared (matched the original
 *  and nothing found broken) or open. A labels side is open until judged: nothing clears it. */
export function stateOf(it, s) {
  const t = it.todo[s];
  if (t?.verdict === "changed") return "changed";
  return verdictOf(it, s)?.status || (t && !t.why.length && !t.malformed?.length ? "cleared" : "open");
}

const toLook = state => state === "open" || state === "changed";
export const malformed = (it, s) => it.todo[s]?.malformed?.length > 0;

/** where the course's conversion stands: its paper and scheme sides, each in one state, and how many of those still
 *  to look at are malformed (the server's tally, pipeline/tools/serve.ts, for the course list) */
export function tally() {
  const t = { sides: 0, ok: 0, wrong: 0, cleared: 0, open: 0, changed: 0, malformed: 0 };
  for (const it of course.items) for (const s of sidesOf(it)) {
    if (s === "labels") continue;
    const state = stateOf(it, s);
    t.sides++; t[state]++;
    if (toLook(state) && malformed(it, s)) t.malformed++;
  }
  return t;
}

/** each marked part with its labels (a multiple-choice question, or a written one not split, is one part "q") */
export function marked(e) {
  if (e.type === "mcq" || !e.parts.length) {
    const rest = (e.topics || []).slice(1);
    const secondary_topics = rest.filter(t => !t.startsWith("SKILLS."));
    const skills = rest.filter(t => t.startsWith("SKILLS."));
    return [{ label: "q", marks: e.marks, topic: e.topics[0], ...(secondary_topics.length ? { secondary_topics } : {}), skills, kind: e.kind, formulas: e.formulas,
              routine: e.routine, challenging: e.challenging, depends_on: [], given: null }];
  }
  return e.parts.filter(p => p.marks != null);
}

/** the reports' results say under half managed it, in most of their years */
export const reportHard = rs => rs.filter(r => r.band === "some" || r.band === "a few").length * 2 > rs.length;

const parts = it => marked(course.index[it.id]);
const DOUBTED = {
  none: it => !course.index[it.id] || parts(it).some(p => !p.topic),
  unsure: it => course.index[it.id] && parts(it).some(p => {
    const a = course.answers[`${it.id}:${p.label}`];
    return a && (a.sure === false || a.challenging_sure === false);
  }),
  reports: it => course.index[it.id] && parts(it).some(p => {
    const rs = course.reports[`${it.id}:${p.label}`];
    return rs && p.challenging != null && reportHard(rs) !== p.challenging;
  }),
};

// Labels are judged apart from the conversion: they are in a list only when asked for by side, or by a verdict given.
function wanted(it, s, f) {
  if (f.side ? s !== f.side : s === "labels" && f.status !== "ok" && f.status !== "wrong") return false;
  if (f.checks === "malformed" && !malformed(it, s)) return false;
  if (f.checks === "fail" && !it.todo[s]?.why.length) return false;
  if (f.doubt && !(s === "labels" && DOUBTED[f.doubt](it))) return false;
  const state = stateOf(it, s), status = verdictOf(it, s)?.status;
  return !f.status || (f.status === "look" ? toLook(state) : f.status === "none" ? !status : f.status === "changed" ? state === "changed" : status === f.status);
}

/** the list's entries under filters f: a question each (s null) or, filtered by side, status or checks, each side of
 *  one that matches (s its side). `kept`: sides listed whatever they match (those judged or opened since the filters
 *  last changed: the list does not shift under you, and a verdict can be taken back). */
export function entries(f, kept) {
  const bySide = f.status || f.checks || f.side || f.doubt, words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean), out = [];
  for (const it of course.items) {
    if (f.series && seriesOf(it)?.id !== f.series) continue;
    if (f.reset && !it.reset?.paper && !it.reset?.ms) continue;
    if (words.length) {
      const text = `${it.id} ${labelOf(it)}`.toLowerCase();
      if (!words.every(w => text.includes(w))) continue;
    }
    if (!bySide) out.push({ it, s: null });
    else if (f.doubt === "none" && !course.index[it.id]) { if (!f.status && !f.checks) out.push({ it, s: null }); }   // (no labels side at all)
    else for (const s of sidesOf(it)) if (wanted(it, s, f) || kept.has(key(it, s))) out.push({ it, s });
  }
  return out;
}
