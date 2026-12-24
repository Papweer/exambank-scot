// The review page's Pages tab: a paper's or a scheme's printed pages with every region the index holds drawn over them
// (pipeline/tools/regions.ts): a colour a question, each region labelled with its part, the text in no region boxed red.
// It opens at the paper and side of the question on show.
import { $, esc, json, report } from "./util.js";

const SIDES = { paper: "Paper", ms: "Scheme" };
const options = (names, at) => names.map(([v, name]) => `<option value="${v}"${v === at ? " selected" : ""}>${esc(name)}</option>`).join("");

export async function showPages(root, course, question, side) {
  let papers;
  try { papers = await json(`/api/pages/${course}`); } catch (e) { report(e.message); return; }
  root.innerHTML = `<div class="o-bar"><label>Paper <select id="p-paper">${options(papers.map(p => [p, p.replace("_", " ")]), question?.replace(/_p\d+_q\d+$/, ""))}</select></label>
    <label>Side <select id="p-side">${options(Object.entries(SIDES), side)}</select></label><span>Red: text in no region</span></div><div id="p-pages"></div>`;
  const show = async () => {
    const at = `/api/pages/${course}/${$("p-paper").value}/${$("p-side").value}`, sizes = await json(at, []);
    if (!at.endsWith(`/${$("p-paper").value}/${$("p-side").value}`)) return;
    const asked = Date.now();
    $("p-pages").innerHTML = sizes.map(([w, h], k) => `<img class="p-page" loading="lazy" width="${Math.round(w * 1.5)}" height="${Math.round(h * 1.5)}" src="${at}/${k}?${asked}" alt="Page ${k + 1}">`).join("") || "No pages.";
  };
  for (const id of ["p-paper", "p-side"]) $(id).onchange = e => { e.target.blur(); show(); };
  await show();
}
