// Static-ish pages: the variant families list and About.
import { S, unitOf } from "../state.js";
import { esc, sum } from "../util.js";
import { variantsHtml } from "../render.js";

export function viewFamilies() {
  const byUnit = {};
  for (const fam of S.fam) (byUnit[unitOf(S.byId[fam.members[0]])] ||= []).push(fam);
  return `<div class="famlist"><h2>Variant families</h2>
    <p class="muted">Questions that are the same question with different numbers or wording. Identical repeats were merged before export and are listed on each question as "+N identical". Only one member of a family appears in a generated paper.</p>
    ${Object.entries(byUnit).map(([u, fams]) => `<h3>${esc(S.tax.units[u] || u)}</h3>${fams.map(fam =>
      `<div class="fam"><h4>${esc(fam.label)} <span class="muted">(${fam.members.length})</span></h4>${variantsHtml(S.byId[fam.members[0]], null)}</div>`).join("")}`).join("")}</div>`;
}

export function viewAbout() {
  return `<div class="narrow"><h2>About</h2>
  <p>${S.q.length} distinct questions from SQA Higher Physics past papers 2007-2026 (old Higher, Revised Higher, CfE Higher and the current Higher), with their SQA marking instructions. ${sum(S.q, q => q.also_in.length)} identical re-used questions were merged; ${S.fam.length} families of near-identical variants are grouped.</p>
  <p>Each question is tagged with unit and topics (current course specification), kind (recall, one-step formula, basic graph, multi-step calculation, explanation, experimental, open-ended), difficulty 1-3, the relationships it needs and whether it is still in the current course. Off-spec content (density, pressure, gas laws, op-amps, Wheatstone bridge, dosimetry, lasers) is hidden unless you change the spec filter.</p>
  <p><b>Practice</b> steps through the filtered questions one at a time, trimming written questions to the matching parts, with the marking scheme hidden until you ask for it. <b>Paper builder</b> assembles a full paper; the <b>paper view</b> shows it with the marking scheme beside each question and exports both as PDF.</p>
  <p>Questions are vector crops of the original papers with their own fonts, scaled to a common text size (use A−/A+ in the header to change it).</p>
  <p class="muted">Old Higher and Revised Higher marking schemes award half marks and show "Inner/Outer" totals; apply current SQA marking principles where they differ.</p></div>`;
}
