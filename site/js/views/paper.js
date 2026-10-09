// Paper view (the assembled paper as pages, with the marking scheme beside them on request), the Share and Export
// dialogs, and the saved-papers list.
import { S, loadPapers, savePapers, replaceBasket, topicName } from "../state.js";
import { $, esc, sum, download } from "../util.js";
import { DEFAULT_FILTER, parseHash, hashFor } from "../filters.js";
import { itemMarks, paperJson, paperFromJson, normalisePaper, marksByTopic } from "../papermodel.js";
import { paperBlocks, msColumnHtml, twoBooklets } from "../blocks.js";
import { pagesHtml } from "../pages.js";
import { zoomControl, bookletTabs } from "./builder.js";
import { openModal, closeModal } from "../modal.js";
import { exportPaperPdf, exportMarkingSchemePdf } from "../pdf.js";
import { core } from "../core.js";

/** the paper to show: a saved one (?id=) or the basket */
function paperFromParams(params) {
  const id = params.get("id");
  if (id) { const p = loadPapers().find(p => p.id === id); if (p) return p; }
  return S.basket;
}
const sameParams = (params, extra) => hashFor("/paper", DEFAULT_FILTER, { id: params.get("id"), ms: params.get("ms"), ...extra });
const sectionMarks = (paper, type) => sum(paper.items.filter(it => S.byId[it.id]?.type === type), it => itemMarks(S.byId[it.id], it));

/** the marks-by-topic table (share dialog) */
const marksTableHtml = paper => `<table class="plain"><tr><th>Topic</th><th>Marks</th></tr>${marksByTopic(paper).sort((a, b) => b.marks - a.marks)
  .map(t => `<tr><td>${esc(topicName(t.topic))}</td><td>${t.marks}</td></tr>`).join("")}</table>`;

export function viewPaper(params) {
  const paper = paperFromParams(params);
  const items = paper.items.filter(it => S.byId[it.id]);
  if (!items.length) return `<div class="paper"><p>This paper is empty. <a href="#/build">Open the builder</a>.</p></div>`;
  const layout = paper.layout;
  const showMs = params.get("ms") === "1";
  const msLink = label => `<a class="btn ${showMs ? "" : "primary"}" href="${sameParams(params, { ms: showMs ? "0" : "1" })}">${label}</a>`;
  return `<div class="paper">
    <div class="sticky-tools toolbar"><a class="btn" href="#/build">← Builder</a>
      ${zoomControl()}${bookletTabs(paper, layout)}<span class="grow"></span>
      ${msLink(showMs ? "Hide marking scheme" : "Show marking scheme")}
      <button data-act="share-dialog">Share</button><button data-act="export-dialog">Export</button></div>
    ${pagesHtml(paperBlocks({ ...paper, layout }, layout))}
    ${showMs ? msColumnHtml({ ...paper, layout }, layout) : ""}
  </div>`;
}

export function viewPapers() {
  const papers = loadPapers();
  return `<div class="narrow"><h2>Saved papers</h2>
    <div class="toolbar"><label class="btn">Import paper.json <input type="file" data-act="paper-import" accept="application/json" hidden></label></div>
    ${papers.length ? `<table class="plain"><tr><th>Title</th><th>Questions</th><th>Marks</th><th>Saved</th><th></th></tr>${papers.map(p => `<tr><td>${esc(p.title)}</td><td>${p.items.length}</td><td>${sectionMarks(p, "mcq") + sectionMarks(p, "written")}</td><td>${new Date(p.created).toLocaleString()}</td>
      <td><a class="btn small" href="#/paper?id=${p.id}">Open</a> <button class="small" data-act="paper-load" data-id="${p.id}">Load into builder</button> <button class="small" data-act="paper-export" data-id="${p.id}">paper.json</button> <button class="small" data-act="paper-delete" data-id="${p.id}">Delete</button></td></tr>`).join("")}</table>`
      : `<p class="muted">No saved papers yet. Build one and press Save.</p>`}</div>`;
}

// ---- dialogs
const currentPaper = () => paperFromParams(parseHash().params);

function shareDialog() {
  const paper = currentPaper();
  openModal(`<h3>Share "${esc(paper.title)}"</h3>
    <p>The paper file keeps everything: questions and parts, layout, answer spaces and page breaks. Whoever receives it imports it on the <a href="#/papers">Saved papers</a> page.</p>
    <div class="toolbar"><button class="primary" data-act="paper-download">Download paper.json</button></div>
    <h4 class="section-h">Marks by topic</h4>${marksTableHtml(paper)}`);
}
function exportDialog() {
  const paper = currentPaper();
  const l = paper.layout;
  openModal(`<h3>Export "${esc(paper.title)}"</h3>
    <p>The PDF reproduces the pages as shown${l.answerSpace ? " (with answer space)" : ""}${l.cover ? ", with a cover" : ", no cover"}${l.dataSheet ? ", the data sheet" : ""}${l.relationshipsSheet ? ", the relationships sheet" : ""}.</p>
    <div class="toolbar">${twoBooklets(paper, l)
      ? `<button class="primary" data-act="pdf-paper" data-booklet="1">PDF - Paper 1</button><button class="primary" data-act="pdf-paper" data-booklet="2">PDF - Paper 2</button>`
      : `<button class="primary" data-act="pdf-paper">PDF - question paper</button>`}<button class="primary" data-act="pdf-ms">PDF - marking scheme</button><button data-act="print">Print</button></div>
    <p class="muted small">Print sends the same pages to the browser's print dialog (choose "Save as PDF" there for a PDF with selectable text). The marking-scheme PDF has the Section 1 answer key and the SQA marking instructions for each written question or part, renumbered to match the paper.</p>`);
}

async function exportPdf(t, markingScheme) {
  const paper = currentPaper();
  const layout = paper.layout, booklet = t.dataset.booklet || null;
  const original = t.textContent;
  t.disabled = true; t.textContent = "Building…";
  try {
    const bytes = await (markingScheme ? exportMarkingSchemePdf({ ...paper, layout }, S) : exportPaperPdf({ ...paper, layout }, S, $(".pages"), booklet));
    download(`${paper.title}${markingScheme ? " - marking scheme" : booklet ? ` - Paper ${booklet}` : ""}.pdf`, bytes, "application/pdf");
    t.textContent = "Downloaded ✓";
  } catch (err) {
    t.textContent = original;
    alert("PDF export failed: " + err);
  } finally {
    t.disabled = false;
  }
}

export const actions = {
  "share-dialog": shareDialog,
  "export-dialog": exportDialog,
  "pdf-paper": t => exportPdf(t, false),
  "pdf-ms": t => exportPdf(t, true),
  "print": () => { closeModal(); window.print(); },
  "paper-download": () => { const p = currentPaper(); download(`${p.title}.paper.json`, paperJson(p), "application/json"); },
  "paper-load": t => { const p = loadPapers().find(p => p.id === t.dataset.id); if (p) { replaceBasket(p); location.hash = "#/build"; } },
  "paper-delete": t => { savePapers(loadPapers().filter(p => p.id !== t.dataset.id)); core.render(); },
  "paper-export": t => { const p = loadPapers().find(p => p.id === t.dataset.id); download(`${p.title}.paper.json`, paperJson(p), "application/json"); },
};

export function onChange(t) {
  if (t.dataset.act !== "paper-import") return false;
  const file = t.files[0];
  if (file) file.text().then(txt => {
    const p = paperFromJson(txt);
    const papers = loadPapers();
    papers.unshift(normalisePaper({ ...p, title: p.title || "Imported", id: Date.now().toString(36), created: Date.now() }));
    savePapers(papers);
    core.render();
  }).catch(err => alert("Could not import: " + err));
  return true;
}
