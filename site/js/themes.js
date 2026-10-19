// The colour schemes. Every scheme is a palette, Catppuccin's way: twelve neutrals from the page to the text (Base,
// Mantle, Crust, Surface 0-2, Overlay 0-2, Subtext 0-1, Text), an accent and what goes on it, the status colours, six
// colours for a course's units in order (and a grey for one off the course) and the text cursor. The stylesheets name
// the palette (structure.css says which part takes which), so every scheme colours the site the same way. Catppuccin
// Latte and Mocha are their own palettes; every other scheme gives its page, text and accent (a light one its panels
// too, as Mantle), and the rest of its neutrals are worked out as Catppuccin's are: Mantle and Crust a step and two
// below the page, the Surfaces, Overlays and Subtexts the text mixed into the page at Mocha's shares (a dark scheme) or
// Latte's (a light one). Each scheme is a CSS rule on [data-scheme]. The theme menu chooses light, dark or as the device
// is set, and the scheme used for each (kept in this browser).

const thRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const thLum = c => c.map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const thHex = c => `#${c.map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;
const thMix = (a, b, p) => { const [x, y] = [thRgb(a), thRgb(b)]; return thHex(x.map((v, i) => v * p / 100 + y[i] * (1 - p / 100))); };   // (p% of a in b)
const thContrast = (a, b) => { const [x, y] = [thLum(thRgb(a)), thLum(thRgb(b))].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const TH_NEUTRALS = ["base", "mantle", "crust", "surface0", "surface1", "surface2", "overlay0", "overlay1", "overlay2", "subtext0", "subtext1", "text"];
const TH_STEPS = {                                         // (the text's share in the page, as in Mocha for a dark scheme and Latte for a light one)
  dark: { surface0: 11, surface1: 22, surface2: 33, overlay0: 44.5, overlay1: 55.5, overlay2: 66.7, subtext0: 77.7, subtext1: 89 },
  light: { surface0: 20.4, surface1: 30.3, surface2: 40.2, overlay0: 50.1, overlay1: 60.4, overlay2: 70.3, subtext0: 80.2, subtext1: 90.1 } };
const TH_LIGHT = { ok: "#17803d", bad: "#c53030", warn: "#b26b00", units: ["#4a6fd8", "#b04c99", "#c27a1a", "#2a8f66", "#7c5cd6", "#1f8a99"], off: "#8a9099" };   // (where a scheme gives none)
const TH_DARK = { ok: "#5cc98a", bad: "#ff7b72", warn: "#f0b04f", units: ["#8aa6ff", "#e690d4", "#eeb064", "#66cfa1", "#b4a0ff", "#5ccfe0"], off: "#a3a8b0" };
const CTP_NAMES = ["rosewater", "flamingo", "pink", "mauve", "red", "maroon", "peach", "yellow", "green", "teal", "sky", "sapphire", "blue", "lavender",
                   "text", "subtext1", "subtext0", "overlay2", "overlay1", "overlay0", "surface2", "surface1", "surface0", "base", "mantle", "crust"];
const CTP = Object.fromEntries(Object.entries({
  latte: "dc8a78 dd7878 ea76cb 8839ef d20f39 e64553 fe640b df8e1d 40a02b 179299 04a5e5 209fb5 1e66f5 7287fd 4c4f69 5c5f77 6c6f85 7c7f93 8c8fa1 9ca0b0 acb0be bcc0cc ccd0da eff1f5 e6e9ef dce0e8",
  mocha: "f5e0dc f2cdcd f5c2e7 cba6f7 f38ba8 eba0ac fab387 f9e2af a6e3a1 94e2d5 89dceb 74c7ec 89b4fa b4befe cdd6f4 bac2de a6adc8 9399b2 7f849c 6c7086 585b70 45475a 313244 1e1e2e 181825 11111b",
}).map(([fl, hs]) => [fl, Object.fromEntries(hs.split(" ").map((h, i) => [CTP_NAMES[i], `#${h}`]))]));

// The schemes: [id, name, note, page, text, accent, on the accent, {more}]. more.ctp a Catppuccin flavour (the whole
// palette from it); more.flip Mantle and Surface 0 trading places on every Mantle background but the bar (below);
// more.mantle and more.crust given outright (a dark scheme's Mantle otherwise as far below the page as Mocha's shows, at
// least); more.steps other shares; ok, bad, warn, units, off and caret where the scheme has its own. Every scheme's
// accent and the text on it reach 4.5:1.
const THEMES = {
  light: [
    ["default-light", "Default", "White, grey panels, black accent", "#ffffff", "#16181b", "#16181b", "#ffffff", { mantle: "#f2f3f5" }],
    ["latte", "Catppuccin Latte", "Catppuccin's light flavour, mauve", "#eff1f5", "#4c4f69", "#8839ef", "#eff1f5", { ctp: "latte" }],
    ["mist", "Mist", "A blue-grey page, blue", "#f5f7fa", "#1b2433", "#2563eb", "#ffffff", { mantle: "#e9edf3" }],
    ["daylight", "Daylight", "Crisp white, blue", "#ffffff", "#1f2328", "#0969da", "#ffffff", { mantle: "#f6f8fa" }],
    ["sage", "Sage", "Soft green-grey, green", "#f8faf7", "#1c2a20", "#2f7d4f", "#ffffff", { mantle: "#ecf1e9" }],
    ["sand", "Sand", "Cream, brown ink, terracotta", "#fcf9f2", "#2a2118", "#b4541a", "#ffffff", { mantle: "#f2ebdd" }],
    ["rose", "Rose", "Blush panels, rose", "#fffafa", "#2a1a1f", "#be185d", "#ffffff", { mantle: "#f7ebed" }],
    ["nord-light", "Nord light", "Snow storm greys, frost blue", "#eceff4", "#2e3440", "#526d90", "#eceff4",
      { mantle: "#e3e7ee", ok: "#5a7f43", bad: "#bf616a", warn: "#b8812f", units: ["#5e81ac", "#b48ead", "#d08770", "#6f9c5a", "#4c8a89", "#a37a2c"], off: "#4c566a" }],
    ["rose-pine-dawn", "Rosé Pine Dawn", "Parchment, iris", "#faf4ed", "#575279", "#766893", "#faf4ed",
      { mantle: "#f2e9e1", ok: "#286983", bad: "#b4637a", warn: "#c88521", units: ["#286983", "#b4637a", "#d7827e", "#56949f", "#907aa9", "#ea9d34"], off: "#9893a5" }],
  ],
  dark: [
    ["default-dark", "Default", "Cool dark greys, indigo", "#111318", "#e4e7ee", "#818cf8", "#0e1020", { flip: true }],
    ["mocha", "Catppuccin Mocha", "Catppuccin's dark flavour, mauve", "#1e1e2e", "#cdd6f4", "#cba6f7", "#1e1e2e", { ctp: "mocha" }],
    ["mocha-flipped", "Catppuccin Mocha, flipped", "Mocha with its panels and cards in Surface 0", "#1e1e2e", "#cdd6f4", "#cba6f7", "#1e1e2e", { ctp: "mocha", flip: true }],
    ["midnight", "Midnight", "Deep navy, bright blue", "#0f172a", "#e2e8f0", "#60a5fa", "#0b1220", { flip: true }],
    ["espresso", "Espresso", "Dark brown, amber", "#18130f", "#f0e6dc", "#f59e0b", "#1f1300", { flip: true }],
    ["nord", "Nord", "Polar night greys, frost", "#2e3440", "#eceff4", "#88c0d0", "#2e3440",
      { flip: true, ok: "#a3be8c", bad: "#bf616a", warn: "#ebcb8b", units: ["#81a1c1", "#b48ead", "#d08770", "#a3be8c", "#8fbcbb", "#ebcb8b"], off: "#7b88a1" }],
    ["tokyo-night", "Tokyo Night", "Night blue, soft blue", "#1a1b26", "#c0caf5", "#7aa2f7", "#1a1b26",
      { flip: true, ok: "#9ece6a", bad: "#f7768e", warn: "#e0af68", units: ["#7aa2f7", "#bb9af7", "#ff9e64", "#9ece6a", "#7dcfff", "#e0af68"], off: "#737aa2" }],
    ["rose-pine", "Rosé Pine", "Dark violet base, iris", "#191724", "#e0def4", "#c4a7e7", "#191724",
      { flip: true, ok: "#9ccfd8", bad: "#eb6f92", warn: "#f6c177", units: ["#9ccfd8", "#eb6f92", "#ebbcba", "#5aa0b5", "#c4a7e7", "#f6c177"], off: "#908caa" }],
  ],
};
const TH_ALL = [...THEMES.light.map(t => ["light", ...t]), ...THEMES.dark.map(t => ["dark", ...t])];
const thOf = id => TH_ALL.find(t => t[1] === id);
function thPalette([mode, , , , page, ink, accent, onAccent, more = {}]) {
  if (more.ctp) {                                         // (secondary and faint text a step stronger where the palette's read too faint on
    const P = CTP[more.ctp], ok = (a, n) => thContrast(P[a], P.mantle) >= n;   //  Mantle: Latte's Subtext 0 and Overlay 1)
    return { ...Object.fromEntries(TH_NEUTRALS.map(k => [k, P[k]])), subtext0: ok("subtext0", 4.5) ? P.subtext0 : P.subtext1,
             overlay1: ok("overlay1", 3) ? P.overlay1 : P.overlay2, accent: P.mauve, "on-accent": P.base, ok: P.green, bad: P.red, warn: P.yellow,
             units: [P.blue, P.pink, P.peach, P.green, P.teal, P.yellow], off: P.overlay2, caret: P.rosewater };
  }
  const d = { ...(mode === "light" ? TH_LIGHT : TH_DARK), ...more }, steps = { ...TH_STEPS[mode], ...more.steps }, p = { base: page, text: ink };
  for (const [k, share] of Object.entries(steps)) p[k] = thMix(ink, page, share);
  p.mantle = more.mantle || (mode === "light" ? thMix(ink, page, 4.9) : thMix("#000000", page, 20));
  for (let share = 20; mode === "dark" && !more.mantle && thContrast(p.mantle, page) < 1.06 && share < 60;) p.mantle = thMix("#000000", page, ++share);   // (panels show on a very dark page)
  p.crust = more.crust || (mode === "light" ? thMix(ink, page, 10.5) : thMix("#000000", page, 42));
  for (const [k, want] of [["subtext0", 4.5], ["overlay1", 3]])   // (secondary and faint text stay readable on the panels)
    for (let share = steps[k]; thContrast(p[k], p.mantle) < want && share < 100;) p[k] = thMix(ink, page, ++share);
  return { ...p, accent, "on-accent": onAccent, ok: d.ok, bad: d.bad, warn: d.warn, units: d.units, off: d.off, caret: d.caret || accent };
}
const TH_PAL = Object.fromEntries(TH_ALL.map(t => [t[1], thPalette(t)]));
// A flipped scheme: every Mantle background but the bar takes Surface 0, what takes Surface 0 in it Base (a chosen tab
// there Surface 0), and what is pointed at there Mantle.
const TH_FLIPPED = `.panel, .bd-side, .card, .card-thumb, .lb-card, .b-table-wrap, .notice, .b-adding, .dialog, .pop.cp, .cp-sub,
  .desk, .pr-sheets-body, .bd-canvas, .bd-rowpv, .hm-card, .hm-course`;
function thRule([mode, id, , , , , , , more = {}]) {
  const p = TH_PAL[id], light = mode === "light", a = (c, n) => `color-mix(in srgb, var(--${c}) ${n}%, transparent)`, sh = light ? "text" : "crust";
  return `[data-scheme="${id}"] { color-scheme: ${mode};
  ${TH_NEUTRALS.map(k => `--${k}: ${p[k]};`).join(" ")}
  --accent: ${p.accent}; --on-accent: ${p["on-accent"]}; --ok: ${p.ok}; --bad: ${p.bad}; --warn: ${p.warn}; --caret: ${p.caret};
  --surface0-page: var(--${light ? "mantle" : "surface0"}); --surface0-mantle: var(--${light ? "base" : "surface0"}); --mantle-page: var(--mantle);
  --hover-on-mantle: var(--${light ? "mantle" : "surface1"});        /* (what is filled Surface 0, pointed at, where that has turned Base: Mantle) */   /* (Surface 0 on Base and on Mantle: in */
  --tab-on-mantle: var(--${light ? "surface0" : "base"});           /*  a light scheme Mantle and Base, a chosen tab on Base track its Surface 0) */
  ${p.units.map((c, i) => `--u-${i + 1}: ${c};`).join(" ")} --u-off: ${p.off};
  --scrim: ${light ? a("text", 40) : a("crust", 60)}; --paper-filter: ${light ? "none" : "brightness(.92)"};
  --shadow-paper: ${light ? `0 0 0 1px ${a(sh, 8)}, 0 2px 8px ${a(sh, 10)}` : `0 0 0 1px ${a(sh, 60)}, 0 6px 20px ${a(sh, 55)}`};
  --shadow-pop: ${light ? `0 4px 12px ${a(sh, 14)}, 0 16px 40px ${a(sh, 18)}` : `0 16px 40px ${a(sh, 70)}`}; }${more.flip ? `
[data-scheme="${id}"] :is(${TH_FLIPPED}) { --mantle: var(--surface0-page); --surface0: var(--base); --tab-on: var(--surface0-page);
  --hover-btn: var(--mantle-page); --hover-row: var(--mantle-page); --card-hover: color-mix(in srgb, var(--text) 4%, var(--surface0-page)); }` : ""}`;
}
document.head.insertAdjacentHTML("beforeend", `<style id="themes">${TH_ALL.map(thRule).join("\n")}</style>`);

// ---------- which scheme shows: the theme menu's mode (light, dark, as the device is set) and the scheme for each ----------
const thChosen = store.get("scheme", {});                  // (only what was chosen in the menu, so a new default shows)
const TH = { mode: "system", light: THEMES.light[0][0], dark: THEMES.dark[0][0], font: "IBM Plex Sans", ...thChosen };   // (each list's first the default)
const thDevice = matchMedia("(prefers-color-scheme: dark)");
const thPick = mode => thOf(TH[mode]) ? TH[mode] : THEMES[mode][0][0];
function applyTheme() {
  const dark = TH.mode === "dark" || (TH.mode === "system" && thDevice.matches);
  document.documentElement.dataset.scheme = thPick(dark ? "dark" : "light");
}
const thChoose = changes => { Object.assign(TH, changes); Object.assign(thChosen, changes); store.set("scheme", thChosen); };
thDevice.addEventListener("change", () => { if (TH.mode === "system") { applyTheme(); navbar(); } });
function setTheme(mode) { thChoose({ mode }); applyTheme(); navbar(); }
function setScheme(id) {                                   // (the scheme for its mode, shown at once)
  const mode = thOf(id)[0], shown = TH.mode === mode || (TH.mode === "system" && thDevice.matches === (mode === "dark"));
  thChoose(shown ? { [mode]: id } : { [mode]: id, mode });
  closePop();
  applyTheme();
  navbar();
}
// ---------- the site's font, to try others (the theme menu): Google Fonts' families, each one's stylesheet loaded the
// first time it is shown (the site's own by page.html); the questions keep sqa-font ----------
const TH_FONTS = [   // [family, its weights there (none: the device's own font)]
  ["IBM Plex Sans", "400;500;600;700"], ["Inter", "400;500;600;700"], ["Source Sans 3", "400;500;600;700"], ["Noto Sans", "400;500;600;700"],
  ["Open Sans", "400;500;600;700"], ["Lato", "400;700"], ["Roboto", "400;500;600;700"], ["Work Sans", "400;500;600;700"], ["DM Sans", "400;500;600;700"],
  ["Manrope", "400;500;600;700"], ["Plus Jakarta Sans", "400;500;600;700"], ["Figtree", "400;500;600;700"], ["Outfit", "400;500;600;700"],
  ["Nunito Sans", "400;500;600;700"], ["Atkinson Hyperlegible Next", "400;500;600;700"], ["Lexend", "400;500;600;700"], ["Public Sans", "400;500;600;700"],
  ["Red Hat Text", "400;500;600;700"], ["Rubik", "400;500;600;700"], ["Poppins", "400;500;600;700"], ["Fira Sans", "400;500;600;700"],
  ["Merriweather Sans", "400;500;600;700"], ["Libre Franklin", "400;500;600;700"], ["Onest", "400;500;600;700"], ["Source Serif 4", "400;500;600;700"],
  ["Literata", "400;500;600;700"], ["System font", null]];
const thFontCss = new Map([["IBM Plex Sans", Promise.resolve()]]);
const fontCss = ([family, weights]) => weights ? thFontCss.get(family) || thFontCss.set(family, new Promise(ok => document.head.appendChild(Object.assign(document.createElement("link"),
  { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weights}&display=swap`, onload: ok, onerror: ok })))).get(family) : Promise.resolve();
const fontOf = family => TH_FONTS.find(f => f[0] === family) || TH_FONTS[0];
const fontStack = ([family, weights]) => `${weights ? `"${family}", ` : ""}system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
function applyFont() {                                     // (done once its faces are in: what is measured can be measured again)
  const f = fontOf(TH.font);
  document.documentElement.style.setProperty("--font", fontStack(f));
  return fontCss(f).then(() => f[1] && Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 16px "${f[0]}"`)))).catch(() => {});
}
applyFont().then(() => { if ($("#navbar")?.childElementCount) measureNav(); });   // (at once, before the page is drawn)
function setFont(family) {                                 // (the menu kept open to try the next)
  thChoose({ font: family });
  refillPop(themePop());
  applyFont().then(() => { measureNav(); if (state.page !== "edit") redraw(); });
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
    ${fontsHtml()}</div>`;
}
// the fonts in the menu: each with a star (the starred first) and Remove (out of the list till shown again), kept in this browser
const thMarks = { starred: [], removed: [], ...store.get("font-marks", {}) };
let thShowRemoved = false;
function fontsHtml() {
  const has = (k, f) => thMarks[k].includes(f[0]);
  const shown = [...TH_FONTS.filter(f => has("starred", f)), ...TH_FONTS.filter(f => !has("starred", f))].filter(f => thShowRemoved || !has("removed", f));
  const row = f => { fontCss(f); const on = fontOf(TH.font)[0] === f[0], star = has("starred", f), out = has("removed", f), v = esc(f[0]);
    return `<div class="th-frow${out ? " out" : ""}${star ? " starred" : ""}"><button class="pop-item th-fitem" data-act="set-font" data-v="${v}" aria-current="${on}" style="font-family:${esc(fontStack(f))}"><span class="pi-main">${v}</span>${on ? icon("check") : ""}</button>
      ${iconbtn(star ? "starfill" : "star", star ? "Unstar" : "Star", `data-act="font-mark" data-k="starred" data-v="${v}" aria-pressed="${star}"`, "th-fact th-fstar")}${iconbtn(out ? "undo" : "x", out ? "Bring back" : "Remove", `data-act="font-mark" data-k="removed" data-v="${v}"`, "th-fact")}</div>`; };
  const n = thMarks.removed.length;
  return `<div class="pop-sep"><div class="th-fhead"><h4 class="th-mh">Font</h4>${n ? `<button class="btn-text th-fshow" data-act="font-show-removed">${thShowRemoved ? "Hide" : "Show"} ${n} removed</button>` : ""}</div>
    <div class="th-fonts">${shown.map(row).join("")}</div></div>`;
}
function markFont(k, family) {                             // (star or remove a font, or undo it; the menu drawn again)
  thMarks[k] = thMarks[k].includes(family) ? thMarks[k].filter(x => x !== family) : [...thMarks[k], family];
  if (!thMarks.removed.length) thShowRemoved = false;
  store.set("font-marks", thMarks);
  refillPop(themePop());
}
