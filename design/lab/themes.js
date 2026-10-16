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
const TH_CONTRAST = { surface0: 18, surface1: 34, surface2: 46, overlay0: 58, overlay1: 68, overlay2: 76, subtext0: 86, subtext1: 94 };     // (the high-contrast schemes')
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

// [id, name, note, page, text, accent, on the accent, {more}]: more.ctp a Catppuccin flavour (the whole palette from it);
// more.mantle and more.crust given outright (a dark scheme's Mantle otherwise as far below the page as Mocha's shows,
// at least); more.steps other shares; ok, bad, warn, units and caret where the scheme has
// its own. Every scheme's accent and the text on it reach 4.5:1 (the borrowed palettes' accents a shade darker or lighter
// where theirs fell short).
const THEMES = {
  light: [
    ["latte", "Catppuccin Latte", "Catppuccin's light flavour, mauve", "#eff1f5", "#4c4f69", "#8839ef", "#eff1f5", { ctp: "latte" }],
    ["paper", "Paper", "White, grey panels, black accent", "#ffffff", "#16181b", "#16181b", "#ffffff", { mantle: "#f2f3f5" }],
    ["stone", "Stone", "Warm off-white and warm greys", "#faf9f7", "#1f1c19", "#2b2723", "#faf9f7", { mantle: "#efede9" }],
    ["slate", "Slate", "Cool greys, indigo", "#ffffff", "#0f172a", "#4f46e5", "#ffffff", { mantle: "#f1f3f7" }],
    ["mist", "Mist", "A blue-grey page, blue", "#f5f7fa", "#1b2433", "#2563eb", "#ffffff", { mantle: "#e9edf3" }],
    ["daylight", "Daylight", "Crisp white, blue", "#ffffff", "#1f2328", "#0969da", "#ffffff", { mantle: "#f6f8fa" }],
    ["sky", "Sky", "Pale blue panels, sky blue", "#ffffff", "#0c2233", "#0369a1", "#ffffff", { mantle: "#edf5fb" }],
    ["ocean", "Ocean", "White and teal", "#ffffff", "#0f2623", "#0f766e", "#ffffff", { mantle: "#ecf5f4" }],
    ["sage", "Sage", "Soft green-grey, green", "#f8faf7", "#1c2a20", "#2f7d4f", "#ffffff", { mantle: "#ecf1e9" }],
    ["sand", "Sand", "Cream, brown ink, terracotta", "#fcf9f2", "#2a2118", "#b4541a", "#ffffff", { mantle: "#f2ebdd" }],
    ["amber", "Amber", "Warm white, amber", "#fffdf7", "#26200f", "#b45309", "#ffffff", { mantle: "#f6f0e1" }],
    ["rose", "Rose", "Blush panels, rose", "#fffafa", "#2a1a1f", "#be185d", "#ffffff", { mantle: "#f7ebed" }],
    ["lavender", "Lavender", "Lilac panels, violet", "#fbfaff", "#1f1a33", "#7c3aed", "#ffffff", { mantle: "#efecf9" }],
    ["solarized-light", "Solarized light", "Ethan Schoonover's warm cream", "#fdf6e3", "#3f545b", "#2075b0", "#fdf6e3",
      { mantle: "#eee8d5", ok: "#5f7d00", bad: "#dc322f", warn: "#b58900", units: ["#268bd2", "#d33682", "#cb4b16", "#859900", "#93a1a1"] }],
    ["gruvbox-light", "Gruvbox light", "Retro paper, deep teal", "#fbf1c7", "#3c3836", "#076678", "#fbf1c7",
      { mantle: "#ebdbb2", ok: "#79740e", bad: "#9d0006", warn: "#b57614", units: ["#076678", "#8f3f71", "#af3a03", "#79740e", "#7c6f64"] }],
    ["nord-light", "Nord light", "Snow storm greys, frost blue", "#eceff4", "#2e3440", "#526d90", "#eceff4",
      { mantle: "#e3e7ee", ok: "#5a7f43", bad: "#bf616a", warn: "#b8812f", units: ["#5e81ac", "#b48ead", "#d08770", "#6f9c5a", "#4c566a"] }],
    ["rose-pine-dawn", "Rosé Pine Dawn", "Parchment, iris", "#faf4ed", "#575279", "#766893", "#faf4ed",
      { mantle: "#f2e9e1", ok: "#286983", bad: "#b4637a", warn: "#c88521", units: ["#286983", "#b4637a", "#d7827e", "#56949f", "#9893a5"] }],
    ["contrast-light", "High contrast", "Black on white, strong lines", "#ffffff", "#000000", "#0040c0", "#ffffff", { mantle: "#eeeeee", steps: TH_CONTRAST }],
  ],
  dark: [
    ["mocha", "Catppuccin Mocha", "Catppuccin's dark flavour, mauve", "#1e1e2e", "#cdd6f4", "#cba6f7", "#1e1e2e", { ctp: "mocha" }],
    ["graphite", "Graphite", "Neutral dark greys, white accent", "#141517", "#ececee", "#ececee", "#111214"],
    ["charcoal", "Charcoal", "Warm dark greys", "#1b1a19", "#ece8e3", "#ece8e3", "#1b1a19"],
    ["midnight", "Midnight", "Deep navy, bright blue", "#0f172a", "#e2e8f0", "#60a5fa", "#0b1220"],
    ["slate-dark", "Slate dark", "Cool dark greys, indigo", "#111318", "#e4e7ee", "#818cf8", "#0e1020"],
    ["forest", "Forest", "Dark green-grey, green", "#111714", "#e1ebe4", "#4ade80", "#0b1510"],
    ["deep-sea", "Deep sea", "Dark teal, aqua", "#0b1517", "#dcefee", "#2dd4bf", "#06201c"],
    ["plum", "Plum", "Dark violet, orchid", "#16121c", "#ece6f5", "#c084fc", "#1a0f26"],
    ["espresso", "Espresso", "Dark brown, amber", "#18130f", "#f0e6dc", "#f59e0b", "#1f1300"],
    ["solarized-dark", "Solarized dark", "Ethan Schoonover's deep teal", "#002b36", "#a3b1b1", "#3c96d4", "#002b36",
      { ok: "#859900", bad: "#dc322f", warn: "#b58900", units: ["#268bd2", "#d33682", "#cb4b16", "#859900", "#839496"] }],
    ["nord", "Nord", "Polar night greys, frost", "#2e3440", "#eceff4", "#88c0d0", "#2e3440",
      { ok: "#a3be8c", bad: "#bf616a", warn: "#ebcb8b", units: ["#81a1c1", "#b48ead", "#d08770", "#a3be8c", "#7b88a1"] }],
    ["gruvbox-dark", "Gruvbox dark", "Retro warm dark, yellow", "#282828", "#ebdbb2", "#fabd2f", "#282828",
      { ok: "#b8bb26", bad: "#fb4934", warn: "#fe8019", units: ["#83a598", "#d3869b", "#fe8019", "#b8bb26", "#a89984"] }],
    ["dracula", "Dracula", "Dark purple-grey, violet", "#282a36", "#f8f8f2", "#bd93f9", "#282a36",
      { ok: "#50fa7b", bad: "#ff5555", warn: "#ffb86c", units: ["#8be9fd", "#ff79c6", "#ffb86c", "#50fa7b", "#6272a4"] }],
    ["tokyo-night", "Tokyo Night", "Night blue, soft blue", "#1a1b26", "#c0caf5", "#7aa2f7", "#1a1b26",
      { ok: "#9ece6a", bad: "#f7768e", warn: "#e0af68", units: ["#7aa2f7", "#bb9af7", "#ff9e64", "#9ece6a", "#737aa2"] }],
    ["one-dark", "One Dark", "Atom's grey-blue, blue", "#282c34", "#abb2bf", "#61afef", "#1e2127",
      { ok: "#98c379", bad: "#e06c75", warn: "#e5c07b", units: ["#61afef", "#c678dd", "#d19a66", "#98c379", "#7f848e"] }],
    ["rose-pine", "Rosé Pine", "Dark violet base, iris", "#191724", "#e0def4", "#c4a7e7", "#191724",
      { ok: "#9ccfd8", bad: "#eb6f92", warn: "#f6c177", units: ["#9ccfd8", "#eb6f92", "#ebbcba", "#5aa0b5", "#908caa"] }],
    ["black", "Black", "True black for OLED screens", "#000000", "#e8e8e8", "#e8e8e8", "#000000", { mantle: "#121212", crust: "#000000", steps: { surface0: 17, surface1: 28, surface2: 38 } }],
    ["contrast-dark", "High contrast dark", "White on black, yellow", "#000000", "#ffffff", "#ffd60a", "#000000", { mantle: "#121212", crust: "#000000", steps: TH_CONTRAST }],
  ],
};
const TH_ALL = [...THEMES.light.map(t => ["light", ...t]), ...THEMES.dark.map(t => ["dark", ...t])];
const thOf = id => TH_ALL.find(t => t[1] === id);
const ctpOf = id => thOf(id)?.[8]?.ctp;                    // (the Catppuccin flavour a scheme is, if it is one)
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
function thRule([mode, id]) {
  const p = TH_PAL[id], light = mode === "light", a = (c, n) => `color-mix(in srgb, var(--${c}) ${n}%, transparent)`, sh = light ? "text" : "crust";
  return `[data-scheme="${id}"] { color-scheme: ${mode};
  ${TH_NEUTRALS.map(k => `--${k}: ${p[k]};`).join(" ")}
  --accent: ${p.accent}; --on-accent: ${p["on-accent"]}; --ok: ${p.ok}; --bad: ${p.bad}; --warn: ${p.warn}; --caret: ${p.caret};
  --surface0-page: var(--${light ? "mantle" : "surface0"}); --surface0-mantle: var(--${light ? "base" : "surface0"}); --mantle-page: var(--mantle); --surface0-own: var(--surface0);
  --hover-on-mantle: var(--${light ? "mantle" : "surface1"});        /* (what is filled Surface 0, pointed at, where that has turned Base: Mantle) */   /* (Surface 0 on Base and on Mantle: in */
  --tab-on-mantle: var(--${light ? "surface0" : "base"});           /*  a light scheme Mantle and Base, a chosen tab on Base track its Surface 0) */
  ${TH_UNITS.map((u, i) => `--u-${u}: ${p.units[i]};`).join(" ")}
  --scrim: ${light ? a("text", 40) : a("crust", 60)}; --paper-filter: ${light ? "none" : "brightness(.92)"};
  --shadow-paper: ${light ? `0 0 0 1px ${a(sh, 8)}, 0 2px 8px ${a(sh, 10)}` : `0 0 0 1px ${a(sh, 60)}, 0 6px 20px ${a(sh, 55)}`};
  --shadow-pop: ${light ? `0 4px 12px ${a(sh, 14)}, 0 16px 40px ${a(sh, 18)}` : `0 16px 40px ${a(sh, 70)}`}; }`;
}
document.head.insertAdjacentHTML("beforeend", `<style id="themes">${TH_ALL.map(thRule).join("\n")}</style>`);

// ---------- which scheme shows: the theme menu's mode, and the light and dark schemes chosen ----------
const TH = { mode: (() => { try { return localStorage.getItem(`${STORE}-mode`) || "system"; } catch { return "system"; } })(),
             stars: (() => { try { return new Set(JSON.parse(localStorage.getItem(`${STORE}-stars`) || "[]")); } catch { return new Set(); } })(),
             show: "all" };
const thDevice = matchMedia("(prefers-color-scheme: dark)");
const thPick = mode => thOf(state.lab[mode]) ? state.lab[mode] : THEMES[mode][0][0];
function applyTheme() {
  const dark = TH.mode === "dark" || (TH.mode === "system" && thDevice.matches);
  document.documentElement.dataset.scheme = thPick(dark ? "dark" : "light");
  teFill();
}
thDevice.addEventListener("change", () => { if (TH.mode === "system") { applyTheme(); navbar(); } });
function setTheme(mode) {                                  // (the theme menu, and the bar's Light / dark)
  TH.mode = mode;
  try { localStorage.setItem(`${STORE}-mode`, mode); } catch {}
  applyTheme();
  navbar();
  if (state.page === "colours") render();
}
function themePop() {
  const swatch = id => `<span class="theme-dot" style="background:${TH_PAL[id].accent};box-shadow:inset 0 0 0 5px ${TH_PAL[id].base}"></span>`;
  const item = (v, l, small, lead) => `<button class="pop-item" data-act="set-theme" data-v="${v}" aria-current="${TH.mode === v}">${lead}<span class="pi-main"><b>${l}</b><small>${small}</small></span>${TH.mode === v ? icon("check") : ""}</button>`;
  return `<div class="pop-list">${item("light", "Light", thOf(thPick("light"))[2], swatch(thPick("light")))}${item("dark", "Dark", thOf(thPick("dark"))[2], swatch(thPick("dark")))}
    ${item("system", "Match this device", "Light or dark, as the device is set", icon("monitor"))}
    <a class="pop-item pop-sep" href="#" data-go="colours">${icon("palette")}<span class="pi-main"><b>All colours</b><small>Every scheme, to choose from</small></span></a></div>`;
}

// ---------- the Colours page: every scheme as a small piece of the site ----------
function thCard(t) {
  const [mode, id, name, note] = t, chosen = thPick(mode) === id, starred = TH.stars.has(id);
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
      ${mode === "light" ? iconbtn("sliders", "Surface 0 follows the background (Base on Mantle, Mantle on Base)", `data-act="th-flat" data-v="${id}" aria-pressed="${!TE.flat.has(id)}"`, "th-swapbtn") : ""}
      ${iconbtn("shuffle", "Swap Mantle and Surface 0 (all but the bar)", `data-act="th-swap" data-v="${id}" aria-pressed="${TE.swap.has(id)}"`, "th-swapbtn")}
      ${iconbtn(starred ? "starfill" : "star", starred ? "Unstar" : "Star", `data-act="th-star" data-v="${id}" aria-pressed="${starred}"`, "th-starbtn")}
      ${chosen ? `<span class="th-chosen">${icon("check")}${mode === "light" ? "Light" : "Dark"} scheme</span>` : btn(`Use as ${mode}`, "", { sm: true, attrs: `data-act="th-use" data-v="${id}"` })}</footer>
  </article>`;
}
function renderColours(main) {
  const list = mode => TH_ALL.filter(t => t[0] === mode && (TH.show !== "starred" || TH.stars.has(t[1])));
  const section = (mode, title) => TH.show === (mode === "light" ? "dark" : "light") ? "" : `<section class="th-sec"><h2>${title} <span class="count">${list(mode).length}</span></h2>
    ${list(mode).length ? `<div class="th-grid">${list(mode).map(thCard).join("")}</div>` : `<p class="hint">No ${mode} schemes starred yet.</p>`}</section>`;
  main.innerHTML = `${pagehead("Colours", `${THEMES.light.length} light and ${THEMES.dark.length} dark schemes. Star the ones you like; Use makes one the site's.`,
      `${tabs([["all", "All"], ["light", "Light"], ["dark", "Dark"], ["starred", `Starred <span class="count">${TH.stars.size}</span>`]], TH.show, "th-show", "choice")}${btn("Copy the starred", "copy", { attrs: `data-act="th-copy" ${TH.stars.size ? "" : "disabled"}` })}`)}
    ${section("light", "Light")}${section("dark", "Dark")}`;
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act^='th-']");
  if (!t || state.page !== "colours") return;
  const d = t.dataset;
  switch (d.act) {
    case "th-show": TH.show = d.v; return render();
    case "th-star": {
      if (TH.stars.has(d.v)) TH.stars.delete(d.v); else TH.stars.add(d.v);
      try { localStorage.setItem(`${STORE}-stars`, JSON.stringify([...TH.stars])); } catch {}
      const y = scrollY; render(); window.scrollTo(0, y); return;
    }
    case "th-use": {                                       // (made the site's light or dark scheme, and shown at once)
      const mode = thOf(d.v)[0];
      state.lab[mode] = d.v;
      TH.mode = mode;
      try { localStorage.setItem(`${STORE}-mode`, mode); } catch {}
      const y = scrollY; applyOpts(); window.scrollTo(0, y); navbar(); return;
    }
    case "th-swap": case "th-flat": { (d.act === "th-swap" ? teSwap : teFlat)(d.v); const y = scrollY; render(); window.scrollTo(0, y); return; }
    case "th-copy": {
      const names = mode => TH_ALL.filter(x => x[0] === mode && TH.stars.has(x[1])).map(x => x[2]).join(", ") || "none";
      const swapped = TH_ALL.filter(x => TE.swap.has(x[1])).map(x => x[2]).join(", ") || "none", flat = TH_ALL.filter(x => TE.flat.has(x[1])).map(x => x[2]).join(", ") || "none";
      const text = `Starred light schemes: ${names("light")}. Starred dark schemes: ${names("dark")}. Mantle and Surface 0 swapped (all but the bar) in: ${swapped}. Surface 0 not following the background in: ${flat}.`;
      return navigator.clipboard?.writeText ? navigator.clipboard.writeText(text).then(() => toast("Copied the starred schemes"), () => toast(text)) : toast(text);
    }
  }
});

// ---------- the palette editor (at the top of the Options panel): the scheme on screen, colour by colour ----------
// An edit sets one of the palette's colours on that scheme (kept in this browser) over what the scheme gives; Catppuccin's
// schemes pick from their palette by name (so edits can go to the other flavour as they are). Copy gives the palette.
const TE_ROLES = [
  ["Backgrounds", [
    ["base", "Base", "The page, menus, what is raised (mode and level cards, tick boxes, the chosen tab, answer letters), text on green, red and yellow"],
    ["mantle", "Mantle", "The bar, panels, cards, windows, what lies behind a question, the course picker"],
    ["crust", "Crust", "The dimming behind a window, shadows (dark schemes)"]]],
  ["Surfaces", [
    ["surface0", "Surface 0", "Buttons, inputs, chips, filters in use, tags, tabs, toasts, outlines of controls; menu items and rows pointed at (in a light scheme, Mantle where they sit on Base and Base where they sit on Mantle)"],
    ["surface1", "Surface 1", "Lines and edges; buttons and links pointed at; progress steps"],
    ["surface2", "Surface 2", "Not used yet"]]],
  ["Overlays and text", [
    ["overlay0", "Overlay 0", "Not used yet"],
    ["overlay1", "Overlay 1", "Faint text; outlines pointed at"],
    ["overlay2", "Overlay 2", "The selection (at 30%)"],
    ["subtext0", "Subtext 0", "Secondary text"],
    ["subtext1", "Subtext 1", "Not used yet"],
    ["text", "Text", "Text, also a toast's, a chip's and a tag's"]]],
  ["Accent", [
    ["accent", "Accent", "Main buttons, the current page, what is chosen, the focus outline, badges, a starred star"],
    ["on-accent", "On the accent", "The text on it"]]],
  ["Marks and warnings", [["ok", "Success", "Full marks, right answers"], ["bad", "Errors", "Lost marks, wrong answers"], ["warn", "Warnings", ""]]],
  ["Units", [["u-odu", "Our Dynamic Universe", ""], ["u-pw", "Particles and Waves", ""], ["u-elec", "Electricity", ""], ["u-skills", "Skills", ""], ["u-off", "Off-spec", ""]]],
  ["Other", [["caret", "Text cursor", ""]]],
];
const TE = { edits: (() => { try { return JSON.parse(localStorage.getItem(`${STORE}-palette`) || "{}"); } catch { return {}; } })(), open: null, shut: new Set(),
             swap: (() => { try { return new Set(JSON.parse(localStorage.getItem(`${STORE}-swap`) || "[]")); } catch { return new Set(); } })(),   // (schemes with Mantle and Surface 0 swapped, all but the bar)
             flat: (() => { try { return new Set(JSON.parse(localStorage.getItem(`${STORE}-flat`) || "[]")); } catch { return new Set(); } })() };   // (light schemes without the light adjustments)
const TE_SWAPPED = `.panel, .bd-side, .card, .card-thumb, .lb-card, .b-row, .b-big, .b-table-wrap, .notice, .b-adding, .dialog, .pop.cp, .cp-sub,
  .desk, .pr-sheets-body, .bd-canvas, .bd-rowpv`;           // (every Mantle background but the bar: panels, cards, windows, the course picker, behind a question)
document.head.insertAdjacentHTML("beforeend", `<style id="theme-edits"></style>`);
function teCss(id, { c, a = 100 }) {                       // (a palette name or a colour, at an opacity, as CSS)
  const hex = CTP[ctpOf(id)]?.[c] || c;
  return a >= 100 ? hex : `rgba(${thRgb(hex).map(x => Math.round(x * 255)).join(", ")}, ${a / 100})`;
}
function teApply() {                                       // (over the scheme's rule, on the page and its previews)
  for (const id of Object.keys(TE.edits)) if (!Object.keys(TE.edits[id]).length) delete TE.edits[id];
  $("#theme-edits").textContent = [...Object.entries(TE.edits).map(([id, ed]) =>
      `[data-scheme="${id}"][data-scheme] { ${Object.entries(ed).map(([k, v]) => `--${k}: ${teCss(id, v)};`).join(" ")} }`),
    // (a swap: those Surface 0, what takes Surface 0 in them Base, a chosen tab there Surface 0, what is pointed at there Mantle)
    ...[...TE.swap].map(id => `[data-scheme="${id}"] :is(${TE_SWAPPED}) { --mantle: var(--surface0-own); --surface0: var(--base);
      --tab-on: var(--surface0-own); --hover-btn: var(--mantle-page); --hover-row: var(--mantle-page);
      --card-hover: color-mix(in srgb, var(--text) 4%, var(--surface0-own)); }`),
    // (a light scheme without its adjustments: Surface 0 the same on every background, as a dark scheme's)
    ...[...TE.flat].map(id => `[data-scheme="${id}"][data-scheme] { --surface0-page: var(--surface0); --surface0-mantle: var(--surface0);
      --tab-on-mantle: var(--base); --hover-on-mantle: var(--surface1); }`)].join("\n");
  try { localStorage.setItem(`${STORE}-palette`, JSON.stringify(TE.edits)); localStorage.setItem(`${STORE}-swap`, JSON.stringify([...TE.swap]));
        localStorage.setItem(`${STORE}-flat`, JSON.stringify([...TE.flat])); } catch {}
}
function teSwap(id) { TE.swap.has(id) ? TE.swap.delete(id) : TE.swap.add(id); teApply(); teFill(); }
function teFlat(id) { TE.flat.has(id) ? TE.flat.delete(id) : TE.flat.add(id); teApply(); teFill(); }
teApply();
function teNow(id, tok) {                                  // { c, a, edited }: the edit, else the scheme's own
  const ed = TE.edits[id]?.[tok];
  if (ed) return { ...ed, edited: true };
  const p = TH_PAL[id], u = TH_UNITS.indexOf(tok.slice(2));
  return { c: tok.startsWith("u-") && u >= 0 ? p.units[u] : p[tok], a: 100 };
}
function teName(id, { c, a = 100 }) {
  if (!a) return "None";
  const fl = ctpOf(id), hex = (CTP[fl]?.[c] || c).toLowerCase();
  const name = (fl && CTP_NAMES.find(([k]) => k === c || CTP[fl][k] === hex)?.[1]) || hex.toUpperCase();
  return a < 100 ? `${name} at ${a}%` : name;
}
function teSwatches(id) {                                  // (Catppuccin: its palette by name; any other scheme: its own colours, white and black)
  const fl = ctpOf(id);
  if (fl) return CTP_NAMES.map(([k, l]) => [k, l, CTP[fl][k]]);
  const all = [...TE_ROLES.flatMap(([, rs]) => rs).map(([k, l]) => [l, teNow(id, k).c]), ["White", "#ffffff"], ["Black", "#000000"]];
  return all.filter(([, h], i) => all.findIndex(x => x[1] === h) === i).map(([l, h]) => [h, l, h]);
}
function teRow(id, [tok, label, hint]) {
  const v = teNow(id, tok), open = TE.open === tok;
  return `<div class="te-row${v.edited ? " edited" : ""}">
    <button class="te-cur" data-act="te-open" data-v="${tok}" aria-expanded="${open}"><i class="te-sw" style="--c:${teCss(id, v)}"></i>
      <span class="te-label"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span><em>${teName(id, v)}</em></button>
    <button class="te-ic" data-act="te-show" data-v="${tok}" title="Show where it is" aria-label="Show where: ${label}">${icon("eye")}</button>
    ${v.edited ? `<button class="te-ic" data-act="te-reset" data-v="${tok}" title="Back to the scheme's" aria-label="Put back: ${label}">${icon("undo")}</button>` : ""}
  </div>${open ? tePicker(id, tok, v) : ""}`;
}
function tePicker(id, tok, v) {
  const fl = ctpOf(id), sws = teSwatches(id);
  const sw = ([k, l, hex]) => `<button class="te-swatch" data-act="te-pick" data-v="${tok}" data-c="${k}" title="${l}" aria-label="${l}" aria-pressed="${k === v.c}" style="--c:${hex}"></button>`;
  return `<div class="te-pick">${(fl ? [sws.slice(0, 14), sws.slice(14)] : [sws]).map(g => `<div class="te-sws">${g.map(sw).join("")}</div>`).join("")}
    <div class="te-field"><button class="te-btn te-none" data-act="te-none" data-v="${tok}" aria-pressed="${v.a === 0}">None</button><span>no colour at all (opacity 0)</span></div>
    <label class="te-field">Any colour <input type="color" data-te-custom="${tok}" value="${CTP[fl]?.[v.c] || v.c}"></label>
    <label class="te-field">Opacity <input type="range" min="0" max="100" data-te-alpha="${tok}" value="${v.a}"><output>${v.a}%</output></label></div>`;
}
function teFill() {
  const box = $("#te");
  if (!box) return;
  const id = document.documentElement.dataset.scheme, fl = ctpOf(id), n = Object.keys(TE.edits[id] || {}).length, other = fl && (fl === "latte" ? "mocha" : "latte");
  box.innerHTML = `<h3>This scheme's palette</h3>
    <p>Editing <b>${esc(thOf(id)[2])}</b>, the scheme on screen (the theme menu switches light and dark). Each colour says what it paints; open
      one to change it, and the site changes as you go. The eye shows where it is.</p>
    ${thOf(id)[0] === "light" ? `<button class="te-btn te-swap" data-act="te-flat" aria-pressed="${!TE.flat.has(id)}">${icon("sliders")}Surface 0 follows the background (Base on Mantle, Mantle on Base)</button>` : ""}
    <button class="te-btn te-swap" data-act="te-swap" aria-pressed="${TE.swap.has(id)}">${icon("shuffle")}Swap Mantle and Surface 0 (all but the bar)</button>
    <div class="te-tools"><button class="opts-copy" data-act="te-copy">${icon("copy")}Copy the palette</button>
      ${n ? `<button class="te-btn" data-act="te-reset-all">Undo all ${n}</button>` : ""}
      ${other && n ? `<button class="te-btn" data-act="te-same" data-v="${other}">Same in ${thOf(other)[2].replace("Catppuccin ", "")}</button>` : ""}</div>
    <textarea id="te-text" readonly rows="4" hidden aria-label="The palette"></textarea>
    ${TE_ROLES.map(([g, rs]) => `<details class="te-group" data-g="${esc(g)}" ${TE.shut.has(g) ? "" : "open"}><summary>${g}</summary>${rs.map(r => teRow(id, r)).join("")}</details>`).join("")}`;
}
let teShowing = null;
function teShow(tok) {                                     // (the colour in a loud pink for a moment)
  const root = document.documentElement.style;
  if (teShowing) { clearTimeout(teShowing.t); root.removeProperty(`--${teShowing.tok}`); }
  root.setProperty(`--${tok}`, "#ff2bd6");
  teShowing = { tok, t: setTimeout(() => { root.removeProperty(`--${tok}`); teShowing = null; }, 1600) };
}
function teSet(id, tok, v) { (TE.edits[id] ??= {})[tok] = v; teApply(); teFill(); }
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act^='te-']");
  if (!t) return;
  const id = document.documentElement.dataset.scheme, tok = t.dataset.v;
  switch (t.dataset.act) {
    case "te-open": TE.open = TE.open === tok ? null : tok; return teFill();
    case "te-pick": return teSet(id, tok, { c: t.dataset.c, a: teNow(id, tok).a || 100 });      // (a colour picked shows, even after None)
    case "te-none": return teSet(id, tok, { c: teNow(id, tok).c, a: 0 });
    case "te-reset": delete TE.edits[id]?.[tok]; teApply(); return teFill();
    case "te-reset-all": delete TE.edits[id]; teApply(); return teFill();
    case "te-same": TE.edits[tok] = { ...TE.edits[id] }; teApply(); return toast(`${thOf(tok)[2]} now has these colours too`);
    case "te-show": return teShow(tok);
    case "te-swap": case "te-flat": (t.dataset.act === "te-swap" ? teSwap : teFlat)(id); return state.page === "colours" && render();
    case "te-copy": {
      const text = `${thOf(id)[2]}${TE.swap.has(id) ? " (Mantle and Surface 0 swapped, all but the bar)" : ""}${TE.flat.has(id) ? " (Surface 0 not following the background)" : ""}\n${TE_ROLES.map(([g, rs]) => `${g} — ${rs.map(([k, l]) => { const v = teNow(id, k); return `${l}: ${teName(id, v)}${v.edited ? " (changed)" : ""}`; }).join("; ")}`).join("\n")}`;
      const area = $("#te-text");
      area.hidden = false; area.value = text; area.select();
      return navigator.clipboard?.writeText(text).then(() => toast("Copied the palette"), () => {});
    }
  }
});
document.addEventListener("input", ev => {                 // (live while a colour or the opacity is dragged; drawn again on change)
  const el = ev.target, tok = el.dataset.teCustom || el.dataset.teAlpha;
  if (!tok) return;
  const id = document.documentElement.dataset.scheme, now = teNow(id, tok);
  const v = el.dataset.teCustom ? { c: el.value, a: now.a } : { c: now.c, a: +el.value };
  (TE.edits[id] ??= {})[tok] = v;
  teApply();
  if (el.dataset.teAlpha) el.nextElementSibling.textContent = `${v.a}%`;
  const row = el.closest(".te-pick").previousElementSibling;
  row.querySelector(".te-sw").style.setProperty("--c", teCss(id, v));
  row.querySelector("em").textContent = teName(id, v);
  row.classList.add("edited");
});
document.addEventListener("change", ev => { if (ev.target.dataset.teCustom || ev.target.dataset.teAlpha) teFill(); });
document.addEventListener("toggle", ev => {                // (a group shut stays shut while the editor is drawn again)
  const g = ev.target.closest?.(".te-group")?.dataset.g;
  if (g) ev.target.open ? TE.shut.delete(g) : TE.shut.add(g);
}, true);
