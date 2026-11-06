// A question's marking scheme drawn as its paper prints it
// (docs/site/rendering.md, "Marking schemes drawn as printed (scheme.js)"; docs/format.md, "Marking schemes"): the
// header row printed over its first piece (`ms_head`: its titles, shading and rules), then each marking piece in part
// order, stacked; each piece a frame as printed (the scheme's tables with their rules, texts, the rules no table draws,
// label and marks slots). Nothing is built here: every subject's columns, titles and lines are its data. Slots are
// filled as drawn: the question number in the first piece's number slot only (a scheme repeats it on a continuation
// page), part labels from their parts (or relabelled: a built paper's), a lone max mark from the piece's `marks`.
//   filled(frame, marks, labels, state, parts) -> the frame with its slots' `_fill` as the scheme shows them (the
//     comparison's page and its slots check use it too)
//   numberIn(form, n) -> a number slot's text in its printed form (a paper's too: ui.js fillSlots)
//   numberRun(o, s) -> a number slot's run, s in its printed weight, face and size (a paper's too)
//   renderScheme(q, opts) -> HTMLElement | null   (q: a question file; opts as renderPiece's, and for a built paper:
//     num, the number shown (default the paper's own, "3."; "" for none); keep(key), the pieces drawn (default all);
//     labels, part label -> the label shown (parts relabelled); header, the header row (default true))
import { renderPiece } from "./piece.js";

// a question's marking pieces that print (something in them, or a mark), in its parts' order (keep: those kept); a
// part merged with another (`same`: their content crosses their border) is drawn by the piece holding it
export function schemeRows(q, keep = null) {
  const pieces = q.ms || {}, order = ["q", ...(q.parts || []).map(p => p.label)];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  const out = new Set();
  for (const k of Object.keys(pieces)) {
    if (keep && !keep(k)) continue;
    const key = pieces[k]?.same ?? k, p = pieces[key];
    if (p && (p.objects?.length || p.marks)) out.add(key);
  }
  return [...out].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
}

// a number in its slot's printed form, where words or a code stand with it: "#" the number ("Question #": "Question
// 14"), a run of them the number padded with zeros to its length (old Higher Mathematics 2007-09's paper.question
// codes, "1.##": "1.06")
export function numberIn(form, n) {
  return form.replace(/#+/, h => String(n).padStart(h.length, "0"));
}

// a number slot's run: bold unless its print was not (`b: 0`), in its printed face and size where they differ from its
// text's (`font`, `size`, as a run's: old Higher Geography 2010-12's serif "Question 2:", old Higher Mathematics
// 2007-09's larger codes); a label slot's italic is its `i`
export function numberRun(o, s) {
  return { s, b: o.b ?? 1, ...(o.font && { font: o.font }), ...(o.size && { size: o.size }) };
}

// a frame with its slots filled for drawing (state.num: the number still to show, bold, taken by the first number slot;
// labels in the house form, "(ii)"); a marks slot shows the frame's mark, or where the frame has none (a part marked by
// its parts one by one) its own part's (parts: label -> marks)
export function filled(frame, marks, labels, state, parts = null) {
  const walk = objs => objs.map(o => {
    if (o.t === "slot") {
      let run = null;
      if (o.k === "num" && state.num) {        // (its printed form where words or a code stand with it: "Question 14", "1.06")
        run = numberRun(o, o.form ? numberIn(o.form, state.num.replace(/\.$/, "")) : state.num);
        state.num = "";
      }
      else if (o.k === "label" && o.part) run = { s: `(${String(labels?.[o.part] ?? o.part).split(".").pop()})`, ...(o.i && { i: 1 }) };   // (italic where its letter printed so)
      else if (o.k === "marks") {
        const m = marks != null && marks !== "" ? marks : o.part ? parts?.[o.part] : null;
        if (m != null && m !== "") run = { s: String(m), b: 1 };
      }
      return run ? { ...o, _fill: run } : { ...o, _fill: null };
    }
    const out = { ...o };
    if (o.children) out.children = walk(o.children);
    if (o.cells) out.cells = o.cells.map(c => ({ ...c, children: walk(c.children || []) }));
    return out;
  });
  return { ...frame, objects: walk(frame.objects || []) };
}

// (a question of yours made new has no paper: its number 1, as drawQuestion's)
export function renderScheme(q, opts = {}) {
  const { num = `${q.source?.q ?? 1}.`, keep = null, labels = null, header = true, ...pieceOpts } = opts;
  const keys = schemeRows(q, keep);
  if (!keys.length) return null;
  const style = q.ms_style;
  const el = document.createElement("div");
  el.className = "scheme";
  const state = { num }, parts = Object.fromEntries((q.parts || []).map(p => [p.label, p.marks]));
  const frames = [...(header && q.ms_head ? [["head", q.ms_head, null]] : []), ...keys.map(k => [k, q.ms[k], q.ms[k].marks])];
  const left = Math.min(0, ...frames.map(([, f]) => f.x0 || 0));   // (the frames' origins in line: a frame printing
  let y = 0, width = 0;                                             // left of its rule reaches further left)
  for (const [key, frame, marks] of frames) {
    const p = renderPiece(filled(frame, marks, labels, state, parts), style, { ...pieceOpts, fill: true });
    Object.assign(p.style, { position: "absolute", left: `${Math.min(0, frame.x0 || 0) - left}px`, top: `${y}px`, background: "transparent" });
    p.dataset.piece = key;                                  // (what the review page marks in)
    el.appendChild(p);
    y += p.frameHeight;
    width = Math.max(width, frame.w - left);
  }
  Object.assign(el.style, { position: "relative", width: `${width}px`, height: `${y}px`, background: "#fff" });
  return el;
}
