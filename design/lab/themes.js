// Colours (round 7): a large set of generic light and dark schemes, to narrow down to the site's defaults. A scheme
// gives a few colours (page, surface, panels, ink, the accent and what goes on it, and its own status and unit colours
// where it has them); the rest of the site's tokens are worked out from those, so every scheme sets the same tokens,
// as a CSS rule on [data-scheme] (the page, or one of the Colours page's previews). The site shows the light scheme
// chosen (option light) or the dark one (option dark), as the theme menu says: light, dark, or as the device is set.
// The Colours page (in the bar at the top) draws every scheme as a small piece of the site, to star and to try.

const thRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const thLum = c => c.map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const TH_LIGHT = {                                         // (the defaults a light scheme takes where it gives none)
  ok: "#17803d", bad: "#c53030", warn: "#b26b00", focus: "#2f6fed", units: ["#4a6fd8", "#b04c99", "#c27a1a", "#2a8f66", "#8a9099"],
  scrim: "rgba(16, 18, 22, .45)", filter: "none", ink: [64, 46], lines: [13, 24], onStatus: "#ffffff",
  shadowPaper: "0 0 0 1px rgba(16, 18, 22, .06), 0 2px 8px rgba(16, 18, 22, .08)", shadowPop: "0 4px 12px rgba(16, 18, 22, .12), 0 16px 40px rgba(16, 18, 22, .16)",
};
const TH_DARK = {
  ok: "#5cc98a", bad: "#ff7b72", warn: "#f0b04f", focus: "#6f9bff", units: ["#8aa6ff", "#e690d4", "#eeb064", "#66cfa1", "#a3a8b0"],
  scrim: "rgba(0, 0, 0, .6)", filter: "brightness(.92)", ink: [68, 48], lines: [14, 24], onStatus: "#ffffff",
  shadowPaper: "0 0 0 1px rgba(255, 255, 255, .06), 0 6px 20px rgba(0, 0, 0, .45)", shadowPop: "0 16px 40px rgba(0, 0, 0, .6)",
};
// Catppuccin's palettes, and the colour each of the site's roles takes in the "by the guide" schemes (a palette name, or
// [name, opacity %]; { latte, mocha } where the flavours differ, a flavour left out following the role it comes from):
// the style guide's, with Mocha as the user set it in the colour editor (2026-10-16). Roles not here take the colour of
// the role they come from (TE_ROLES).
const CTP_NAMES = [["rosewater", "Rosewater"], ["flamingo", "Flamingo"], ["pink", "Pink"], ["mauve", "Mauve"], ["red", "Red"], ["maroon", "Maroon"],
  ["peach", "Peach"], ["yellow", "Yellow"], ["green", "Green"], ["teal", "Teal"], ["sky", "Sky"], ["sapphire", "Sapphire"], ["blue", "Blue"], ["lavender", "Lavender"],
  ["text", "Text"], ["subtext1", "Subtext 1"], ["subtext0", "Subtext 0"], ["overlay2", "Overlay 2"], ["overlay1", "Overlay 1"], ["overlay0", "Overlay 0"],
  ["surface2", "Surface 2"], ["surface1", "Surface 1"], ["surface0", "Surface 0"], ["base", "Base"], ["mantle", "Mantle"], ["crust", "Crust"]];
const CTP = Object.fromEntries(Object.entries({
  latte: "dc8a78 dd7878 ea76cb 8839ef d20f39 e64553 fe640b df8e1d 40a02b 179299 04a5e5 209fb5 1e66f5 7287fd 4c4f69 5c5f77 6c6f85 7c7f93 8c8fa1 9ca0b0 acb0be bcc0cc ccd0da eff1f5 e6e9ef dce0e8",
  mocha: "f5e0dc f2cdcd f5c2e7 cba6f7 f38ba8 eba0ac fab387 f9e2af a6e3a1 94e2d5 89dceb 74c7ec 89b4fa b4befe cdd6f4 bac2de a6adc8 9399b2 7f849c 6c7086 585b70 45475a 313244 1e1e2e 181825 11111b",
}).map(([fl, hs]) => [fl, Object.fromEntries(hs.split(" ").map((h, i) => [CTP_NAMES[i][0], `#${h}`]))]));
const CTP_GUIDE = {
  page: "base", bar: "mantle", pop: { latte: "mantle", mocha: "base" }, "pop-box": { latte: "crust", mocha: "base" }, pane: { latte: "surface0", mocha: "mantle" },
  card: { latte: "surface0", mocha: "mantle" }, behind: { latte: "crust", mocha: "mantle" }, surface: "base", desk: { latte: "crust", mocha: "mantle" },
  ink: "text", "ink-2": { latte: "subtext1", mocha: "subtext0" }, "ink-3": "overlay1", "on-primary": "base", "on-pill": "base", "on-status": "base",
  "on-ink": { latte: "base", mocha: "text" },
  line: "surface1", "line-2": "overlay0", primary: "mauve", pill: "blue", focus: { latte: "lavender", mocha: "mauve" },
  fill: { latte: ["overlay2", 20], mocha: "surface0" }, "fill-2": { latte: ["overlay2", 30], mocha: "surface1" }, hover: { latte: ["overlay2", 12], mocha: "surface0" },
  ok: "green", bad: "red", warn: "yellow", "u-odu": "blue", "u-pw": "pink", "u-elec": "peach", "u-skills": "green", "u-off": "overlay2",
  selection: ["overlay2", 30], "selection-ink": "text", caret: "rosewater", scrim: { latte: ["text", 40], mocha: ["crust", 60] },
  edge: { latte: ["base", 0] },
  "nav-course": { mocha: "surface0" }, picker: { mocha: "mantle" }, "picker-group": { mocha: "mantle" }, "picker-pill": { mocha: "surface0" },
  "subject-on": { mocha: "mauve" }, "pane-browse": { mocha: "mantle" }, "pane-filters": { mocha: "base" }, "card-badge": { mocha: "surface0" },
  window: { mocha: "mantle" }, "chip-on": { mocha: "mauve" }, toast: { mocha: "surface0" },
};
const ctpRole = (fl, k) => { const v = CTP_GUIDE[k]; return v && typeof v === "object" && !Array.isArray(v) ? v[fl] : v; };   // (undefined: follows its role)
const ctpFlavour = id => id?.startsWith("ctp-") ? id.slice(4) : null;
function ctpColour(fl, v) {                                // (a palette name, or [name, %], as CSS)
  const [c, a = 100] = Array.isArray(v) ? v : [v], hex = CTP[fl]?.[c] || c;
  return a >= 100 ? hex : `rgba(${thRgb(hex).map(x => Math.round(x * 255)).join(", ")}, ${a / 100})`;
}
function ctpScheme(fl) {
  const P = CTP[fl];
  const sh = fl === "latte" ? "76, 79, 105" : "17, 17, 27";
  return [`ctp-${fl}`, `Catppuccin ${fl === "latte" ? "Latte" : "Mocha"}, by the guide`, "Every part in the colour the Catppuccin style guide gives it",
    P.base, P.base, P.surface0, P.text, P.mauve, P.base, {
      shadowPaper: fl === "latte" ? `0 0 0 1px rgba(${sh}, .08), 0 2px 8px rgba(${sh}, .10)` : `0 0 0 1px rgba(${sh}, .6), 0 6px 20px rgba(${sh}, .55)`,
      shadowPop: fl === "latte" ? `0 4px 12px rgba(${sh}, .14), 0 16px 40px rgba(${sh}, .18)` : `0 16px 40px rgba(${sh}, .7)`,
      set: Object.fromEntries(Object.keys(CTP_GUIDE).filter(k => ctpRole(fl, k)).map(k => [k, ctpColour(fl, ctpRole(fl, k))])) }];
}

// [id, name, note, page, surface, panels, ink, accent, on the accent, {more}]. Every scheme's buttons reach 4.5:1 (the
// borrowed palettes' accents are taken a shade darker or lighter where theirs fell short). more.set gives any token
// outright, in place of the one worked out.
const THEMES = {
  light: [
    ["paper", "Paper", "White, grey panels, black buttons", "#ffffff", "#ffffff", "#f2f3f5", "#16181b", "#16181b", "#ffffff"],
    ["stone", "Stone", "Warm off-white and warm greys", "#faf9f7", "#ffffff", "#efede9", "#1f1c19", "#2b2723", "#faf9f7"],
    ["slate", "Slate", "Cool greys, indigo", "#ffffff", "#ffffff", "#f1f3f7", "#0f172a", "#4f46e5", "#ffffff"],
    ["mist", "Mist", "A blue-grey page, white surfaces, blue", "#f5f7fa", "#ffffff", "#e9edf3", "#1b2433", "#2563eb", "#ffffff"],
    ["daylight", "Daylight", "Crisp white, firm lines, blue", "#ffffff", "#ffffff", "#f6f8fa", "#1f2328", "#0969da", "#ffffff", { lines: [16, 28] }],
    ["sky", "Sky", "Pale blue panels, sky blue", "#ffffff", "#ffffff", "#edf5fb", "#0c2233", "#0369a1", "#ffffff"],
    ["ocean", "Ocean", "White and teal", "#ffffff", "#ffffff", "#ecf5f4", "#0f2623", "#0f766e", "#ffffff"],
    ["sage", "Sage", "Soft green-grey, green", "#f8faf7", "#ffffff", "#ecf1e9", "#1c2a20", "#2f7d4f", "#ffffff"],
    ["sand", "Sand", "Cream, brown ink, terracotta", "#fcf9f2", "#fffdf8", "#f2ebdd", "#2a2118", "#b4541a", "#ffffff"],
    ["amber", "Amber", "Warm white, amber", "#fffdf7", "#ffffff", "#f6f0e1", "#26200f", "#b45309", "#ffffff"],
    ["rose", "Rose", "Blush panels, rose", "#fffafa", "#ffffff", "#f7ebed", "#2a1a1f", "#be185d", "#ffffff"],
    ["lavender", "Lavender", "Lilac panels, violet", "#fbfaff", "#ffffff", "#efecf9", "#1f1a33", "#7c3aed", "#ffffff"],
    ["solarized-light", "Solarized light", "Ethan Schoonover's warm cream", "#fdf6e3", "#fdf6e3", "#eee8d5", "#3f545b", "#2075b0", "#fdf6e3",
      { ok: "#5f7d00", bad: "#dc322f", warn: "#b58900", units: ["#268bd2", "#d33682", "#cb4b16", "#859900", "#93a1a1"] }],
    ["latte", "Catppuccin Latte", "Pastel greys, mauve", "#eff1f5", "#eff1f5", "#e6e9ef", "#4c4f69", "#8839ef", "#eff1f5",
      { focus: "#1e66f5", ok: "#40a02b", bad: "#d20f39", warn: "#df8e1d", units: ["#1e66f5", "#ea76cb", "#fe640b", "#40a02b", "#8c8fa1"] }],
    ctpScheme("latte"),
    ["gruvbox-light", "Gruvbox light", "Retro paper, deep teal", "#fbf1c7", "#f9f5d7", "#ebdbb2", "#3c3836", "#076678", "#fbf1c7",
      { ok: "#79740e", bad: "#9d0006", warn: "#b57614", units: ["#076678", "#8f3f71", "#af3a03", "#79740e", "#7c6f64"] }],
    ["nord-light", "Nord light", "Snow storm greys, frost blue", "#eceff4", "#f3f5f8", "#e3e7ee", "#2e3440", "#526d90", "#eceff4",
      { ok: "#5a7f43", bad: "#bf616a", warn: "#b8812f", units: ["#5e81ac", "#b48ead", "#d08770", "#6f9c5a", "#4c566a"] }],
    ["rose-pine-dawn", "Rosé Pine Dawn", "Parchment, iris", "#faf4ed", "#fffaf3", "#f2e9e1", "#575279", "#766893", "#faf4ed",
      { ok: "#286983", bad: "#b4637a", warn: "#c88521", units: ["#286983", "#b4637a", "#d7827e", "#56949f", "#9893a5"] }],
    ["contrast-light", "High contrast", "Black on white, strong lines", "#ffffff", "#ffffff", "#eeeeee", "#000000", "#0040c0", "#ffffff", { ink: [82, 64], lines: [30, 48] }],
  ],
  dark: [
    ["graphite", "Graphite", "Neutral dark greys, white buttons", "#141517", "#1a1b1e", "#212226", "#ececee", "#ececee", "#111214"],
    ["charcoal", "Charcoal", "Warm dark greys", "#1b1a19", "#21201e", "#2a2826", "#ece8e3", "#ece8e3", "#1b1a19"],
    ["midnight", "Midnight", "Deep navy, bright blue", "#0f172a", "#131c31", "#1e293b", "#e2e8f0", "#60a5fa", "#0b1220"],
    ["slate-dark", "Slate dark", "Cool dark greys, indigo", "#111318", "#161920", "#1d212a", "#e4e7ee", "#818cf8", "#0e1020"],
    ["forest", "Forest", "Dark green-grey, green", "#111714", "#151d19", "#1b2520", "#e1ebe4", "#4ade80", "#0b1510"],
    ["deep-sea", "Deep sea", "Dark teal, aqua", "#0b1517", "#0f1c1f", "#142529", "#dcefee", "#2dd4bf", "#06201c"],
    ["plum", "Plum", "Dark violet, orchid", "#16121c", "#1c1724", "#241d2e", "#ece6f5", "#c084fc", "#1a0f26"],
    ["espresso", "Espresso", "Dark brown, amber", "#18130f", "#1f1914", "#28201a", "#f0e6dc", "#f59e0b", "#1f1300"],
    ["solarized-dark", "Solarized dark", "Ethan Schoonover's deep teal", "#002b36", "#03303c", "#073642", "#a3b1b1", "#3c96d4", "#002b36",
      { ok: "#859900", bad: "#dc322f", warn: "#b58900", units: ["#268bd2", "#d33682", "#cb4b16", "#859900", "#839496"] }],
    ["mocha", "Catppuccin Mocha", "Soft dark blue-greys, mauve", "#1e1e2e", "#1e1e2e", "#262637", "#cdd6f4", "#cba6f7", "#11111b",
      { focus: "#89b4fa", ok: "#a6e3a1", bad: "#f38ba8", warn: "#f9e2af", units: ["#89b4fa", "#f5c2e7", "#fab387", "#a6e3a1", "#9399b2"] }],
    ctpScheme("mocha"),
    ["nord", "Nord", "Polar night greys, frost", "#2e3440", "#323946", "#3b4252", "#eceff4", "#88c0d0", "#2e3440",
      { ok: "#a3be8c", bad: "#bf616a", warn: "#ebcb8b", units: ["#81a1c1", "#b48ead", "#d08770", "#a3be8c", "#7b88a1"] }],
    ["gruvbox-dark", "Gruvbox dark", "Retro warm dark, yellow", "#282828", "#2c2c2c", "#3c3836", "#ebdbb2", "#fabd2f", "#282828",
      { ok: "#b8bb26", bad: "#fb4934", warn: "#fe8019", units: ["#83a598", "#d3869b", "#fe8019", "#b8bb26", "#a89984"] }],
    ["dracula", "Dracula", "Dark purple-grey, violet", "#282a36", "#2d2f3d", "#343746", "#f8f8f2", "#bd93f9", "#282a36",
      { ok: "#50fa7b", bad: "#ff5555", warn: "#ffb86c", units: ["#8be9fd", "#ff79c6", "#ffb86c", "#50fa7b", "#6272a4"] }],
    ["tokyo-night", "Tokyo Night", "Night blue, soft blue", "#1a1b26", "#1f2030", "#24283b", "#c0caf5", "#7aa2f7", "#1a1b26",
      { ok: "#9ece6a", bad: "#f7768e", warn: "#e0af68", units: ["#7aa2f7", "#bb9af7", "#ff9e64", "#9ece6a", "#737aa2"] }],
    ["one-dark", "One Dark", "Atom's grey-blue, blue", "#282c34", "#2c313a", "#31363f", "#abb2bf", "#61afef", "#1e2127",
      { ok: "#98c379", bad: "#e06c75", warn: "#e5c07b", units: ["#61afef", "#c678dd", "#d19a66", "#98c379", "#7f848e"] }],
    ["rose-pine", "Rosé Pine", "Dark violet base, iris", "#191724", "#1f1d2e", "#26233a", "#e0def4", "#c4a7e7", "#191724",
      { ok: "#9ccfd8", bad: "#eb6f92", warn: "#f6c177", units: ["#9ccfd8", "#eb6f92", "#ebbcba", "#5aa0b5", "#908caa"] }],
    ["black", "Black", "True black for OLED screens", "#000000", "#0a0a0a", "#141414", "#e8e8e8", "#e8e8e8", "#000000"],
    ["contrast-dark", "High contrast dark", "White on black, yellow", "#000000", "#000000", "#121212", "#ffffff", "#ffd60a", "#000000", { ink: [84, 66], lines: [32, 50] }],
  ],
};
const TH_ALL = [...THEMES.light.map(t => ["light", ...t]), ...THEMES.dark.map(t => ["dark", ...t])];
const thOf = id => TH_ALL.find(t => t[1] === id);
// The secondary and faint greys are the ink mixed into the page: the scheme's share (ink), or more where that would read
// below 4.5:1 (secondary) or 3:1 (faint) on the panels.
function thShare(ink, page, under, from, want) {
  const [a, b, u] = [ink, page, under].map(thRgb), lu = thLum(u);
  for (let p = from; p < 100; p++) {
    const l = thLum(a.map((v, i) => v * p / 100 + b[i] * (1 - p / 100)));
    if ((Math.max(l, lu) + .05) / (Math.min(l, lu) + .05) >= want) return p;
  }
  return 100;
}
function thRule([mode, id, , , page, surface, tint, ink, primary, onPrimary, more = {}]) {
  const d = { ...(mode === "light" ? TH_LIGHT : TH_DARK), ...more }, mix = (p, a, b) => `color-mix(in srgb, ${a} ${p}%, ${b})`, [u1, u2, u3, u4, u5] = d.units;
  const ink2 = thShare(ink, page, tint, d.ink[0], 4.6), ink3 = thShare(ink, page, tint, d.ink[1], 3.05);
  return `[data-scheme="${id}"] { color-scheme: ${mode};
  --page: ${page}; --surface: ${surface}; --tint: ${tint}; --bar: ${mode === "light" ? "var(--tint)" : mix(20, "#000000", "var(--page)")}; --pop: var(--bar);
  --ink: ${ink}; --ink-2: ${mix(ink2, "var(--ink)", "var(--page)")}; --ink-3: ${mix(ink3, "var(--ink)", "var(--page)")}; --on-ink: var(--page);
  --primary: ${primary}; --on-primary: ${onPrimary}; --pill: var(--primary); --on-pill: var(--on-primary);
  --line: ${mix(d.lines[0], "var(--ink)", "var(--page)")}; --line-2: ${mix(d.lines[1], "var(--ink)", "var(--page)")}; --focus: ${d.focus};
  --pop-box: ${mix(50, "var(--surface)", "var(--tint)")}; --on-status: ${d.onStatus}; --pane: var(--tint); --card: var(--tint); --behind: var(--tint);
  --hover: color-mix(in srgb, var(--ink) 6%, transparent); --fill: color-mix(in srgb, var(--ink) 7%, transparent); --fill-2: color-mix(in srgb, var(--ink) 12%, transparent);
  --desk: color-mix(in srgb, var(--ink) 6%, var(--page)); --paper: #ffffff; --paper-filter: ${d.filter}; --scrim: ${d.scrim};
  --ok: ${d.ok}; --ok-soft: ${mix(16, "var(--ok)", "var(--page)")}; --bad: ${d.bad}; --bad-soft: ${mix(16, "var(--bad)", "var(--page)")}; --warn: ${d.warn};
  --u-odu: ${u1}; --u-pw: ${u2}; --u-elec: ${u3}; --u-skills: ${u4}; --u-off: ${u5};
  --shadow-paper: ${d.shadowPaper}; --shadow-pop: ${d.shadowPop}; --edge: ${mode === "dark" ? "var(--line)" : "transparent"};
  --btn-primary-hover: color-mix(in srgb, var(--btn-primary, var(--primary)) 86%, var(--page)); --lb-card-hover: color-mix(in srgb, var(--ink) 4%, var(--lb-card, var(--card)));${Object.entries(d.set || {}).map(([k, v]) => ` --${k}: ${v};`).join("")} }`;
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
  const swatch = id => { const t = thOf(id); return `<span class="theme-dot" style="background:${t[5]};box-shadow:inset 0 0 0 5px ${t[5]},inset 0 0 0 12px ${t[9]}"></span>`; };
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
    case "th-copy": {
      const names = mode => TH_ALL.filter(x => x[0] === mode && TH.stars.has(x[1])).map(x => x[2]).join(", ") || "none";
      const text = `Starred light schemes: ${names("light")}. Starred dark schemes: ${names("dark")}.`;
      return navigator.clipboard?.writeText ? navigator.clipboard.writeText(text).then(() => toast("Copied the starred schemes"), () => toast(text)) : toast(text);
    }
  }
});

// ---------- the colour editor (round 7d, at the top of the Options panel): any part of the site in any colour ----------
// Each part below is a token; an edit sets it on the scheme shown (kept in this browser) over what the scheme gives.
// The Catppuccin schemes pick from their palette by name (so edits can go to the other flavour as they are); any
// scheme can take any colour, at any opacity. Copy gives the whole list as text, to build the scheme from.
const TE_ROLES = [                                         // [token, name, what it colours, the role it takes its colour from until set]
  ["Shared (each part below starts as one of these)", [
    ["page", "Page", "Behind everything"],
    ["pane", "Every panel", "Boxes of controls"],
    ["card", "Every card", "Things in a list"],
    ["behind", "Behind every question", "Round the white sheet"],
    ["surface", "Raised things", "Windows, tick boxes, tabs, mode and level cards…"],
    ["fill", "Buttons, chips and inputs", "Their fill, usually see-through"],
    ["fill-2", "The same, pressed or pointed at", ""],
    ["hover", "Menu items pointed at", ""],
    ["primary", "Accent", "Main buttons, the current page, what is chosen"],
    ["pill", "Chosen chips and subjects", ""],
    ["line", "Lines", "Separators, edges"],
    ["line-2", "Outlines of controls", "Tick boxes, chips, outlined inputs"],
    ["edge", "Edges of floating things", "Windows, toasts, floating panels, a dragged row (drawn in dark schemes)", "line"]]],
  ["Navigation bar", [
    ["bar", "The bar", "At the top, and at the foot on phones"],
    ["bar-line", "The line under it", "", "line"],
    ["nav-course", "The course button", "", "fill"],
    ["nav-link", "Page links", "", "fill"],
    ["nav-on", "The current page", "", "primary"]]],
  ["Pop-ups and the course picker", [
    ["pop", "Menus", "Every ⋯ menu, the theme and library menus"],
    ["pop-line", "Their edge", "Menus and the course picker", "line"],
    ["picker", "The course picker", "", "pop"],
    ["pop-box", "Subject areas", "The picker's big boxes"],
    ["picker-group", "Subject groups", "The boxes inside them", "surface"],
    ["picker-pill", "Subjects", "", "fill"],
    ["subject-on", "The current subject", "", "pill"],
    ["level-card", "Level cards", "N5 / H / AH", "surface"],
    ["level-on", "The chosen level", "", "primary"]]],
  ["Browse", [
    ["pane-browse", "Filters panel", "", "pane"],
    ["pane-filters", "Boxes in All filters", "", "pane"],
    ["card-browse", "Question cards", "", "card"],
    ["card-pic", "A card's picture", "Behind the question on a card (and in rows)", "card-browse"],
    ["card-line", "The line under a picture", "", "line"],
    ["card-badge", "Marks and star on a picture", "", "surface"],
    ["star-on", "A starred question's star", "", "primary"],
    ["picked", "Picked questions' outline", "In Select", "primary"],
    ["row", "Rows", "The list layout", "card"],
    ["big", "Large previews", "", "card"],
    ["behind-big", "Behind a question in a large preview", "", "behind"],
    ["table", "The table layout", "", "card"],
    ["behind-window", "Behind a question in its window", "", "behind"],
    ["adding", "The Adding to bar", "While adding to a paper", "card"]]],
  ["A question's page", [["behind-page", "Behind the question", "", "behind"]]],
  ["My questions", [
    ["lb-card", "Question cards", "", "card"],
    ["lb-pic", "A card's picture", "", "lb-card"],
    ["lb-line", "The line under a picture", "", "card-line"]]],
  ["Practice", [
    ["pane-practice", "Panels", "Setup, your answer, the marking scheme", "pane"],
    ["mode-card", "Mode cards", "", "surface"],
    ["mode-on", "The chosen mode", "", "primary"],
    ["behind-practice", "Behind a question", "", "behind"],
    ["behind-marking", "Behind the marking scheme", "", "behind"],
    ["behind-sheets", "Behind the data sheets", "", "behind"],
    ["answer", "Answer letters", "Multiple choice", "surface"],
    ["answer-line", "Answer letters' outline", "", "line-2"],
    ["answer-on", "The chosen letter", "", "primary"],
    ["progress", "Progress steps", "A step per question", "fill-2"],
    ["progress-on", "The current question's step", "", "primary"],
    ["mark-line", "Mark buttons' outline", "", "line-2"]]],
  ["Paper builder", [
    ["pane-builder", "Panels", "Contents, layout, the paper", "pane"],
    ["desk", "Behind the pages", ""],
    ["behind-preview", "A row's preview", "", "behind"]]],
  ["Pointed at", [
    ["btn-hover", "Buttons", "", "fill-2"],
    ["btn-primary-hover", "Main buttons", "", "btn-primary"],
    ["ghost-hover", "Plain and icon buttons", "", "hover"],
    ["nav-link-hover", "Page links in the bar", "", "fill-2"],
    ["nav-course-hover", "The course button", "Also while the picker is open", "fill-2"],
    ["menu-hover", "Menu items", "", "hover"],
    ["row-hover", "List rows", "Tables, saved papers, the builder's contents", "hover"],
    ["lb-card-hover", "My questions' cards", "", "lb-card"],
    ["picker-pill-hover", "Subjects in the course picker", "", "fill-2"],
    ["answer-line-hover", "Answer letters' outline", "", "ink"],
    ["mark-line-hover", "Mark buttons' outline", "", "ink-3"],
    ["navitem-line-hover", "Question buttons' outline", "A paper's questions, in Practice", "ink-3"],
    ["mode-line-hover", "Mode cards' outline", "", "line"],
    ["level-line-hover", "Level cards' outline", "", "line"]]],
  ["Edges and lines", [
    ["btn-line", "Buttons' outline", "", "clear"],
    ["field-line", "Inputs' outline", "Search and text boxes", "clear"],
    ["pane-edge", "Panels' outline", "", "clear"],
    ["card-edge", "Cards' outline", "Browse and My questions", "clear"],
    ["float-line", "Floating bars and tools", "Select bars, the builder's tools, Practice's bars, the sheets", "line"],
    ["menu-sep", "Lines between menu items", "", "line"],
    ["picker-sep", "The line under starred courses", "In the course picker", "line"],
    ["sep", "Lines between parts of a window or panel", "", "line"],
    ["row-line", "Lines between rows", "Tables and lists", "line"],
    ["navitem-line", "Question buttons' outline", "A paper's questions, in Practice", "line-2"]]],
  ["Chips, tags and badges", [
    ["chip", "Chips", "Filter chips, before they are chosen", "clear"],
    ["chip-line", "Chips' outline", "", "line-2"],
    ["chip-line-hover", "Chips' outline, pointed at", "", "ink-3"],
    ["chip-ink", "Chips' text", "", "ink"],
    ["chip-on", "Chosen chips", "", "pill"],
    ["chip-x", "Filters in use", "The chips with a ×", "fill"],
    ["tag", "Tags", "Unit, topic and the like on a question", "fill"],
    ["tag-ink", "Tags' text", "", "ink-2"],
    ["badge", "Count badges", "The paper's count in the bar, filters in use", "primary"]]],
  ["Windows and controls", [
    ["window", "Windows", "Share, export, a question opened from Browse…", "surface"],
    ["window-line", "Windows' edge", "", "edge"],
    ["btn", "Buttons", "", "fill"],
    ["btn-primary", "Main buttons", "", "primary"],
    ["input", "Inputs", "Search and text boxes", "fill"],
    ["tabs", "Tabs", "Behind a set of tabs", "fill"],
    ["tab-on", "The chosen tab", "", "surface"],
    ["tickbox", "Tick boxes", "", "surface"],
    ["tickbox-line", "Tick boxes' outline", "", "line-2"],
    ["tick-on", "A ticked box", "", "primary"],
    ["switch-track", "Switches", "Their track, when off", "line-2"],
    ["switch-on", "Switches when on", "", "primary"],
    ["switch-knob", "A switch's knob", "When off", "#ffffff"],
    ["range-rail", "Sliders", "The rail (marks, years)", "line-2"],
    ["range-fill", "Sliders: the range", "And the handles' rims", "primary"],
    ["notice", "Notices", "", "card"],
    ["toast", "Toasts", "The message at the foot", "ink"]]],
  ["Text", [
    ["ink", "Text", ""],
    ["ink-2", "Secondary text", "Labels, descriptions, counts"],
    ["ink-3", "Faint text", "Hints, placeholders, small numbers"],
    ["on-primary", "Text on the accent", ""],
    ["on-pill", "Text on a chosen chip", ""],
    ["on-status", "Text on green, red, yellow and focus", ""],
    ["on-ink", "Text on a toast", ""]]],
  ["Marks and warnings", [["ok", "Success", "Full marks, right answers"], ["bad", "Errors", "Lost marks, wrong answers"], ["warn", "Warnings", ""]]],
  ["Units", [["u-odu", "Our Dynamic Universe", ""], ["u-pw", "Particles and Waves", ""], ["u-elec", "Electricity", ""], ["u-skills", "Skills", ""], ["u-off", "Off-spec", ""]]],
  ["Other", [["focus", "Focus outline", "Round whatever the keyboard is on"], ["selection", "Selected text", ""], ["caret", "Text cursor", ""], ["scrim", "Dimming behind a window", ""]]],
];
// The parts the user has been through (in the colours they pasted, 2026-10-16): hidden in the editor until asked for.
const TE_DONE = new Set(`page pane card behind surface fill fill-2 hover primary pill line line-2 bar nav-course nav-link nav-on pop picker pop-box picker-group picker-pill subject-on level-card level-on pane-browse pane-filters card-browse card-pic card-line card-badge row big behind-big table behind-window adding behind-page lb-card lb-pic lb-line
  pane-practice mode-card mode-on behind-practice behind-marking behind-sheets answer pane-builder desk behind-preview window btn btn-primary input tabs tab-on tickbox chip-on notice toast ink ink-2 ink-3 on-primary on-pill on-status on-ink ok bad warn u-odu u-pw u-elec u-skills u-off focus selection caret scrim`.split(/\s+/));
const TE_BY = Object.fromEntries(TE_ROLES.flatMap(([g, rs]) => rs.map(r => [r[0], [...r.slice(0, 3), r[3], g]])));
const teAs = tok => {                                       // (what an unset role follows: a role, nothing, or a fixed colour)
  if (tok === "clear") return "nothing (see-through)";
  if (tok[0] === "#") return tok === "#ffffff" ? "white" : tok;
  const [, l, , , g] = TE_BY[tok]; return g.startsWith("Shared") || g === l ? l : `${l} (${g})`;
};
const TE = { edits: (() => { try { return JSON.parse(localStorage.getItem(`${STORE}-edits`) || "{}"); } catch { return {}; } })(), open: null, shut: new Set(),
             showDone: (() => { try { return localStorage.getItem(`${STORE}-showdone`) === "1"; } catch { return false; } })() };
document.head.insertAdjacentHTML("beforeend", `<style id="theme-edits"></style>`);
const teCss = (id, { c, a = 100 }) => ctpColour(ctpFlavour(id), [c, a]);
function teApply() {                                       // (over the scheme's rule, on the page and its previews)
  for (const id of Object.keys(TE.edits)) if (!Object.keys(TE.edits[id]).length) delete TE.edits[id];
  $("#theme-edits").textContent = Object.entries(TE.edits).map(([id, ed]) =>
    `[data-scheme="${id}"][data-scheme] { ${Object.entries(ed).map(([k, v]) => `--${k}: ${teCss(id, v)};`).join(" ")} }`).join("\n");
  try { localStorage.setItem(`${STORE}-edits`, JSON.stringify(TE.edits)); } catch {}
}
teApply();
let teProbe;
function teNow(id, tok) {     // { c, a, edited, from }: the edit; the guide's; what shows; else the role it comes from (null: the system's)
  const ed = TE.edits[id]?.[tok], fl = ctpFlavour(id), parent = TE_BY[tok]?.[3];
  if (ed) return { ...ed, edited: true };
  const g = fl && ctpRole(fl, tok);
  if (g) { const [c, a = 100] = Array.isArray(g) ? g : [g]; return { c, a }; }
  if (parent && !getComputedStyle(document.documentElement).getPropertyValue(`--${tok}`).trim()) {
    const v = parent === "clear" ? { c: "#000000", a: 0 } : parent[0] === "#" ? { c: parent, a: 100 } : teNow(id, parent);
    return v && { c: v.c, a: v.a, from: parent };
  }
  if (!getComputedStyle(document.documentElement).getPropertyValue(`--${tok}`).trim()) return null;
  teProbe ??= document.body.appendChild(Object.assign(document.createElement("i"), { hidden: true }));
  teProbe.style.color = `var(--${tok})`;
  const v = getComputedStyle(teProbe).color, k = v.startsWith("color(") ? 255 : 1, n = v.replace("srgb", "").match(/[\d.]+/g).map(Number);
  return { c: `#${n.slice(0, 3).map(x => Math.round(x * k).toString(16).padStart(2, "0")).join("")}`, a: Math.round((n[3] ?? 1) * 100) };
}
function teName(id, { c, a = 100 }) {
  if (!a) return "None";
  const fl = ctpFlavour(id), hex = (CTP[fl]?.[c] || c).toLowerCase();
  const name = CTP_NAMES.find(([k]) => k === c)?.[1] || (fl && CTP_NAMES.find(([k]) => CTP[fl][k] === hex)?.[1]) || hex.toUpperCase();
  return a < 100 ? `${name} at ${a}%` : name;
}
function teSwatches(id) {                                  // (Catppuccin: its palette; any other scheme: its own colours, white and black)
  const fl = ctpFlavour(id);
  if (fl) return CTP_NAMES.map(([k, l]) => [k, l, CTP[fl][k]]);
  const [mode, , , , page, surface, tint, ink, primary, onPrimary, more = {}] = thOf(id), d = { ...(mode === "light" ? TH_LIGHT : TH_DARK), ...more };
  const all = [["Page", page], ["Surface", surface], ["Panels", tint], ["Text", ink], ["Accent", primary], ["On the accent", onPrimary], ["Focus", d.focus],
    ["Success", d.ok], ["Errors", d.bad], ["Warnings", d.warn], ...d.units.map((u, i) => [`Unit ${i + 1}`, u]), ["White", "#ffffff"], ["Black", "#000000"]];
  return all.filter(([, h], i) => all.findIndex(x => x[1] === h) === i).map(([l, h]) => [h, l, h]);
}
function teRow(id, [tok, label, hint]) {
  const v = teNow(id, tok), open = TE.open === tok;
  return `<div class="te-row${v?.edited ? " edited" : ""}${TE_DONE.has(tok) ? " done" : ""}">
    <button class="te-cur" data-act="te-open" data-v="${tok}" aria-expanded="${open}"><i class="te-sw" style="--c:${v ? teCss(id, v) : "transparent"}"></i>
      <span class="te-label"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span><em>${v ? teName(id, v) : "The system's"}${v?.from && v.from !== "clear" ? `<small>as ${teAs(v.from)}</small>` : ""}</em></button>
    <button class="te-ic" data-act="te-show" data-v="${tok}" title="Show where it is" aria-label="Show where: ${label}">${icon("eye")}</button>
    ${v?.edited ? `<button class="te-ic" data-act="te-reset" data-v="${tok}" title="Back to the scheme's" aria-label="Put back: ${label}">${icon("undo")}</button>` : ""}
  </div>${open ? tePicker(id, tok, v) : ""}`;
}
function tePicker(id, tok, v) {
  const fl = ctpFlavour(id), sws = teSwatches(id);
  const sw = ([k, l, hex]) => `<button class="te-swatch" data-act="te-pick" data-v="${tok}" data-c="${k}" title="${l}" aria-label="${l}" aria-pressed="${k === v?.c}" style="--c:${hex}"></button>`;
  return `<div class="te-pick">${(fl ? [sws.slice(0, 14), sws.slice(14)] : [sws]).map(g => `<div class="te-sws">${g.map(sw).join("")}</div>`).join("")}
    <div class="te-field"><button class="te-btn te-none" data-act="te-none" data-v="${tok}" aria-pressed="${v?.a === 0}">None</button><span>no colour at all (opacity 0)</span></div>
    <label class="te-field">Any colour <input type="color" data-te-custom="${tok}" value="${v ? (CTP[fl]?.[v.c] || v.c) : "#000000"}"></label>
    <label class="te-field">Opacity <input type="range" min="0" max="100" data-te-alpha="${tok}" value="${v?.a ?? 100}"><output>${v?.a ?? 100}%</output></label></div>`;
}
function teFill() {
  const box = $("#te");
  if (!box) return;
  const id = document.documentElement.dataset.scheme, fl = ctpFlavour(id), n = Object.keys(TE.edits[id] || {}).length, other = fl && `ctp-${fl === "latte" ? "mocha" : "latte"}`;
  const need = new Set();                                  // (parts been through stay in view while a part not yet seen follows them)
  for (const [tok, , , parent] of Object.values(TE_BY)) if (!TE_DONE.has(tok)) for (let p = parent; TE_BY[p]; p = TE_BY[p][3]) need.add(p);
  const hidden = [...TE_DONE].filter(t => !need.has(t)).length;
  box.innerHTML = `<h3>Colours of this scheme</h3>
    <p>Editing <b>${esc(thOf(id)[2])}</b>, the scheme on screen (the theme menu switches light and dark). Open a part to pick its colour; the site
      changes as you go. The eye shows where a part is.</p>
    <div class="te-tools"><button class="opts-copy" data-act="te-copy">${icon("copy")}Copy my colours</button>
      ${n ? `<button class="te-btn" data-act="te-reset-all">Undo all ${n}</button>` : ""}
      ${other && n ? `<button class="te-btn" data-act="te-same" data-v="${other}">Same in ${thOf(other)[2].split(",")[0]}</button>` : ""}</div>
    <textarea id="te-text" readonly rows="4" hidden aria-label="Your colours"></textarea>
    <button class="te-btn te-donebtn" data-act="te-done" aria-pressed="${TE.showDone}">${TE.showDone ? `Hide the ${hidden} parts you have been through` : `Show the ${hidden} other parts you have been through`}</button>
    ${TE_ROLES.map(([g, rs]) => [g, rs.filter(r => TE.showDone || !TE_DONE.has(r[0]) || need.has(r[0]))]).filter(([, rs]) => rs.length).map(([g, rs]) =>
      `<details class="te-group" data-g="${esc(g)}" ${TE.shut.has(g) ? "" : "open"}><summary>${g}</summary>${rs.map(r => teRow(id, r)).join("")}</details>`).join("")}`;
}
let teShowing = null;
function teShow(tok) {                                     // (the part in a loud pink for a moment)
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
    case "te-pick": return teSet(id, tok, { c: t.dataset.c, a: teNow(id, tok)?.a || 100 });      // (a colour picked shows, even after None)
    case "te-none": return teSet(id, tok, { c: teNow(id, tok)?.c ?? "#000000", a: 0 });
    case "te-reset": delete TE.edits[id]?.[tok]; teApply(); return teFill();
    case "te-reset-all": delete TE.edits[id]; teApply(); return teFill();
    case "te-same": TE.edits[tok] = { ...TE.edits[id] }; teApply(); return toast(`${thOf(tok)[2]} now has these colours too`);
    case "te-show": return teShow(tok);
    case "te-done": TE.showDone = !TE.showDone; try { localStorage.setItem(`${STORE}-showdone`, TE.showDone ? "1" : "0"); } catch {} return teFill();
    case "te-copy": {
      const lines = TE_ROLES.map(([g, rs]) => `${g} — ${rs.map(([k, l]) => { const v = teNow(id, k);
        return `${l}: ${v ? teName(id, v) : "the system's"}${v?.edited ? " (changed)" : v?.from && v.from !== "clear" ? ` (as ${teAs(v.from)})` : ""}`; }).join("; ")}`);
      const text = `${thOf(id)[2]}\n${lines.join("\n")}`, area = $("#te-text");
      area.hidden = false; area.value = text; area.select();
      return navigator.clipboard?.writeText(text).then(() => toast("Copied the colours"), () => {});
    }
  }
});
document.addEventListener("input", ev => {                 // (live while a colour or the opacity is dragged; drawn again on change)
  const el = ev.target, tok = el.dataset.teCustom || el.dataset.teAlpha;
  if (!tok) return;
  const id = document.documentElement.dataset.scheme, now = teNow(id, tok) || { c: "#000000", a: 100 };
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
