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

// The schemes: [id, name, page, text, accent, on the accent, {more}]. more.ctp a Catppuccin flavour (the whole
// palette from it); more.flip Mantle and Surface 0 trading places on every Mantle background but the bar (below);
// more.mantle and more.crust given outright (a dark scheme's Mantle otherwise as far below the page as Mocha's shows, at
// least); more.steps other shares; ok, bad, warn, units, off and caret where the scheme has its own. Every scheme's
// accent and the text on it reach 4.5:1.
const THEMES = {
  light: [
    ["default-light", "Default", "#ffffff", "#16181b", "#16181b", "#ffffff", { mantle: "#f2f3f5" }],
    ["latte", "Catppuccin Latte", "#eff1f5", "#4c4f69", "#8839ef", "#eff1f5", { ctp: "latte" }],
    ["sage", "Sage", "#f8faf7", "#1c2a20", "#2f7d4f", "#ffffff", { mantle: "#ecf1e9" }],
    ["sand", "Sand", "#fcf9f2", "#2a2118", "#b4541a", "#ffffff", { mantle: "#f2ebdd" }],
    ["rose", "Rose", "#fffafa", "#2a1a1f", "#be185d", "#ffffff", { mantle: "#f7ebed" }],
    ["nord-light", "Nord light", "#eceff4", "#2e3440", "#526d90", "#eceff4",
      { mantle: "#e3e7ee", ok: "#5a7f43", bad: "#bf616a", warn: "#b8812f", units: ["#5e81ac", "#b48ead", "#d08770", "#6f9c5a", "#4c8a89", "#a37a2c"], off: "#4c566a" }],
    ["rose-pine-dawn", "Rosé Pine Dawn", "#faf4ed", "#575279", "#766893", "#faf4ed",
      { mantle: "#f2e9e1", ok: "#286983", bad: "#b4637a", warn: "#c88521", units: ["#286983", "#b4637a", "#d7827e", "#56949f", "#907aa9", "#ea9d34"], off: "#9893a5" }],
  ],
  dark: [
    ["default-dark", "Default", "#111318", "#e4e7ee", "#818cf8", "#0e1020", { flip: true }],
    ["mocha", "Catppuccin Mocha", "#1e1e2e", "#cdd6f4", "#cba6f7", "#1e1e2e", { ctp: "mocha", flip: true }],
    ["midnight", "Midnight", "#0f172a", "#e2e8f0", "#60a5fa", "#0b1220", { flip: true }],
    ["espresso", "Espresso", "#18130f", "#f0e6dc", "#f59e0b", "#1f1300", { flip: true }],
    ["nord", "Nord", "#2e3440", "#eceff4", "#88c0d0", "#2e3440",
      { flip: true, ok: "#a3be8c", bad: "#bf616a", warn: "#ebcb8b", units: ["#81a1c1", "#b48ead", "#d08770", "#a3be8c", "#8fbcbb", "#ebcb8b"], off: "#7b88a1" }],
    ["tokyo-night", "Tokyo Night", "#1a1b26", "#c0caf5", "#7aa2f7", "#1a1b26",
      { flip: true, ok: "#9ece6a", bad: "#f7768e", warn: "#e0af68", units: ["#7aa2f7", "#bb9af7", "#ff9e64", "#9ece6a", "#7dcfff", "#e0af68"], off: "#737aa2" }],
    ["rose-pine", "Rosé Pine", "#191724", "#e0def4", "#c4a7e7", "#191724",
      { flip: true, ok: "#9ccfd8", bad: "#eb6f92", warn: "#f6c177", units: ["#9ccfd8", "#eb6f92", "#ebbcba", "#5aa0b5", "#c4a7e7", "#f6c177"], off: "#908caa" }],
  ],
};
const TH_ALL = [...THEMES.light.map(t => ["light", ...t]), ...THEMES.dark.map(t => ["dark", ...t])];
const thOf = id => TH_ALL.find(t => t[1] === id);
// Text in a faint or a status colour held to 4.5:1 on the page, the panels and Surface 0: the colour
// mixed a step at a time towards the scheme's text until it reads there (borders and icons keep the colour itself, 3:1)
function thInk(c, text, backs) {
  for (let s = 0; s <= 100; s += 4) { const x = s ? thMix(text, c, s) : c; if (backs.every(b => thContrast(x, b) >= 4.5)) return x; }
  return text;
}
// A mark's colour by its grade (Practice: prGrade): A from 85% the scheme's ok, A from 70% it towards warn, B and C between
// warn and bad, D and below bad; text, so inks too
const TH_GRADES = ["a1", "a2", "b", "c", "d"];
const thGrades = p => ({ a1: p.ok, a2: thMix(p.ok, p.warn, 80), b: thMix(p.warn, p.bad, 80), c: thMix(p.bad, p.warn, 65), d: p.bad });
const thInks = p => ({ faint: thInk(p.overlay1, p.text, [p.base, p.mantle, p.surface0]),
                       ...Object.fromEntries(["ok", "bad", "warn"].map(k => [`${k}-ink`, thInk(p[k], p.text, [p.base, p.mantle, p.surface0])])),
                       ...Object.fromEntries(Object.entries(thGrades(p)).map(([g, c]) => [`g-${g}`, thInk(c, p.text, [p.base, p.mantle, p.surface0])])) });
function thPalette(t) { const p = thColours(t); return { ...p, ...thInks(p) }; }
function thColours([mode, , , page, ink, accent, onAccent, more = {}]) {
  if (more.ctp) {                                         // (secondary and faint text a step stronger where the palette's read too faint on
    const P = CTP[more.ctp], ok = (a, n) => thContrast(P[a], P.mantle) >= n;   //  Mantle and Surface 0: Latte's Subtext 0 and Overlay 1)
    return { ...Object.fromEntries(TH_NEUTRALS.map(k => [k, P[k]])), subtext0: thInk(P.subtext0, P.text, [P.mantle, P.surface0]),
             overlay1: ok("overlay1", 3) ? P.overlay1 : P.overlay2, accent: P.mauve, "on-accent": P.base, ok: P.green, bad: P.red, warn: P.yellow,
             units: [P.blue, P.pink, P.peach, P.green, P.teal, P.yellow], off: P.overlay2, caret: P.rosewater };
  }
  const d = { ...(mode === "light" ? TH_LIGHT : TH_DARK), ...more }, steps = { ...TH_STEPS[mode], ...more.steps }, p = { base: page, text: ink };
  for (const [k, share] of Object.entries(steps)) p[k] = thMix(ink, page, share);
  p.mantle = more.mantle || (mode === "light" ? thMix(ink, page, 4.9) : thMix("#000000", page, 20));
  for (let share = 20; mode === "dark" && !more.mantle && thContrast(p.mantle, page) < 1.06 && share < 60;) p.mantle = thMix("#000000", page, ++share);   // (panels show on a very dark page)
  p.crust = more.crust || (mode === "light" ? thMix(ink, page, 10.5) : thMix("#000000", page, 42));
  for (const [k, want] of [["subtext0", 4.5], ["overlay1", 3]])   // (secondary and faint text stay readable on the panels)
    for (let share = steps[k]; (thContrast(p[k], p.mantle) < want || (k === "subtext0" && thContrast(p[k], p.surface0) < want)) && share < 100;) p[k] = thMix(ink, page, ++share);   // (secondary text on Surface 0 too)
  return { ...p, accent, "on-accent": onAccent, ok: d.ok, bad: d.bad, warn: d.warn, units: d.units, off: d.off, caret: d.caret || accent };
}
const TH_PAL = Object.fromEntries(TH_ALL.map(t => [t[1], thPalette(t)]));
// A flipped scheme: every Mantle background but the bar takes Surface 0, what takes Surface 0 in it Base (a chosen tab
// there Surface 0), and what is pointed at there Mantle. The list is in :where(), so the rule is only as strong as the
// scheme's attribute: a page's own rule for a ground that changes with the width wins (Browse's filters, a sheet on Base).
const TH_FLIPPED = `.panel, .bd-side, .card, .card-thumb, .lb-card, .lb-kept, .b-table-wrap, .notice, .b-adding, .dialog, .pop.cp, .cp-sub,
  .desk, .bd-canvas, .bd-rowpv, .hm-card, .hm-course, .hm-lib, .hm-unit, .cp-page`;
function thRule([mode, id, , , , , , more = {}], on = `[data-scheme="${id}"]`) {
  const p = TH_PAL[id], light = mode === "light", a = (c, n) => `color-mix(in srgb, var(--${c}) ${n}%, transparent)`, m = n => `color-mix(in srgb, var(--text) ${n}%, var(--base))`, sh = light ? "text" : "crust";
  // (--hover-on-mantle: what is filled Surface 0, pointed at, where that has turned Base: Mantle. --tab-on-mantle:
  // Surface 0 on Base and on Mantle: in a light scheme Mantle and Base, a chosen tab on Base track its Surface 0.
  // --raised: what stands off a panel, lighter than it in a dark scheme too)
  return `${on} { color-scheme: ${mode};
  ${TH_NEUTRALS.map(k => `--${k}: ${p[k]};`).join(" ")}
  --accent: ${p.accent}; --on-accent: ${p["on-accent"]}; --ok: ${p.ok}; --bad: ${p.bad}; --warn: ${p.warn}; --caret: ${p.caret};
  --faint: ${p.faint}; --ok-ink: ${p["ok-ink"]}; --bad-ink: ${p["bad-ink"]}; --warn-ink: ${p["warn-ink"]};
  ${TH_GRADES.map(g => `--g-${g}: ${p[`g-${g}`]};`).join(" ")}
  --surface0-page: var(--${light ? "mantle" : "surface0"}); --surface0-mantle: var(--${light ? "base" : "surface0"}); --mantle-page: var(--mantle);
  --hover-on-mantle: var(--${light ? "mantle" : "surface1"});
  --tab-on-mantle: var(--${light ? "surface0" : "base"}); --raised: ${light ? "var(--base)" : a("text", 17)};
  --calc-body: ${light ? m(24) : "color-mix(in srgb, #000 35%, var(--base))"}; --calc-nav: ${m(light ? 15 : 7)}; --calc-fn: ${m(light ? 8 : 13)}; --calc-num: ${light ? "var(--base)" : m(24)};
  --calc-gold: ${light ? "#6a4700" : "#e8c981"}; --calc-gold-num: ${light ? "#6a4700" : "#f2dba6"};
  ${p.units.map((c, i) => `--u-${i + 1}: ${c};`).join(" ")} --u-off: ${p.off};
  --scrim: ${light ? a("text", 40) : a("crust", 60)}; --paper-filter: ${light ? "none" : "brightness(.92)"};
  --shadow-paper: ${light ? `0 0 0 1px ${a(sh, 8)}, 0 2px 8px ${a(sh, 10)}` : `0 0 0 1px ${a(sh, 60)}, 0 6px 20px ${a(sh, 55)}`};
  --shadow-pop: ${light ? `0 4px 12px ${a(sh, 14)}, 0 16px 40px ${a(sh, 18)}` : `0 16px 40px ${a(sh, 70)}`}; }${more.flip ? `
${on} :where(${TH_FLIPPED}) { --mantle: var(--surface0-page); --surface0: var(--base); --tab-on: var(--surface0-page);
  --hover-btn: var(--mantle-page); --hover-row: var(--mantle-page); --card-hover: color-mix(in srgb, var(--text) 4%, var(--surface0-page)); }` : ""}`;
}
// (in print every scheme is the default light one: black on white paper, structure.css's print)
document.head.insertAdjacentHTML("beforeend", `<style id="themes">${TH_ALL.map(t => thRule(t)).join("\n")}\n@media print { ${thRule(TH_ALL[0], ":root[data-scheme]")} }</style>`);

// ---------- which scheme shows: the theme menu's mode (light, dark, as the device is set) and the scheme for each ----------
const thChosen = store.get("scheme", {});                  // (only what was chosen in the menu, so a new default shows)
const TH = { mode: "system", light: THEMES.light[0][0], dark: THEMES.dark[0][0], font: "IBM Plex Sans", corners: "round", ...thChosen };   // (each list's first the default)
const thDevice = matchMedia("(prefers-color-scheme: dark)");
const thPick = mode => thOf(TH[mode]) ? TH[mode] : THEMES[mode][0][0];
function applyTheme() {
  const dark = TH.mode === "dark" || (TH.mode === "system" && thDevice.matches), id = thPick(dark ? "dark" : "light");
  document.documentElement.dataset.scheme = id;
  document.documentElement.dataset.corners = TH.corners === "square" ? "square" : "round";   // (square: no rounding anywhere but the printed pages)
  Object.assign(document.documentElement.style, { background: "", color: "", colorScheme: "" });   // (page.html's first colours: the scheme's own now)
  thTabIcon(TH_PAL[id]);
}
// The browser tab's icon in the scheme's colours, as the bar's logo is (build.py's favicon.svg, white on black, in its
// place; a browser that takes no SVG icon keeps favicon-32.png): the accent its ground, the logo in what goes on it
function thTabIcon(p) {
  const link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  if (!link) return;
  const rx = TH.corners === "square" ? 0 : 6, bg = p.accent, fg = p["on-accent"];
  link.href = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" rx="${rx}" fill="${bg}"/>`
    + `<g transform="translate(3 3) scale(.75)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${SITE.logo.sheet}" fill="${fg}" stroke="${fg}"/>`
    + `<path d="${SITE.logo.fold}" fill="none" stroke="${bg}"/><path d="${SITE.logo.e}" fill="${bg}"/></g></svg>`)}`;
}
// The menu kept open as anything in it is chosen, drawn again with the choice ticked, the control in use keeping focus
// (only where the menu is open: the device's own change comes with any pop-up open, or none)
const thRefill = () => { const pop = $(".pop.theme-pop"); if (pop) keepingFocus(pop, () => refillPop(themePop())); };
function setCorners(v) { thChoose({ corners: v }); applyTheme(); thRefill(); }
const thChoose = changes => { Object.assign(TH, changes); store.change("scheme", {}, v => Object.assign(v, changes), thChosen); };   // (another tab's choices kept)
thDevice.addEventListener("change", () => { if (TH.mode === "system") { applyTheme(); thRefill(); } });
function setTheme(mode) { thChoose({ mode }); applyTheme(); thRefill(); }
function setScheme(id) {                                   // (the scheme for its mode, shown at once)
  const mode = thOf(id)[0], shown = TH.mode === mode || (TH.mode === "system" && thDevice.matches === (mode === "dark"));
  thChoose(shown ? { [mode]: id } : { [mode]: id, mode });
  applyTheme();
  thRefill();
}
// ---------- the site's font (the theme menu): IBM Plex Sans, or one of the others kept,
// served with the site (build.py's UI_FONTS, as SITE.fonts: app.css's @font-face, each face fetched the first time text
// uses it); the questions keep sqa-font ----------
const TH_FONTS = SITE.fonts.map(([family]) => family);
const fontOf = family => TH_FONTS.includes(family) ? family : TH_FONTS[0];
const fontStack = family => `"${family}", system-ui, -apple-system, sans-serif`;
function applyFont() {                                     // (done once its faces are in: what is measured can be measured again)
  const f = fontOf(TH.font);
  document.documentElement.style.setProperty("--font", fontStack(f));
  return Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 16px "${f}"`))).catch(() => {});
}
applyFont().then(() => { if ($("#navbar")?.childElementCount) measureNav(); });   // (at once, before the page is drawn)
function setFont(family) {                                 // (the menu kept open to try the next)
  thChoose({ font: family });
  thRefill();
  applyFont().then(() => { measureNav(); if (state.page !== "edit") redraw(); });
}
function themePop() {                                      // (light, dark or as the device is set; then every scheme, light and dark side by side)
  const dot = id => `<span class="theme-dot" style="background:${TH_PAL[id].accent};box-shadow:inset 0 0 0 5px ${TH_PAL[id].base}"></span>`;
  const item = (v, l, small, lead) => `<button class="pop-item" data-act="set-theme" data-v="${v}" aria-current="${TH.mode === v}">${lead}<span class="pi-main"><b>${l}</b>${small ? `<small>${small}</small>` : ""}</span>${TH.mode === v ? icon("check") : ""}</button>`;
  const scheme = ([mode, id, name]) => { const on = thPick(mode) === id;
    return `<button class="pop-item th-mitem" data-act="set-scheme" data-v="${id}" aria-current="${on}">${dot(id)}<span class="pi-main"><b>${esc(name)}</b></span>${on ? icon("check") : ""}</button>`; };
  const column = (mode, title) => `<div class="th-mcol"><h4 class="th-mh">${title}</h4>${TH_ALL.filter(t => t[0] === mode).map(scheme).join("")}</div>`;
  return `<div class="pop-list">${item("light", "Light", thOf(thPick("light"))[2], dot(thPick("light")))}${item("dark", "Dark", thOf(thPick("dark"))[2], dot(thPick("dark")))}
    ${item("system", "Match this device", "", icon("monitor"))}
    <div class="th-mcols pop-sep">${column("light", "Light schemes")}${column("dark", "Dark schemes")}</div>
    ${fontsHtml()}</div>`;
}
function fontsHtml() {                                     // (each name in itself)
  return `<div class="pop-sep"><h4 class="th-mh">Font</h4><div class="th-fonts">${TH_FONTS.map(f => { const on = fontOf(TH.font) === f;
    return `<button class="pop-item th-fitem" data-act="set-font" data-v="${esc(f)}" aria-current="${on}" style="font-family:${esc(fontStack(f))}"><span class="pi-main">${esc(f)}</span>${on ? icon("check") : ""}</button>`; }).join("")}</div></div>
    <div class="pop-sep"><h4 class="th-mh">Corners</h4><div class="th-fonts">${[["round", "Rounded"], ["square", "Square"]].map(([v, l]) => { const on = (TH.corners === "square" ? "square" : "round") === v;
      return `<button class="pop-item th-fitem" data-act="set-corners" data-v="${v}" aria-current="${on}"><span class="pi-main">${l}</span>${on ? icon("check") : ""}</button>`; }).join("")}</div></div>`;
}
