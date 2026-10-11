"""Shared pieces of the text conversion (phase 4): the block model, the items to convert, text normalisation.

An *item* is one question: its pieces ("q" for a multiple-choice or single-ask question; "stem" and one piece per
part label for a written question with parts) and its marking rows (one per leaf part, or "q"). Each piece holds a
list of *blocks*:
  {"t": "p",     "runs": [{"s": text, "b"?, "i"?, "u"?, "sup"?, "sub"?} | {"tex": latex}]}   a paragraph
  {"t": "math",  "tex": latex}                                  display maths; lines split by a double backslash, a mark as quad (1)
  {"t": "fig",   "file", "w", "h", "page", "box", "align"}       a crop of the original page (never redrawn)
  {"t": "table", "rows": [[cell, ...], ...], "colw", "rowh"}     cell = list of blocks (null: the open top-left corner
                                                                of a "which row" table, drawn without rules); pt widths
  {"t": "opts",  "items": [[letter, [blocks]], ...], "cols"?, "flow"?}   multiple-choice options; "cols": 2 when
                                                                they are set side by side ("flow": "row" when A and B
                                                                share a row, else they run down each column)
  {"t": "list",  "items": [[label, [blocks]], ...]}              numbered statements (I, II, III): the labels set
                                                                right-aligned in a column, the statements left-aligned
  {"t": "brace", "side", "lines": [blocks], "label": [blocks]}   lines grouped by a brace, its label on the outer side
A p or math block may carry layout: "align" (center | right), "indent" (pt from the margin), "gap" (pt of extra
space above); a p block may carry "stops" when its runs hold tab characters: where each piece after a tab starts, in
pt from the line's start, as measured ("14·0°\t13·5°\t14·5°" with "stops": [69.4, 138.8]; the older "tab", one
distance between even stops, still renders). The draft measures them; convert_model.py re-applies the draft's to a model answer unless the block
says "keep": 1. A marking row is {"answer": [blocks], "mark": n|null, "guidance": [blocks], "colw"?: [pt...]}.
The draft adds "raw" (the positioned glyphs) to maths blocks and "page" / "box" to positioned blocks for the model
and the review; export_site.py strips them for the site.

Files (all under tools/convert/):
  draft/<id>.json    the automatic draft with flags and the text layer           (convert_draft.py)
  png/<id>/*.png     the original regions rendered for the model and the review   (convert_draft.py)
  fig/<id>/*.svgz    figure crops                                                 (convert_draft.py)
  items/<id>.json    bundles sent to the model; model/<id>.json its answers       (convert_model.py)
  render/<id>/*.png  the converted item rendered, for the judge                   (tools/js/render_items.mjs)
  checks/<id>.json   check results; judge/<id>.json the judge's verdicts          (convert_check.py, convert_model.py)
  review.json        approvals from the review page                               (convert_review.py)
"""
import os, re, unicodedata
from common import TOOLS_DIR, load_index, load_ms_index, load_parts_index, question_entry, is_mcq, load_json

CONVERT_DIR = os.path.join(TOOLS_DIR, "convert")
BANKS_PATH = os.path.join(TOOLS_DIR, "convert_banks.json")


def banks():
    """the named banks of question ids (read each time: the review server runs while they are edited)"""
    return load_json(BANKS_PATH, {})

ID_RE = re.compile(r"^(modern|revised_higher|old_higher)_(\d{4})_p(\d)_q(\d+)$")


def parse_id(qid):
    """'modern_2019_p2_q8' -> ('modern_2019_paper', 2, 8)"""
    m = ID_RE.match(qid)
    if not m:
        raise ValueError(qid)
    return f"{m.group(1)}_{m.group(2)}_paper", int(m.group(3)), int(m.group(4))


def catalogue_ids():
    """every question of every paper, in catalogue order"""
    from common import list_sources
    out = []
    for paper in list_sources("paper"):
        base = paper[:-len("_paper")]
        for e in load_index(paper):
            out.append(f"{base}_p{e['part']}_q{e['q']}")
    return out


def bank_ids(name):
    """a bank name (tools/convert_banks.json), all (the banks together), full (the whole catalogue), or one id"""
    b = banks()
    if name in b:
        return b[name]
    if name == "all":
        return list(dict.fromkeys(q for bank in b.values() for q in bank))
    if name == "full":
        return catalogue_ids()
    return [name]          # a single question id


def item_spec(qid):
    """what to convert for one question: {id, paper, part, q, type, pieces: {name: regions}, labels: {name: lab},
    ms: {name: regions}, ms_labels, answer (mcq letter)}"""
    paper, part, q = parse_id(qid)
    e = question_entry(paper, part, q)
    ms_index = load_ms_index(paper)
    spec = {"id": qid, "paper": paper, "ms_paper": paper[:-len("paper")] + "ms", "part": part, "q": q,
            "number_box": e["box"] + [e["page"]], "pieces": {}, "labels": {}, "parents": {}, "ms": {}, "ms_labels": {}, "answer": None}
    if is_mcq(paper, part, q):
        spec["type"] = "mcq"
        spec["pieces"]["q"] = e["segments"]
        spec["answer"] = ms_index["mcq"].get(str(q))
        return spec
    spec["type"] = "written"
    pidx = load_parts_index(paper).get(f"{part}_{q}")
    ms_segments = next((x["segments"] for x in ms_index["written"] if x["q"] == q), [])
    if pidx and pidx["parts"]:
        spec["pieces"]["stem"] = pidx["stem"]
        for p in pidx["parts"]:
            spec["pieces"][p["label"]] = p["regions"]
            spec["labels"][p["label"]] = p.get("lab")
            spec["parents"][p["label"]] = p["parent"]
        spec["ms"] = dict(pidx["ms"])
        spec["ms_labels"] = pidx.get("ms_lab", {})
    else:
        spec["pieces"]["q"] = e["segments"]
        if ms_segments:
            spec["ms"]["q"] = ms_segments
    return spec


# ---------------------------------------------------------------- text normalisation
# Adobe Symbol encoding, for runs in Symbol fonts whose characters came through as private-use (F020-F0FF) or Latin-1
_SYMBOL = {
    0x22: "∀", 0x24: "∃", 0x27: "∋", 0x2A: "∗", 0x2D: "−", 0x40: "≅", 0x41: "Α", 0x42: "Β", 0x43: "Χ", 0x44: "Δ", 0x45: "Ε",
    0x46: "Φ", 0x47: "Γ", 0x48: "Η", 0x49: "Ι", 0x4A: "ϑ", 0x4B: "Κ", 0x4C: "Λ", 0x4D: "Μ", 0x4E: "Ν", 0x4F: "Ο", 0x50: "Π",
    0x51: "Θ", 0x52: "Ρ", 0x53: "Σ", 0x54: "Τ", 0x55: "Υ", 0x56: "ς", 0x57: "Ω", 0x58: "Ξ", 0x59: "Ψ", 0x5A: "Ζ", 0x5C: "∴",
    0x5E: "⊥", 0x60: "‾", 0x61: "α", 0x62: "β", 0x63: "χ", 0x64: "δ", 0x65: "ε", 0x66: "φ", 0x67: "γ", 0x68: "η", 0x69: "ι",
    0x6A: "ϕ", 0x6B: "κ", 0x6C: "λ", 0x6D: "μ", 0x6E: "ν", 0x6F: "ο", 0x70: "π", 0x71: "θ", 0x72: "ρ", 0x73: "σ", 0x74: "τ",
    0x75: "υ", 0x76: "ϖ", 0x77: "ω", 0x78: "ξ", 0x79: "ψ", 0x7A: "ζ", 0x7E: "∼", 0xA1: "ϒ", 0xA2: "′", 0xA3: "≤", 0xA4: "⁄",
    0xA5: "∞", 0xA6: "ƒ", 0xAB: "↔", 0xAC: "←", 0xAD: "↑", 0xAE: "→", 0xAF: "↓", 0xB0: "°", 0xB1: "±", 0xB2: "″", 0xB3: "≥",
    0xB4: "×", 0xB5: "∝", 0xB6: "∂", 0xB7: "•", 0xB8: "÷", 0xB9: "≠", 0xBA: "≡", 0xBB: "≈", 0xBC: "…", 0xC4: "⊗", 0xC5: "⊕",
    0xC6: "∅", 0xC7: "∩", 0xC8: "∪", 0xC9: "⊃", 0xCA: "⊇", 0xCB: "⊄", 0xCC: "⊂", 0xCD: "⊆", 0xCE: "∈", 0xCF: "∉", 0xD0: "∠",
    0xD1: "∇", 0xD5: "∏", 0xD6: "√", 0xD7: "⋅", 0xD8: "¬", 0xD9: "∧", 0xDA: "∨", 0xDB: "⇔", 0xDC: "⇐", 0xDD: "⇑", 0xDE: "⇒",
    0xDF: "⇓", 0xE5: "∑", 0xF2: "∫",
}
for _c in range(0x20, 0x7F):          # ASCII punctuation and digits keep their meaning
    _SYMBOL.setdefault(_c, chr(_c))
# the pieces of tall brackets (top, extension, bottom) in the Symbol encoding (E6-FE) and in the private-use range
# the fonts also use for them (F8EB-F8FE): the draft merges a stack of pieces into one bracket
_PIECES = "⎛⎜⎝⎡⎢⎣⎧⎨⎩⎪"
_SYMBOL.update({0xE6 + i: c for i, c in enumerate(_PIECES)})
_SYMBOL.update({0xF6 + i: c for i, c in enumerate("⎞⎟⎠⎤⎥⎦⎫⎬⎭")})       # F3-F5 are the integral's pieces
_PUA_PIECES = {0xF8EB + i: c for i, c in enumerate(_PIECES)}
_PUA_PIECES.update({0xF8F6 + i: c for i, c in enumerate("⎞⎟⎠⎤⎥⎦⎫⎬⎭")})


def symbol_char(ch, in_symbol_font):
    """a character as the PDF gave it -> the character it stands for (None when unknown). Properly encoded Symbol runs
    arrive as Unicode; private-use codes F020-F0FF are the Symbol encoding taken at face value (whatever the font is
    called: CID fonts carry them too); F8EB-F8FE are the pieces of tall brackets."""
    o = ord(ch)
    if o in _PUA_PIECES:
        return _PUA_PIECES[o]
    if 0xF020 <= o <= 0xF0FF:
        return _SYMBOL.get(o - 0xF000)
    if in_symbol_font and ch == "-":
        return "−"
    if in_symbol_font and (0x41 <= o <= 0x5A or 0x61 <= o <= 0x7A):      # a Symbol font read as ASCII: q is θ, l is λ
        return _SYMBOL.get(o, ch)
    return ch


def is_symbol_font(name):
    return "symbol" in name.lower()


# characters the papers use interchangeably
_CANON = str.maketrans({
    "\u2219": "·", "\u22c5": "·", "\u2022": "·", "\u00b7": "·",           # decimal point: middle dot
    "\u2212": "−", "\u2013": "−", "\uf02d": "−",                           # minus (en dash is used as minus in old papers)
    "\u00a0": " ", "\u202f": " ", "\u2009": " ", "\u200a": " ", "\u2002": " ", "\u2003": " ", "\u2006": " ",
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\ufb01": "fi", "\ufb02": "fl",
    "\u00d7": "×", "\u2a2f": "×", "\u2206": "Δ", "\u00b5": "μ",
})


def canon(text):
    """normalise the characters the papers use interchangeably; control characters become U+FFFD (unknown glyph);
    mathematical alphanumerics (𝑚𝑣 set from a maths font) become plain letters"""
    text = unicodedata.normalize("NFC", text).translate(_CANON)
    text = "".join(unicodedata.normalize("NFKC", c) if 0x1D400 <= ord(c) <= 0x1D7FF else c for c in text)
    return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "\ufffd", text)


GREEK_TEX = {
    "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε", "zeta": "ζ", "eta": "η",
    "theta": "θ", "vartheta": "ϑ", "iota": "ι", "kappa": "κ", "lambda": "λ", "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π",
    "rho": "ρ", "sigma": "σ", "tau": "τ", "upsilon": "υ", "phi": "φ", "varphi": "ϕ", "chi": "χ", "psi": "ψ", "omega": "ω",
    "Gamma": "Γ", "Delta": "Δ", "Theta": "Θ", "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π", "Sigma": "Σ", "Phi": "Φ", "Psi": "Ψ",
    "Omega": "Ω", "Upsilon": "Υ",
}


FUNCTION_TEX = {"sin", "cos", "tan", "log", "ln", "exp", "max", "min"}


def tex_letters(tex):
    """the letters and digits a LaTeX fragment prints: Greek commands become their letters, other commands vanish,
    \\text{} / \\mathrm{} contents stay"""
    def cmd(m):
        name = m.group(1)
        if name in FUNCTION_TEX:                                            # \cos prints "cos"
            return name
        return GREEK_TEX.get(name, GREEK_TEX.get(name[3:], " ") if name.startswith("var") else " ")
    s = re.sub(r"\\(begin|end)\s*\{[a-z*]+\}", " ", tex)                   # environments print nothing
    s = re.sub(r"\\[td]?frac\s*\{?1\}?\s*\{?2\}?", "12", s)             # ½ marks written as a fraction
    s = re.sub(r"\\(text|mathrm|textrm|textit|mathit|mathbf|boldsymbol|operatorname)\s*\{", "{", s)
    s = re.sub(r"\\([A-Za-z]+)", cmd, s)
    return s


def walk(blocks):
    """every block of a block list, the nested ones (table cells, option bodies, a brace's lines and label) included"""
    for b in (blocks if isinstance(blocks, list) else []):
        if not isinstance(b, dict):
            continue                                     # a model's stray string among the blocks
        yield b
        t = b.get("t")
        if t == "table":
            for row in b.get("rows", []):
                for cell in row:
                    yield from walk(cell)
        elif t in ("opts", "list"):
            for _, bl in b.get("items", []):
                yield from walk(bl)
        elif t == "brace":
            yield from walk(b.get("lines"))
            yield from walk(b.get("label"))


def block_text(blocks):
    """the printed text of a block list (maths as its LaTeX letters), for the checks"""
    out = []
    for b in (blocks if isinstance(blocks, list) else []):
        if not isinstance(b, dict):
            continue
        t = b.get("t")
        if t == "p":
            out.append(runs_text(b.get("runs", [])))
        elif t == "math":
            out.append(tex_letters(b.get("tex", "")))
        elif t == "table":
            for row in b.get("rows", []):
                for cell in row:
                    out.append(block_text(cell))
        elif t in ("opts", "list"):
            for letter, blocks2 in b.get("items", []):
                out.append(letter)
                out.append(block_text(blocks2))
        elif t == "brace":
            out.append(block_text(b.get("lines")))
            out.append(block_text(b.get("label")))
    return " ".join(out)


def runs_text(runs):
    return "".join(tex_letters(r["tex"]) if "tex" in r else r.get("s", "") for r in runs)


GREEK_LOOKALIKES = str.maketrans("ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ", "ABEZHIKMNOPTYX")   # a Symbol-font N is Greek Nu in the layer, N on the page


def counted(text):
    """the letters and digits of a text as a multiset key list (what must match between the layer and the output)"""
    text = canon(text).translate(SUPERSCRIPTS_BACK).translate(SUBSCRIPTS_BACK).translate(GREEK_LOOKALIKES)
    text = text.replace("½", "12").replace("¼", "14").replace("¾", "34").replace("⅓", "13").replace("⅔", "23")
    return [c for c in text if c.isalnum() and c != "\ufffd"]


SUPERSCRIPTS_BACK = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁽⁾ⁿ", "0123456789+−()n")
SUBSCRIPTS_BACK = str.maketrans("₀₁₂₃₄₅₆₇₈₉₊₋₍₎", "0123456789+−()")


def out_path(*parts):
    p = os.path.join(CONVERT_DIR, *parts)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p


def load_draft(qid):
    return load_json(os.path.join(CONVERT_DIR, "draft", qid + ".json"))


def load_model(qid):
    return load_json(os.path.join(CONVERT_DIR, "model", qid + ".json"))


# ---------------------------------------------------------------- marks in marking schemes
# A mark is written bold and in brackets, whatever the scheme prints: "½", "1", "(1)", "1 or 0" -> **(½)**, **(1)**,
# **(1 or 0)**. Marks end a line of text or of working, label a brace, or stand alone between words of a line.
MARK_TOKEN = r"(?:½|1½|2½|\d)(?:\s+or\s+0)?"
_TRAIL = re.compile(r"^(.*?)(\s*)\(?\s*(" + MARK_TOKEN + r")\s*\)?\s*$", re.S)
_INLINE = re.compile(r"(?<=[A-Za-z.,;:)])(\s+)\(?(½|1½|2½)\)?(?=\s+[A-Za-z+])")      # "constant ½ deceleration", "axis ½ + ½"


def _mark_run(tok):
    return {"s": f"({tok})", "b": 1}


def standard_marks_runs(runs):
    """the runs of one paragraph with its marks standardised"""
    if not runs:
        return runs
    out = []
    for r in runs:                                       # "Constant ½ deceleration ½": marks between words
        if "s" in r and not any(r.get(k) for k in ("sup", "sub")):
            parts = _INLINE.split(r["s"])
            if len(parts) > 1:
                base = {k: v for k, v in r.items() if k != "s"}
                for i in range(0, len(parts), 3):
                    if parts[i]:
                        out.append({**base, "s": parts[i]})
                    if i + 2 < len(parts):
                        out.append({**base, "s": parts[i + 1]} if parts[i + 1] else None)
                        out.append(_mark_run(parts[i + 2]))
                out = [x for x in out if x]
                continue
        out.append(dict(r))
    # a mark ending the paragraph: its own bold run; the text runs before it keep their styles
    text = "".join(r.get("s", "") for r in out if "tex" not in r)
    last = out[-1]
    if "s" in last and not last.get("sup") and not last.get("sub"):
        m = _TRAIL.match(last["s"])
        whole = "".join(r.get("s", "") if "s" in r else "x" for r in out).strip()
        bracketed = re.search(r"\(\s*" + MARK_TOKEN + r"\s*\)\s*$", last["s"]) is not None
        half = "½" in m.group(3) if m else False
        alone = m is not None and not m.group(1).strip()        # the run is the mark alone
        # a bare digit is a mark only standing in a run of its own ("8·89, 9" ends with a value, not a mark)
        if m and (bracketed or half or alone) and (m.group(2) or len(out) > 1 or whole == last["s"].strip()) and \
                not (m.group(1) and m.group(1)[-1:].isalnum() and not m.group(2)):
            pre = m.group(1)
            out = out[:-1] + ([{**{k: v for k, v in last.items() if k != "s"}, "s": pre + " "}] if pre.strip() else []) + [_mark_run(m.group(3))]
            if len(out) > 1 and "s" in out[-2] and not out[-2]["s"].endswith(" ") and out[-2]["s"].strip():
                out[-2]["s"] += " "
    for i, r in enumerate(out):                          # a run that is only a mark is bold, nothing else
        if "s" in r and re.fullmatch(r"\s*\(\s*" + MARK_TOKEN + r"\s*\)\s*", r["s"]) and not r.get("sup") and not r.get("sub"):
            out[i] = {"s": r["s"], "b": 1}
    merged = []
    for r in out:                                        # neighbouring runs of one style join
        if not ("tex" in r or r.get("s")):
            continue
        if merged and "s" in r and "s" in merged[-1] and {k: v for k, v in r.items() if k != "s"} == {k: v for k, v in merged[-1].items() if k != "s"}:
            merged[-1] = {**merged[-1], "s": merged[-1]["s"] + r["s"]}
        else:
            merged.append(r)
    return merged


_MATH_TRAIL = re.compile(r"(\\(?:quad|qquad)\s*)?(?:\\(?:mathbf|boldsymbol|textbf)\{)?\s*\(?\s*(" + MARK_TOKEN.replace("\\s+", r"\s*(?:\\text\{\s*)?") +
                         r")\s*\)?\s*\}?\s*$")


def standard_marks_tex(tex):
    """a maths block's lines, each ending mark written as \\quad (n)"""
    tex = tex.replace(r"\textonehalf", "½")             # a model's spelling of ½, which KaTeX cannot set
    lines = re.split(r"\\\\", re.sub(r"\\text\{\s*or\s*\}", " or ", tex))
    out = []
    for l in lines:
        m = _MATH_TRAIL.search(l)
        bracketed = m is not None and re.search(r"\(\s*" + MARK_TOKEN + r"\s*\)\s*\}?\s*$", re.sub(r"\\text\{\s*or\s*\}", " or ", l)) is not None
        # a mark set apart by \quad, or one in brackets after a space; "t = 2" ends with a value
        spaced = re.search(r"[\s}]$", l[:m.start()]) is not None or m.group(0)[:1].isspace() if m else False
        if m and (m.group(1) or (bracketed and spaced)) and l[:m.start()].strip():
            tok = re.sub(r"\s+", " ", re.sub(r"\\text\{\s*", "", m.group(2))).strip()
            l = l[:m.start()].rstrip() + r" \quad (" + tok + ")"
        out.append(l)
    return r" \\ ".join(x.strip() for x in out)


# a root sign's radicand as printed after it: a number (6, 2·5), a letter, or a bracketed group
_ROOT_TEXT = re.compile(r"√\s*(\(([^()]*)\)|\d+(?:[·.]\d+)?|[A-Za-z])")
_ROOT_TEX = re.compile(r"\\surd\s*(?:\\left\(([^()]*)\\right\)|\(([^()]*)\)|(\d+(?:\{\\cdot\}\d+|[.]\d+)?)|([A-Za-z])(?![A-Za-z]))")


def _root_tex(radicand):
    return r"\sqrt{" + "".join({"·": r"{\cdot}"}.get(c, c) for c in radicand) + "}"


def standard_roots(blocks):
    """a root sign set as a character before its radicand (√2, \\surd 2: the old papers draw the bar over the
    radicand apart from the sign) written \\sqrt{}, so the bar covers the radicand (in place, through nested blocks)"""
    for b in walk(blocks):
        if b.get("t") == "math":
            b["tex"] = _ROOT_TEX.sub(lambda m: r"\sqrt{" + next(g for g in m.groups() if g is not None) + "}", b.get("tex", ""))
        elif b.get("t") == "p" and any("√" in r.get("s", "") for r in b.get("runs", [])):
            out = []
            for r in b["runs"]:
                s = r.get("s")
                if s is None or "√" not in s:
                    out.append(r); continue
                at = 0
                for m in _ROOT_TEXT.finditer(s):
                    if m.start() > at:
                        out.append({**r, "s": s[at:m.start()]})
                    out.append({"tex": _root_tex(m.group(2) if m.group(2) is not None else m.group(1))})
                    at = m.end()
                if at < len(s):
                    out.append({**r, "s": s[at:]})
            b["runs"] = out
    return blocks


def row_letter_cells(b):
    """the row letters of a "which row" table (its top-left corner open: rows[0][0] is None): the first cell of each
    row below the header -> [cell block lists]"""
    rows = b.get("rows") or []
    if b.get("t") != "table" or not rows or not rows[0] or rows[0][0] is not None:
        return []
    return [row[0] for row in rows[1:] if row and isinstance(row[0], list)]


def plain_row_letters(blocks):
    """the renderer sets a "which row" table's row letters in a column of their own, always alike: their alignment
    means nothing, so it is dropped (in place, through nested blocks)"""
    for b in walk(blocks):
        for cell in row_letter_cells(b):
            for c in cell:
                if isinstance(c, dict):
                    c.pop("align", None)
    return blocks


def tab_to_stops(blocks):
    """the older layout key "tab" (one distance between even stops) written as "stops" (where each piece after a tab
    starts), in place, through nested blocks"""
    for b in walk(blocks):
        if b.get("t") == "p" and "tab" in b:
            n = "".join(r.get("s", "") for r in b.get("runs", [])).count("\t")
            if n and not b.get("stops"):
                b["stops"] = [round(b["tab"] * (i + 1), 1) for i in range(n)]
            del b["tab"]
    return blocks


def standard_bullets(blocks):
    """a dot that starts a paragraph or a line of maths, a space after it, is a bullet (•), never a decimal point:
    blocks with their bullets written so (the draft reads them so; a model answer may carry the middle dot)"""
    out = []
    for b in blocks or []:
        if not isinstance(b, dict):
            out.append(b); continue
        b = dict(b)
        t = b.get("t")
        if t == "p" and b.get("runs") and "s" in b["runs"][0]:
            r0 = b["runs"][0]
            if re.match(r"[·∙⋅•●][ \t]", r0["s"]):
                b["runs"] = [{**r0, "s": "•" + r0["s"][1:]}] + b["runs"][1:]
        elif t == "math":
            # in the text font, as the paragraphs' bullets (KaTeX's \bullet is a small operator dot), a quad before the item
            b["tex"] = r" \\ ".join(re.sub(r"^\s*(?:\{\\cdot\}|\\cdot\b|\\bullet|\\text\{[•·]\}|·|•)\s*(?:\\ |\\quad\b)?\s*(?=\S)",
                                           lambda m: "\\text{•}\\quad ", l)
                                    for l in re.split(r"\s*\\\\\s*", b.get("tex", "")))
        elif t == "brace":
            b["lines"] = standard_bullets(b.get("lines"))
            b["label"] = standard_bullets(b.get("label"))
        elif t == "table":
            b["rows"] = [[None if c is None else standard_bullets(c) for c in row] for row in b.get("rows", [])]
        elif t in ("opts", "list"):
            b["items"] = [[l, standard_bullets(bl)] for l, bl in b.get("items", [])]
        out.append(b)
    return out


def standard_marks(blocks):
    """a marking row's blocks (answer or guidance) with every mark bold and bracketed"""
    out = []
    for b in blocks or []:
        if not isinstance(b, dict):
            out.append(b); continue
        b = dict(b)
        t = b.get("t")
        if t == "p":
            b["runs"] = standard_marks_runs(b.get("runs", []))
        elif t == "math":
            b["tex"] = standard_marks_tex(b.get("tex", ""))
        elif t == "brace":
            b["lines"] = standard_marks(b.get("lines"))
            b["label"] = standard_marks(b.get("label"))
        elif t == "table":
            b["rows"] = [[None if c is None else standard_marks(c) for c in row] for row in b.get("rows", [])]
        elif t in ("opts", "list"):
            b["items"] = [[l, standard_marks(bl)] for l, bl in b.get("items", [])]
        out.append(b)
    return out
