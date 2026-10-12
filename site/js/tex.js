// Relationship codes (courses/higher-physics/taxonomy.md) rendered as maths with KaTeX, or as short labels for skill codes.
import { esc } from "./util.js";

export const TEX = {
  "d=vt": "d = \\bar{v}t", "v=u+at": "v = u + at", "s=ut+½at²": "s = ut + \\tfrac12 at^2", "v²=u²+2as": "v^2 = u^2 + 2as",
  "s=½(u+v)t": "s = \\tfrac12 (u + v)t", "W=mg": "W = mg", "F=ma": "F = ma", "Ew=Fd": "E_W = Fd", "Ep=mgh": "E_p = mgh",
  "Ek=½mv²": "E_k = \\tfrac12 mv^2", "P=E/t": "P = \\dfrac{E}{t}", "p=mv": "p = mv", "Ft=mv-mu": "Ft = mv - mu",
  "F=Gm1m2/r²": "F = \\dfrac{G m_1 m_2}{r^2}", "t'=t/√(1-v²/c²)": "t' = \\dfrac{t}{\\sqrt{1 - v^2/c^2}}",
  "l'=l√(1-v²/c²)": "l' = l\\sqrt{1 - v^2/c^2}", "fo=fs(v/(v±vs))": "f_o = f_s\\left(\\dfrac{v}{v \\pm v_s}\\right)",
  "z=Δλ/λ": "z = \\dfrac{\\lambda_{obs} - \\lambda_{rest}}{\\lambda_{rest}}", "z=v/c": "z = \\dfrac{v}{c}", "v=H0d": "v = H_0 d",
  "λmax-T": "\\lambda_{max} \\propto \\dfrac{1}{T}", "E=mc²": "E = mc^2", "W=QV": "W = QV", "E=hf": "E = hf",
  "Ek=hf-hf0": "E_k = hf - hf_0", "E2-E1=hf": "E_2 - E_1 = hf", "v=fλ": "v = f\\lambda", "T=1/f": "T = \\dfrac{1}{f}",
  "dsinθ=mλ": "d \\sin\\theta = m\\lambda", "path-difference=mλ": "\\text{path difference} = m\\lambda",
  "n=sinθ1/sinθ2": "n = \\dfrac{\\sin\\theta_1}{\\sin\\theta_2}",
  "sinθ1/sinθ2=λ1/λ2=v1/v2": "\\dfrac{\\sin\\theta_1}{\\sin\\theta_2} = \\dfrac{\\lambda_1}{\\lambda_2} = \\dfrac{v_1}{v_2}",
  "sinθc=1/n": "\\sin\\theta_c = \\dfrac{1}{n}", "I=k/d²": "I = \\dfrac{k}{d^2}", "I=P/A": "I = \\dfrac{P}{A}",
  "V=IR": "V = IR", "P=IV": "P = IV", "P=I²R": "P = I^2 R", "P=V²/R": "P = \\dfrac{V^2}{R}", "Rs=R1+R2": "R_s = R_1 + R_2 + \\ldots",
  "1/Rp=1/R1+1/R2": "\\dfrac{1}{R_p} = \\dfrac{1}{R_1} + \\dfrac{1}{R_2} + \\ldots", "E=V+Ir": "E = V + Ir",
  "V2=R2Vs/(R1+R2)": "V_2 = \\dfrac{R_2}{R_1 + R_2} V_s", "C=Q/V": "C = \\dfrac{Q}{V}",
  "E=½QV": "E = \\tfrac12 QV = \\tfrac12 CV^2 = \\tfrac12 \\dfrac{Q^2}{C}", "Q=It": "Q = It",
  "Vpeak=√2Vrms": "V_{peak} = \\sqrt{2}\\, V_{rms}", "Ipeak=√2Irms": "I_{peak} = \\sqrt{2}\\, I_{rms}", "density=m/V": "\\rho = \\dfrac{m}{V}",
};
export const LABELS = {
  "vectors": "vectors", "graph-area": "area under graph", "graph-gradient": "gradient of graph",
  "energy-conservation": "conservation of energy", "momentum-conservation": "conservation of momentum",
  "nuclear-equation": "nuclear equation", "oscilloscope": "oscilloscope settings", "mean": "mean",
  "random-uncertainty": "random uncertainty", "percentage-uncertainty": "percentage uncertainty",
  "given-relationship": "relationship given in the question",
};

/** one relationship code as maths (when KaTeX is available) or a label chip */
export function formula(code) {
  const tex = TEX[code];
  if (tex && window.katex) return `<span class="fml">${katex.renderToString(tex, { throwOnError: false })}</span>`;
  return `<span class="tag">${esc(LABELS[code] || code)}</span>`;
}
export const formulaList = codes => codes.map(formula).join(" ");
