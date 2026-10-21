// The review page's Glyphs tab: the glyph comparisons tools/glyph_compare.py writes (tools/devsite/glyphs/). For a
// comparison and a style, every character both fonts draw, flagged ones first and the furthest apart first: the
// reference filled (blue), the candidate's outline over it (red), the two side by side, how far apart they are, the
// share of ink only one draws and how often the questions use the character; one past the comparison's limits is
// framed in red. A click, or j / k, shows one large. What the candidate lacks is listed under the grid.
const DIR = "/tools/devsite/glyphs/";
const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pref = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const STYLES = ["Regular", "Bold", "Italic", "BoldItalic"];
const CSS = `
  #glyphs { padding: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; }
  #glyphs .g-bar { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; }
  #glyphs .g-bar label { color: var(--muted); font-size: 13px; }
  #glyphs .g-counts { color: var(--muted); font-size: 13px; }
  #glyphs .g-legend { color: var(--muted); font-size: 12px; margin: 0; }
  #glyphs .g-legend i { display: inline-block; width: 10px; height: 10px; vertical-align: -1px; margin: 0 3px 0 8px; }
  #glyphs .g-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
  #glyphs .g-card { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 6px; cursor: pointer;
                    display: grid; gap: 2px; justify-items: center; font-size: 11px; color: var(--muted); }
  #glyphs .g-card.flag { border: 2px solid var(--bad); }
  #glyphs .g-card.sel { outline: 3px solid var(--focus); outline-offset: 1px; }
  #glyphs .g-card b { color: var(--ink); font-size: 12px; }
  #glyphs .g-pair { display: flex; gap: 4px; }
  #glyphs .g-pair svg { background: #fafafa; border-radius: 4px; }
  #glyphs .g-detail { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 12px;
                      display: flex; flex-wrap: wrap; gap: 16px; align-items: center; }
  #glyphs .g-detail .g-num { display: grid; gap: 4px; font-size: 13px; }
  #glyphs .g-detail .g-num .bad { color: var(--bad); font-weight: 600; }
  #glyphs svg .ref { fill: rgba(11, 99, 206, 0.35); }
  #glyphs svg .cand { fill: none; stroke: #c4170c; stroke-width: 1.1; }
  #glyphs svg .solid { fill: var(--ink); }
  #glyphs svg .base { stroke: #d2d2d7; stroke-width: 0.6; }
  #glyphs svg .adv.r { stroke: rgba(11, 99, 206, 0.6); stroke-width: 0.8; }
  #glyphs svg .adv.c { stroke: rgba(196, 23, 12, 0.6); stroke-width: 0.8; stroke-dasharray: 3 2; }
  #glyphs .g-missing { font-size: 13px; color: var(--muted); }
  #glyphs .g-missing span { font: 20px serif; color: var(--ink); letter-spacing: 4px; }
`;
let index = [], report = null, shown = [], sel = 0, root = null;

const fam = (who, id, style) => `gc-${who}-${id}-${style}`;
function faces(id, rep) {                                 // (each style's two files, a family each: drawn as they are)
  if ($(`gc-faces-${id}`)) return;
  const st = document.createElement("style");
  st.id = `gc-faces-${id}`;
  st.textContent = Object.entries(rep.styles).flatMap(([style, s]) => ["ref", "cand"].map(who =>
    `@font-face { font-family: "${fam(who, id, style)}"; src: url("${DIR}${id}/${s[who]}"); }`)).join("\n");
  document.head.appendChild(st);
}

// a character drawn at 100 user units an em, its origin at (0, 0): overlaid (the reference filled, the candidate's
// outline, the baseline and both advances), or one font alone ("ref" | "cand")
function drawn(r, px, only) {
  const id = $("g-set").value, style = $("g-style").value, c = esc(r.c);
  const text = who => `<text x="0" y="0" font-size="100" font-family="${fam(who, id, style)}" class="${only ? "solid" : who}">${c}</text>`;
  const marks = only ? "" : `<line class="base" x1="-30" x2="150" y1="0" y2="0"/>
    <line class="adv r" x1="0" x2="0" y1="-105" y2="40"/><line class="adv r" x1="${r.adv[0] * 100}" x2="${r.adv[0] * 100}" y1="-105" y2="40"/>
    ${r.adv[1] !== r.adv[0] ? `<line class="adv c" x1="${r.adv[1] * 100}" x2="${r.adv[1] * 100}" y1="-105" y2="40"/>` : ""}`;
  return `<svg viewBox="-30 -110 180 160" width="${px}" height="${px * 160 / 180}">${marks}${only ? text(only) : text("ref") + text("cand")}</svg>`;
}

const pct = v => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
const dist = r => r.dist === null ? "one is blank" : `${r.dist.toFixed(r.dist < 0.01 ? 4 : 3)} em`;
const uses = r => r.used ? `${r.used.toLocaleString()}× in the questions` : "not in the questions";
const code = c => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;

function card(r, i) {
  return `<div class="g-card${r.flag.length ? " flag" : ""}${i === sel ? " sel" : ""}" data-i="${i}" title="${esc(r.c)} ${code(r.c)}: ${dist(r)} apart, ${pct(r.ink)} of the ink differs, ${uses(r)}${r.flag.length ? " — flagged: " + r.flag.join(", ") : ""}">
    ${drawn(r, 132)}<div class="g-pair">${drawn(r, 64, "ref")}${drawn(r, 64, "cand")}</div>
    <span><b>${esc(r.c)}</b> ${code(r.c)} · ${dist(r)}</span><span>ink ${pct(r.ink)} · ${r.used ? r.used.toLocaleString() + "×" : "unused"}</span></div>`;
}

function detail() {
  const r = shown[sel], el = $("g-detail");
  if (!r) { el.hidden = true; return; }
  el.hidden = false;
  const lim = report.limits, bad = k => r.flag.includes(k) ? ' class="bad"' : "";
  el.innerHTML = `${drawn(r, 360)}<div><div class="g-pair">${drawn(r, 170, "ref")}${drawn(r, 170, "cand")}</div>
      <div class="g-pair" style="justify-content:space-around;font-size:12px;color:var(--muted)"><span>${esc(report.ref)}</span><span>${esc(report.cand)}</span></div></div>
    <div class="g-num"><b style="font-size:28px">${esc(r.c)}</b><span>${code(r.c)}</span>
      <span${bad("dist")}>${dist(r)} apart (flagged past ${lim.dist} em)</span>
      <span${bad("ink")}>${pct(r.ink)} of the ink drawn by one only (past ${pct(lim.ink)})</span>
      <span${bad("adv")}>advance ${r.adv[0]} em / ${r.adv[1]} em</span><span>${uses(r)}</span></div>`;
}

function grid() {
  const show = $("g-show").value, order = $("g-order").value, s = report.styles[$("g-style").value];
  const rows = s ? s.chars : [];
  shown = rows.filter(r => show === "all" || (show === "used" ? r.used : r.flag.length && (show === "flag" || r.used)));
  if (order === "used") shown = [...shown].sort((a, b) => b.used - a.used || (b.dist ?? 9) - (a.dist ?? 9));
  sel = Math.min(sel, Math.max(0, shown.length - 1));
  const flagged = rows.filter(r => r.flag.length);
  $("g-counts").textContent = `${rows.length} compared · ${flagged.length} flagged (${flagged.filter(r => r.used).length} used in the questions) · ${shown.length} shown`;
  $("g-grid").innerHTML = shown.map(card).join("") || `<p class="note">Nothing to show.</p>`;
  $("g-missing").innerHTML = s && s.missing ? `${[...s.missing].length} characters the candidate lacks (${s.missing_used.toLocaleString()} uses in the questions): <span>${esc(s.missing)}</span>` : "";
  detail();
}

function select(i) {
  if (!shown.length) return;
  sel = Math.max(0, Math.min(shown.length - 1, i));
  for (const c of $("g-grid").querySelectorAll(".g-card")) c.classList.toggle("sel", +c.dataset.i === sel);
  $("g-grid").querySelector(".g-card.sel")?.scrollIntoView({ block: "nearest" });
  detail();
}

async function loadSet() {
  const id = $("g-set").value;
  pref("glyphs-set", id);
  report = await fetch(`${DIR}${id}/report.json`).then(r => r.json());
  faces(id, report);
  const styles = STYLES.filter(s => report.styles[s]), want = pref("glyphs-style");
  $("g-style").innerHTML = styles.map(s => `<option${s === want ? " selected" : ""}>${s}</option>`).join("");
  $("g-legend").innerHTML = `${esc(report.title)}: <i style="background:rgba(11,99,206,.35)"></i>${esc(report.ref)} filled
    <i style="border:1.5px solid #c4170c"></i>${esc(report.cand)} outlined; the lines: the baseline and each advance
    (${esc(report.cand)}'s dashed where it differs). Drawn by your browser from the two font files; measured at ${report.px} px an em.`;
  sel = 0;
  grid();
}

export async function showGlyphs(el) {
  if (root) return;
  root = el;
  const st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);
  index = await fetch(DIR + "index.json").then(r => r.ok ? r.json() : [], () => []);
  if (!index.length) {
    root.innerHTML = `<p class="note">No comparisons yet: run <code>.venv/bin/python tools/glyph_compare.py</code>.</p>`;
    return;
  }
  const want = pref("glyphs-set");
  root.innerHTML = `<div class="g-bar">
      <label>Comparison <select id="g-set">${index.map(e => `<option value="${e.id}"${e.id === want ? " selected" : ""}>${esc(e.title)}</option>`).join("")}</select></label>
      <label>Style <select id="g-style"></select></label>
      <label>Show <select id="g-show"><option value="flag">flagged</option><option value="flagused">flagged, used in the questions</option><option value="used">used in the questions</option><option value="all">all</option></select></label>
      <label>Order <select id="g-order"><option value="used">most used first</option><option value="dist">flagged, then furthest apart</option></select></label>
      <span class="g-counts" id="g-counts"></span></div>
    <p class="g-legend" id="g-legend"></p><div class="g-detail" id="g-detail" hidden></div>
    <div class="g-grid" id="g-grid"></div><p class="g-missing" id="g-missing"></p>`;
  $("g-set").onchange = loadSet;
  $("g-style").onchange = () => { pref("glyphs-style", $("g-style").value); sel = 0; grid(); };
  for (const k of ["g-show", "g-order"]) {                // (as last chosen)
    if (pref(k)) $(k).value = pref(k);
    $(k).onchange = () => { pref(k, $(k).value); sel = 0; grid(); };
  }
  $("g-grid").onclick = e => { const c = e.target.closest(".g-card"); if (c) select(+c.dataset.i); };
  document.addEventListener("keydown", e => {
    if (!document.body.classList.contains("glyphs") || e.target.tagName === "SELECT" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "j" || e.key === "ArrowRight") { select(sel + 1); e.preventDefault(); }
    else if (e.key === "k" || e.key === "ArrowLeft") { select(sel - 1); e.preventDefault(); }
  });
  await loadSet();
}
