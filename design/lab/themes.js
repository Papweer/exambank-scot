// Colours (round 7): a large set of generic light and dark schemes, to narrow down to the site's defaults. A scheme
// gives a few colours (page, surface, panels, ink, the accent and what goes on it, and its own status and unit colours
// where it has them); the rest of the site's tokens are worked out from those, so every scheme sets the same tokens,
// as a CSS rule on [data-scheme] (the page, or one of the Colours page's previews). The site shows the light scheme
// chosen (option light) or the dark one (option dark), as the theme menu says: light, dark, or as the device is set.
// The Colours page (in the bar at the top) draws every scheme as a small piece of the site, to star and to try.

const TH_LIGHT = {                                         // (the defaults a light scheme takes where it gives none)
  ok: "#17803d", bad: "#c53030", warn: "#b26b00", focus: "#2f6fed", units: ["#4a6fd8", "#b04c99", "#c27a1a", "#2a8f66", "#8a9099"],
  scrim: "rgba(16, 18, 22, .45)", filter: "none", ink: [64, 46], lines: [13, 24], onStatus: "#ffffff",
  shadowPaper: "0 0 0 1px rgba(16, 18, 22, .06), 0 2px 8px rgba(16, 18, 22, .08)", shadowPop: "0 4px 12px rgba(16, 18, 22, .12), 0 16px 40px rgba(16, 18, 22, .16)",
};
const TH_DARK = {
  ok: "#5cc98a", bad: "#ff7b72", warn: "#f0b04f", focus: "#6f9bff", units: ["#8aa6ff", "#e690d4", "#eeb064", "#66cfa1", "#a3a8b0"],
  scrim: "rgba(0, 0, 0, .6)", filter: "brightness(.92)", ink: [68, 48], lines: [14, 24], onStatus: "#ffffff",
  shadowPaper: "0 0 0 1px rgba(255, 255, 255, .06), 0 6px 20px rgba(0, 0, 0, .45)", shadowPop: "0 0 0 1px var(--line), 0 16px 40px rgba(0, 0, 0, .6)",
};
// [id, name, note, page, surface, panels, ink, accent, on the accent, {more}]. Every scheme's buttons reach 4.5:1 (the
// borrowed palettes' accents are taken a shade darker or lighter where theirs fell short). more.set gives any token
// outright, in place of the one worked out (the Catppuccin "by the guide" schemes give every role its colour so).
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
    ["ctp-latte", "Catppuccin Latte, by the guide", "Every part in the colour the Catppuccin style guide gives it", "#eff1f5", "#eff1f5", "#ccd0da", "#4c4f69", "#8839ef", "#eff1f5",
      { focus: "#7287fd", ok: "#40a02b", bad: "#d20f39", warn: "#df8e1d", units: ["#1e66f5", "#ea76cb", "#fe640b", "#40a02b", "#7c7f93"],
        shadowPaper: "0 0 0 1px rgba(76, 79, 105, .08), 0 2px 8px rgba(76, 79, 105, .10)", shadowPop: "0 4px 12px rgba(76, 79, 105, .14), 0 16px 40px rgba(76, 79, 105, .18)", scrim: "rgba(76, 79, 105, .4)",
        set: { bar: "#e6e9ef", "pop-box": "#dce0e8", pane: "#ccd0da", card: "#ccd0da", behind: "#dce0e8", desk: "#dce0e8", pill: "#1e66f5", "on-pill": "#eff1f5", "ink-2": "#5c5f77", "ink-3": "#8c8fa1", line: "#bcc0cc", "line-2": "#9ca0b0", hover: "rgba(124, 127, 147, .12)", fill: "rgba(124, 127, 147, .2)", "fill-2": "rgba(124, 127, 147, .3)", "on-status": "#eff1f5", selection: "rgba(124, 127, 147, .3)", "selection-ink": "#4c4f69", caret: "#dc8a78", "ctp-base": "#eff1f5", "ctp-mantle": "#e6e9ef", "ctp-crust": "#dce0e8", "ctp-surface0": "#ccd0da" } }],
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
    ["ctp-mocha", "Catppuccin Mocha, by the guide", "Every part in the colour the Catppuccin style guide gives it", "#1e1e2e", "#1e1e2e", "#313244", "#cdd6f4", "#cba6f7", "#1e1e2e",
      { focus: "#b4befe", ok: "#a6e3a1", bad: "#f38ba8", warn: "#f9e2af", units: ["#89b4fa", "#f5c2e7", "#fab387", "#a6e3a1", "#9399b2"],
        shadowPaper: "0 0 0 1px rgba(17, 17, 27, .6), 0 6px 20px rgba(17, 17, 27, .55)", shadowPop: "0 0 0 1px var(--line), 0 16px 40px rgba(17, 17, 27, .7)", scrim: "rgba(17, 17, 27, .6)",
        set: { bar: "#181825", "pop-box": "#11111b", pane: "#313244", card: "#313244", behind: "#11111b", desk: "#11111b", pill: "#89b4fa", "on-pill": "#1e1e2e", "ink-2": "#a6adc8", "ink-3": "#7f849c", line: "#45475a", "line-2": "#6c7086", hover: "rgba(147, 153, 178, .12)", fill: "rgba(147, 153, 178, .2)", "fill-2": "rgba(147, 153, 178, .3)", "on-status": "#1e1e2e", selection: "rgba(147, 153, 178, .3)", "selection-ink": "#cdd6f4", caret: "#f5e0dc", "ctp-base": "#1e1e2e", "ctp-mantle": "#181825", "ctp-crust": "#11111b", "ctp-surface0": "#313244" } }],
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
const thRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const thLum = c => c.map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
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
  --page: ${page}; --surface: ${surface}; --tint: ${tint}; --bar: ${mode === "light" ? tint : mix(20, "#000000", page)};
  --ink: ${ink}; --ink-2: ${mix(ink2, ink, page)}; --ink-3: ${mix(ink3, ink, page)}; --on-ink: ${page}; --primary: ${primary}; --on-primary: ${onPrimary};
  --line: ${mix(d.lines[0], ink, page)}; --line-2: ${mix(d.lines[1], ink, page)}; --focus: ${d.focus};
  --pop-box: ${mix(50, surface, tint)}; --on-status: ${d.onStatus}; --pane: ${tint}; --card: ${tint}; --behind: ${tint};
  --pill: ${primary}; --on-pill: ${onPrimary};
  --hover: color-mix(in srgb, var(--ink) 6%, transparent); --fill: color-mix(in srgb, var(--ink) 7%, transparent); --fill-2: color-mix(in srgb, var(--ink) 12%, transparent);
  --desk: color-mix(in srgb, var(--ink) 6%, var(--page)); --paper: #ffffff; --paper-filter: ${d.filter}; --scrim: ${d.scrim};
  --ok: ${d.ok}; --ok-soft: ${mix(16, d.ok, page)}; --bad: ${d.bad}; --bad-soft: ${mix(16, d.bad, page)}; --warn: ${d.warn};
  --u-odu: ${u1}; --u-pw: ${u2}; --u-elec: ${u3}; --u-skills: ${u4}; --u-off: ${u5};
  --shadow-paper: ${d.shadowPaper}; --shadow-pop: ${d.shadowPop};${Object.entries(d.set || {}).map(([k, v]) => ` --${k}: ${v};`).join("")} }`;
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
