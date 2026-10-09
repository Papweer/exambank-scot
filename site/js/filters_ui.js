// The filter sidebar and the active-filter chips, plus the actions that change the filter.
import { S } from "./state.js";
import { esc, uniq } from "./util.js";
import { DEFAULT_FILTER, parseHash, hashFor } from "./filters.js";
import { formula, TEX, LABELS } from "./tex.js";
import { core } from "./core.js";

const topicsOf = unit => Object.keys(S.tax.topics).filter(t => t.startsWith(unit + "."));

export function filtersHtml(f) {
  const chk = (name, value, label, cls = "") =>
    `<label class="chk ${cls}"><input type="checkbox" data-f="${name}" value="${value}" ${f[name].includes(value) ? "checked" : ""}> ${label}</label>`;
  const toggle = (name, values, labels) => `<div class="toggle">${values.map((v, i) =>
    `<button data-tf="${name}" data-v="${v}" class="${f[name].includes(v) ? "on" : ""}">${labels[i]}</button>`).join("")}</div>`;
  const mode = (name, value, options) => `<span class="mode">(<a data-act="filter-mode" data-name="${name}" data-value="${options.find(o => o !== value)}" href="#">${value === options[0] ? options[0] : options[1]}</a>)</span>`;
  const units = Object.entries(S.tax.units).map(([u, name]) => {
    const ts = topicsOf(u), n = ts.filter(t => f.topic.includes(t)).length;
    return `<details ${n ? "open" : ""}><summary><label class="chk inline"><input type="checkbox" data-unit="${u}" ${n === ts.length ? "checked" : ""} ${n && n < ts.length ? "data-indeterminate=1" : ""}> <b>${esc(name)}</b></label></summary>
      ${ts.map(t => chk("topic", t, esc(S.tax.topics[t]), "sub")).join("")}</details>`;
  }).join("");
  return `<div class="filters">
    <h3>Search</h3><input type="search" data-f="q" value="${esc(f.q)}" placeholder="text, e.g. trolley, redshift">
    <h3>Spec status</h3>${toggle("spec", ["yes", "partial", "no"], ["in spec", "partly", "off-spec"])}
    <h3>Units and topics ${mode("tmode", f.tmode, ["any", "primary"])}</h3>${units}
    <h3>Type</h3>${chk("type", "mcq", "Multiple choice")}${chk("type", "written", "Written")}
    <h3>Kind ${mode("kmode", f.kmode, ["dominant", "any"])}</h3>${S.tax.kinds.map(k => chk("kind", k, k)).join("")}
    <h3>Difficulty</h3>${toggle("diff", [1, 2, 3], ["●", "●●", "●●●"])}
    <h3>Written marks</h3><div class="row"><input type="number" data-range="marks" data-i="0" value="${f.marks[0]}" min="0" max="30"> to <input type="number" data-range="marks" data-i="1" value="${f.marks[1]}" min="0" max="30"></div>
    <h3>Paper series</h3>${Object.entries(S.tax.series).map(([s, name]) => chk("series", s, esc(name))).join("")}
    <h3>Years</h3><div class="row"><input type="number" data-range="years" data-i="0" value="${f.years[0]}" min="2007" max="2026"> to <input type="number" data-range="years" data-i="1" value="${f.years[1]}" min="2007" max="2026"></div>
    <h3>Relationships needed ${mode("fmode", f.fmode, ["any", "all"])}</h3>
    <details ${f.formula.length ? "open" : ""}><summary>${f.formula.length ? f.formula.length + " selected" : "choose…"}</summary>
      ${Object.entries(S.tax.formulas).map(([group, codes]) => `<div class="muted small group">${esc(group)}</div>${codes.map(c => chk("formula", c, TEX[c] ? formula(c) : esc(LABELS[c] || c), "sub")).join("")}`).join("")}</details>
    <h3>Skills</h3>${chk("skills", "uncertainty", "Has uncertainty part")}${chk("skills", "experimental", "Experimental / data")}${chk("skills", "open", "Open-ended")}
    <h3>Options</h3>
    <label class="chk"><input type="checkbox" data-flag="collapse" ${f.collapse ? "checked" : ""}> One question per variant family</label>
    <label class="chk"><input type="checkbox" data-flag="nobasket" ${f.nobasket ? "checked" : ""}> Hide questions already in my paper</label>
    <div class="toolbar"><button class="small" data-act="filter-reset">Reset filters</button></div>
  </div>`;
}

/** removable chips summarising the active filter */
export function activeChips(f) {
  const chips = [];
  const add = (k, v, label) => chips.push(`<span class="chip" data-rm="${k}" data-v="${esc(v)}">${esc(label)} ✕</span>`);
  for (const u of Object.keys(S.tax.units)) {
    const ts = topicsOf(u);
    if (ts.length && ts.every(t => f.topic.includes(t))) add("unit", u, S.tax.units[u]);       // a whole unit as one chip
    else ts.filter(t => f.topic.includes(t)).forEach(t => add("topic", t, S.tax.topics[t]));
  }
  f.type.forEach(t => add("type", t, t === "mcq" ? "MCQ" : "written"));
  f.kind.forEach(k => add("kind", k, k));
  f.diff.forEach(d => add("diff", d, "difficulty " + d));
  f.series.forEach(s => add("series", s, S.tax.series[s]));
  f.skills.forEach(s => add("skills", s, s));
  f.formula.forEach(c => add("formula", c, LABELS[c] || c));
  if (f.q) add("q", f.q, `"${f.q}"`);
  if (f.spec.join() !== "yes") add("spec", "", "spec: " + f.spec.join("/"));
  return chips.length ? `<div class="active-filters">${chips.join("")}</div>` : "";
}

/** apply a change to the filter and navigate (keeps practice position parameters) */
export function setFilter(mutate) {
  const { path, params, f } = parseHash();
  mutate(f);
  const extra = {};
  for (const k of ["only", "go"]) if (params.has(k)) extra[k] = params.get(k);
  if (params.has("i")) extra.i = 0;
  const target = path.startsWith("/practice") ? "/practice" : path.startsWith("/build") ? "/build" : "/browse";
  location.hash = hashFor(target, f, extra);
}

export const actions = {
  "filter-reset": () => { location.hash = "#/browse"; },
  "filter-mode": (t, e) => { e.preventDefault(); setFilter(f => f[t.dataset.name] = t.dataset.value); },
};

/** clicks on toggle buttons / chips and changes to inputs inside the sidebar; returns true when handled */
export function onClick(t) {
  if (t.dataset.tf) {
    const k = t.dataset.tf, v = k === "diff" ? Number(t.dataset.v) : t.dataset.v;
    setFilter(f => f[k] = f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]);
    return true;
  }
  if (t.dataset.rm) {
    const k = t.dataset.rm, v = t.dataset.v;
    setFilter(f => {
      if (k === "q") f.q = "";
      else if (k === "spec") f.spec = DEFAULT_FILTER.spec.slice();
      else if (k === "unit") f.topic = f.topic.filter(x => !x.startsWith(v + "."));
      else f[k] = f[k].filter(x => String(x) !== v);
    });
    return true;
  }
  return false;
}
export function onChange(t) {
  if (t.dataset.f) {
    const k = t.dataset.f;
    if (k === "sort") setFilter(f => f.sort = t.value);
    else if (k === "q") setFilter(f => f.q = t.value.trim());
    else setFilter(f => f[k] = t.checked ? uniq([...f[k], t.value]) : f[k].filter(x => x !== t.value));
    return true;
  }
  if (t.dataset.range) { setFilter(f => { f[t.dataset.range] = f[t.dataset.range].slice(); f[t.dataset.range][Number(t.dataset.i)] = Number(t.value); }); return true; }
  if (t.dataset.unit) {   // a unit checkbox selects / clears all its topics
    const ts = topicsOf(t.dataset.unit);
    setFilter(f => f.topic = t.checked ? uniq([...f.topic, ...ts]) : f.topic.filter(x => !ts.includes(x)));
    return true;
  }
  if (t.dataset.flag) { setFilter(f => f[t.dataset.flag] = t.checked); return true; }
  return false;
}
