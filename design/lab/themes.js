// Colours (round 7): every scheme is a palette, Catppuccin's way: twelve neutrals from the page to the text (Base, Mantle,
// Crust, Surface 0-2, Overlay 0-2, Subtext 0-1, Text), an accent and what goes on it, the status and unit colours and the
// text cursor. The stylesheets name the palette (structure.css says which part takes which), as the user set the parts in
// Catppuccin Mocha (2026-10-16), so every scheme colours the site the same way. Catppuccin Latte and Mocha are their own
// palettes; every other scheme gives its page, text and accent (a light one its panels too, as Mantle), and the rest of
// its neutrals are worked out as Catppuccin's are: Mantle and Crust a step and two below the page, the Surfaces, Overlays
// and Subtexts the text mixed into the page at Mocha's shares (a dark scheme) or Latte's (a light one). Each scheme is a CSS rule on [data-scheme] (the page, or a
// preview on the Colours page). The site shows the light scheme chosen (option light) or the dark one (option dark), as
// the theme menu says: light, dark, or as the device is set. The Colours page draws every scheme as a piece of the site.

const thRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const thLum = c => c.map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const thHex = c => `#${c.map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;
const thMix = (a, b, p) => { const [x, y] = [thRgb(a), thRgb(b)]; return thHex(x.map((v, i) => v * p / 100 + y[i] * (1 - p / 100))); };   // (p% of a in b)
const thContrast = (a, b) => { const [x, y] = [thLum(thRgb(a)), thLum(thRgb(b))].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const TH_NEUTRALS = ["base", "mantle", "crust", "surface0", "surface1", "surface2", "overlay0", "overlay1", "overlay2", "subtext0", "subtext1", "text"];
const TH_STEPS = {                                         // (the text's share in the page, as in Mocha for a dark scheme and Latte for a light one)
  dark: { surface0: 11, surface1: 22, surface2: 33, overlay0: 44.5, overlay1: 55.5, overlay2: 66.7, subtext0: 77.7, subtext1: 89 },
  light: { surface0: 20.4, surface1: 30.3, surface2: 40.2, overlay0: 50.1, overlay1: 60.4, overlay2: 70.3, subtext0: 80.2, subtext1: 90.1 } };
const TH_LIGHT = { ok: "#17803d", bad: "#c53030", warn: "#b26b00", units: ["#4a6fd8", "#b04c99", "#c27a1a", "#2a8f66", "#8a9099"] };   // (where a scheme gives none)
const TH_DARK = { ok: "#5cc98a", bad: "#ff7b72", warn: "#f0b04f", units: ["#8aa6ff", "#e690d4", "#eeb064", "#66cfa1", "#a3a8b0"] };
const CTP_NAMES = [["rosewater", "Rosewater"], ["flamingo", "Flamingo"], ["pink", "Pink"], ["mauve", "Mauve"], ["red", "Red"], ["maroon", "Maroon"],
  ["peach", "Peach"], ["yellow", "Yellow"], ["green", "Green"], ["teal", "Teal"], ["sky", "Sky"], ["sapphire", "Sapphire"], ["blue", "Blue"], ["lavender", "Lavender"],
  ["text", "Text"], ["subtext1", "Subtext 1"], ["subtext0", "Subtext 0"], ["overlay2", "Overlay 2"], ["overlay1", "Overlay 1"], ["overlay0", "Overlay 0"],
  ["surface2", "Surface 2"], ["surface1", "Surface 1"], ["surface0", "Surface 0"], ["base", "Base"], ["mantle", "Mantle"], ["crust", "Crust"]];
const CTP = Object.fromEntries(Object.entries({
  latte: "dc8a78 dd7878 ea76cb 8839ef d20f39 e64553 fe640b df8e1d 40a02b 179299 04a5e5 209fb5 1e66f5 7287fd 4c4f69 5c5f77 6c6f85 7c7f93 8c8fa1 9ca0b0 acb0be bcc0cc ccd0da eff1f5 e6e9ef dce0e8",
  mocha: "f5e0dc f2cdcd f5c2e7 cba6f7 f38ba8 eba0ac fab387 f9e2af a6e3a1 94e2d5 89dceb 74c7ec 89b4fa b4befe cdd6f4 bac2de a6adc8 9399b2 7f849c 6c7086 585b70 45475a 313244 1e1e2e 181825 11111b",
}).map(([fl, hs]) => [fl, Object.fromEntries(hs.split(" ").map((h, i) => [CTP_NAMES[i][0], `#${h}`]))]));

// The site's schemes: the ones the user starred on the Colours page (2026-10-16), the dark ones flipped but for Mocha,
// which comes both ways. [id, name, note, page, text, accent, on the accent, {more}]: more.ctp a Catppuccin flavour (the
// whole palette from it); more.flip Mantle and Surface 0 trading places on every Mantle background but the bar (below);
// more.mantle and more.crust given outright (a dark scheme's Mantle otherwise as far below the page as Mocha's shows, at
// least); more.steps other shares; ok, bad, warn, units and caret where the scheme has its own. Every scheme's accent and the text on it reach 4.5:1 (the borrowed palettes' accents a shade darker or lighter
// where theirs fell short).
const THEMES = {
  light: [
    ["latte", "Catppuccin Latte", "Catppuccin's light flavour, mauve", "#eff1f5", "#4c4f69", "#8839ef", "#eff1f5", { ctp: "latte" }],
    ["paper", "Paper", "White, grey panels, black accent", "#ffffff", "#16181b", "#16181b", "#ffffff", { mantle: "#f2f3f5" }],
    ["mist", "Mist", "A blue-grey page, blue", "#f5f7fa", "#1b2433", "#2563eb", "#ffffff", { mantle: "#e9edf3" }],
    ["daylight", "Daylight", "Crisp white, blue", "#ffffff", "#1f2328", "#0969da", "#ffffff", { mantle: "#f6f8fa" }],
    ["sage", "Sage", "Soft green-grey, green", "#f8faf7", "#1c2a20", "#2f7d4f", "#ffffff", { mantle: "#ecf1e9" }],
    ["sand", "Sand", "Cream, brown ink, terracotta", "#fcf9f2", "#2a2118", "#b4541a", "#ffffff", { mantle: "#f2ebdd" }],
    ["rose", "Rose", "Blush panels, rose", "#fffafa", "#2a1a1f", "#be185d", "#ffffff", { mantle: "#f7ebed" }],
    ["nord-light", "Nord light", "Snow storm greys, frost blue", "#eceff4", "#2e3440", "#526d90", "#eceff4",
      { mantle: "#e3e7ee", ok: "#5a7f43", bad: "#bf616a", warn: "#b8812f", units: ["#5e81ac", "#b48ead", "#d08770", "#6f9c5a", "#4c566a"] }],
    ["rose-pine-dawn", "Rosé Pine Dawn", "Parchment, iris", "#faf4ed", "#575279", "#766893", "#faf4ed",
      { mantle: "#f2e9e1", ok: "#286983", bad: "#b4637a", warn: "#c88521", units: ["#286983", "#b4637a", "#d7827e", "#56949f", "#9893a5"] }],
  ],
  dark: [
    ["mocha", "Catppuccin Mocha", "Catppuccin's dark flavour, mauve", "#1e1e2e", "#cdd6f4", "#cba6f7", "#1e1e2e", { ctp: "mocha" }],
    ["mocha-flipped", "Catppuccin Mocha, flipped", "Mocha with its panels and cards in Surface 0", "#1e1e2e", "#cdd6f4", "#cba6f7", "#1e1e2e", { ctp: "mocha", flip: true }],
    ["midnight", "Midnight", "Deep navy, bright blue", "#0f172a", "#e2e8f0", "#60a5fa", "#0b1220", { flip: true }],
    ["slate-dark", "Slate dark", "Cool dark greys, indigo", "#111318", "#e4e7ee", "#818cf8", "#0e1020", { flip: true }],
    ["espresso", "Espresso", "Dark brown, amber", "#18130f", "#f0e6dc", "#f59e0b", "#1f1300", { flip: true }],
    ["nord", "Nord", "Polar night greys, frost", "#2e3440", "#eceff4", "#88c0d0", "#2e3440",
      { flip: true, ok: "#a3be8c", bad: "#bf616a", warn: "#ebcb8b", units: ["#81a1c1", "#b48ead", "#d08770", "#a3be8c", "#7b88a1"] }],
    ["tokyo-night", "Tokyo Night", "Night blue, soft blue", "#1a1b26", "#c0caf5", "#7aa2f7", "#1a1b26",
      { flip: true, ok: "#9ece6a", bad: "#f7768e", warn: "#e0af68", units: ["#7aa2f7", "#bb9af7", "#ff9e64", "#9ece6a", "#737aa2"] }],
    ["rose-pine", "Rosé Pine", "Dark violet base, iris", "#191724", "#e0def4", "#c4a7e7", "#191724",
      { flip: true, ok: "#9ccfd8", bad: "#eb6f92", warn: "#f6c177", units: ["#9ccfd8", "#eb6f92", "#ebbcba", "#5aa0b5", "#908caa"] }],
  ],
};
const TH_ALL = [...THEMES.light.map(t => ["light", ...t]), ...THEMES.dark.map(t => ["dark", ...t])];
const thOf = id => TH_ALL.find(t => t[1] === id);
function thPalette([mode, , , , page, ink, accent, onAccent, more = {}]) {
  if (more.ctp) {                                         // (secondary and faint text a step stronger where the palette's read too faint on
    const P = CTP[more.ctp], ok = (a, n) => thContrast(P[a], P.mantle) >= n;   //  Mantle: Latte's Subtext 0 and Overlay 1)
    return { ...Object.fromEntries(TH_NEUTRALS.map(k => [k, P[k]])), subtext0: ok("subtext0", 4.5) ? P.subtext0 : P.subtext1,
             overlay1: ok("overlay1", 3) ? P.overlay1 : P.overlay2, accent: P.mauve, "on-accent": P.base, ok: P.green, bad: P.red, warn: P.yellow,
             units: [P.blue, P.pink, P.peach, P.green, P.overlay2], caret: P.rosewater };
  }
  const d = { ...(mode === "light" ? TH_LIGHT : TH_DARK), ...more }, steps = { ...TH_STEPS[mode], ...more.steps }, p = { base: page, text: ink };
  for (const [k, share] of Object.entries(steps)) p[k] = thMix(ink, page, share);
  p.mantle = more.mantle || (mode === "light" ? thMix(ink, page, 4.9) : thMix("#000000", page, 20));
  for (let share = 20; mode === "dark" && !more.mantle && thContrast(p.mantle, page) < 1.06 && share < 60;) p.mantle = thMix("#000000", page, ++share);   // (panels show on a very dark page)
  p.crust = more.crust || (mode === "light" ? thMix(ink, page, 10.5) : thMix("#000000", page, 42));
  for (const [k, want] of [["subtext0", 4.5], ["overlay1", 3]])   // (secondary and faint text stay readable on the panels)
    for (let share = steps[k]; thContrast(p[k], p.mantle) < want && share < 100;) p[k] = thMix(ink, page, ++share);
  return { ...p, accent, "on-accent": onAccent, ok: d.ok, bad: d.bad, warn: d.warn, units: d.units, caret: d.caret || accent };
}
const TH_PAL = Object.fromEntries(TH_ALL.map(t => [t[1], thPalette(t)]));
const TH_UNITS = ["odu", "pw", "elec", "skills", "off"];
// A flipped scheme: every Mantle background but the bar takes Surface 0, what takes Surface 0 in it Base (a chosen tab
// there Surface 0), and what is pointed at there Mantle (the user's swap, 2026-10-16).
const TH_FLIPPED = `.panel, .bd-side, .card, .card-thumb, .lb-card, .b-row, .b-big, .b-table-wrap, .notice, .b-adding, .dialog, .pop.cp, .cp-sub,
  .desk, .pr-sheets-body, .bd-canvas, .bd-rowpv`;
function thRule([mode, id, , , , , , , more = {}]) {
  const p = TH_PAL[id], light = mode === "light", a = (c, n) => `color-mix(in srgb, var(--${c}) ${n}%, transparent)`, sh = light ? "text" : "crust";
  return `[data-scheme="${id}"] { color-scheme: ${mode};
  ${TH_NEUTRALS.map(k => `--${k}: ${p[k]};`).join(" ")}
  --accent: ${p.accent}; --on-accent: ${p["on-accent"]}; --ok: ${p.ok}; --bad: ${p.bad}; --warn: ${p.warn}; --caret: ${p.caret};
  --surface0-page: var(--${light ? "mantle" : "surface0"}); --surface0-mantle: var(--${light ? "base" : "surface0"}); --mantle-page: var(--mantle);
  --hover-on-mantle: var(--${light ? "mantle" : "surface1"});        /* (what is filled Surface 0, pointed at, where that has turned Base: Mantle) */   /* (Surface 0 on Base and on Mantle: in */
  --tab-on-mantle: var(--${light ? "surface0" : "base"});           /*  a light scheme Mantle and Base, a chosen tab on Base track its Surface 0) */
  ${TH_UNITS.map((u, i) => `--u-${u}: ${p.units[i]};`).join(" ")}
  --scrim: ${light ? a("text", 40) : a("crust", 60)}; --paper-filter: ${light ? "none" : "brightness(.92)"};
  --shadow-paper: ${light ? `0 0 0 1px ${a(sh, 8)}, 0 2px 8px ${a(sh, 10)}` : `0 0 0 1px ${a(sh, 60)}, 0 6px 20px ${a(sh, 55)}`};
  --shadow-pop: ${light ? `0 4px 12px ${a(sh, 14)}, 0 16px 40px ${a(sh, 18)}` : `0 16px 40px ${a(sh, 70)}`}; }${more.flip ? `
[data-scheme="${id}"] :is(${TH_FLIPPED}) { --mantle: var(--surface0-page); --surface0: var(--base); --tab-on: var(--surface0-page);
  --hover-btn: var(--mantle-page); --hover-row: var(--mantle-page); --card-hover: color-mix(in srgb, var(--text) 4%, var(--surface0-page)); }` : ""}`;
}
document.head.insertAdjacentHTML("beforeend", `<style id="themes">${TH_ALL.map(thRule).join("\n")}</style>`);

// ---------- which scheme shows: the theme menu's mode, and the light and dark schemes chosen ----------
const TH = { mode: (() => { try { return localStorage.getItem(`${STORE}-mode`) || "system"; } catch { return "system"; } })(),
             show: "all" };
const thDevice = matchMedia("(prefers-color-scheme: dark)");
const thPick = mode => thOf(state.lab[mode]) ? state.lab[mode] : THEMES[mode][0][0];
function applyTheme() {
  const dark = TH.mode === "dark" || (TH.mode === "system" && thDevice.matches);
  document.documentElement.dataset.scheme = thPick(dark ? "dark" : "light");
}
thDevice.addEventListener("change", () => { if (TH.mode === "system") { applyTheme(); navbar(); } });
function setTheme(mode) {                                  // (the theme menu, and the bar's Light / dark)
  TH.mode = mode;
  try { localStorage.setItem(`${STORE}-mode`, mode); } catch {}
  applyTheme();
  navbar();
  if (state.page === "colours") render();
}
function setScheme(id) {                                   // (the site's light or dark scheme, shown at once)
  const mode = thOf(id)[0];
  state.lab[mode] = id;
  if (!(TH.mode === mode || (TH.mode === "system" && thDevice.matches === (mode === "dark")))) {
    TH.mode = mode;
    try { localStorage.setItem(`${STORE}-mode`, mode); } catch {}
  }
  applyOpts();
  navbar();
}
function themePop() {                                      // (light, dark or as the device is set; then every scheme, light and dark side by side)
  const dot = id => `<span class="theme-dot" style="background:${TH_PAL[id].accent};box-shadow:inset 0 0 0 5px ${TH_PAL[id].base}"></span>`;
  const item = (v, l, small, lead) => `<button class="pop-item" data-act="set-theme" data-v="${v}" aria-current="${TH.mode === v}">${lead}<span class="pi-main"><b>${l}</b><small>${small}</small></span>${TH.mode === v ? icon("check") : ""}</button>`;
  const scheme = ([mode, id, name]) => { const on = thPick(mode) === id;
    return `<button class="pop-item th-mitem" data-act="set-scheme" data-v="${id}" aria-current="${on}">${dot(id)}<span class="pi-main"><b>${esc(name)}</b></span>${on ? icon("check") : ""}</button>`; };
  const column = (mode, title) => `<div class="th-mcol"><h4 class="th-mh">${title}</h4>${TH_ALL.filter(t => t[0] === mode).map(scheme).join("")}</div>`;
  return `<div class="pop-list">${item("light", "Light", thOf(thPick("light"))[2], dot(thPick("light")))}${item("dark", "Dark", thOf(thPick("dark"))[2], dot(thPick("dark")))}
    ${item("system", "Match this device", "Light or dark, as the device is set", icon("monitor"))}
    <div class="th-mcols pop-sep">${column("light", "Light schemes")}${column("dark", "Dark schemes")}</div>
    <a class="pop-item pop-sep" href="#" data-go="colours">${icon("palette")}<span class="pi-main"><b>All colours</b><small>Every scheme drawn as a piece of the site</small></span></a></div>`;
}

// ---------- the Colours page: every scheme as a small piece of the site ----------
function thCard(t) {
  const [mode, id, name, note] = t, chosen = thPick(mode) === id;
  return `<article class="th-card" data-scheme="${id}" aria-current="${chosen}">
    <div class="th-prev" aria-hidden="true">
      <div class="th-bar"><span class="th-brand">${icon("wave")}</span><span class="th-link on">Browse</span><span class="th-link">Practice</span><span class="th-link">Paper builder</span></div>
      <div class="th-body">
        <div class="panel th-panel"><b>Unit</b>
          <label class="check" data-unit="ODU"><input type="checkbox" checked tabindex="-1"><span class="box">${icon("check")}</span><span class="check-label">Dynamic Universe</span></label>
          <label class="check" data-unit="PW"><input type="checkbox" tabindex="-1"><span class="box">${icon("check")}</span><span class="check-label">Particles &amp; Waves</span></label>
          <div class="chips"><span class="chip" aria-pressed="true">Written</span><span class="chip">Choice</span></div></div>
        <div class="th-main"><div class="th-sheet"><i></i><i></i><i class="short"></i><i></i></div>
          <div class="th-row"><span class="btn primary sm">Add to paper</span><span class="btn sm">Practise</span></div>
          <div class="th-row"><span class="tag unit" data-unit="ELEC"><i class="dot"></i>Electricity</span><span class="rec" data-r="full">3/3</span><span class="rec" data-r="lost">1/3</span><span class="th-warn">Not saved</span></div></div>
      </div>
    </div>
    <footer class="th-foot"><div class="th-name"><b>${esc(name)}</b><span>${esc(note)}</span></div>
      ${chosen ? `<span class="th-chosen">${icon("check")}${mode === "light" ? "Light" : "Dark"} scheme</span>` : btn(`Use as ${mode}`, "", { sm: true, attrs: `data-act="th-use" data-v="${id}"` })}</footer>
  </article>`;
}
function renderColours(main) {
  const list = mode => TH_ALL.filter(t => t[0] === mode);
  const section = (mode, title) => TH.show === (mode === "light" ? "dark" : "light") ? "" : `<section class="th-sec"><h2>${title} <span class="count">${list(mode).length}</span></h2>
    <div class="th-grid">${list(mode).map(thCard).join("")}</div></section>`;
  main.innerHTML = `${pagehead("Colours", `The site's ${THEMES.light.length} light and ${THEMES.dark.length} dark schemes, each drawn as a piece of the site; the theme menu offers them all.`,
      tabs([["all", "All"], ["light", "Light"], ["dark", "Dark"]], TH.show, "th-show", "choice"))}
    ${section("light", "Light")}${section("dark", "Dark")}`;
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act^='th-']");
  if (!t || state.page !== "colours") return;
  const d = t.dataset;
  switch (d.act) {
    case "th-show": TH.show = d.v; return render();
    case "th-use": { const y = scrollY; setScheme(d.v); window.scrollTo(0, y); return; }
  }
});
