"""Spans -> visual lines -> styled runs: line grouping by baseline with scripts attached, superscript / subscript
detection, the runs of a line with their bold / italic / underline, and the layout of a line within its piece
(margin, indent, alignment, the gap above). Depends on draft_spans only."""
import collections, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draft_spans import BRACKET_TEX


OPTION_LETTERS = "ABCDE"
LABEL_CORE = r"\((?:[a-h]|i{1,3}|iv|v|vi{0,3}|ix|[A-D])\)"          # a printed part label: (a), (ii), (A)
LABEL_RE = re.compile("^" + LABEL_CORE + "$")


def body_size(spans):
    sizes = {}
    for s in spans:
        if not s.rot:
            sizes[round(s.size)] = sizes.get(round(s.size), 0) + len(s.text.strip()) * s.size * s.size
    return max(sizes.items(), key=lambda kv: kv[1])[0] if sizes else 11        # weighted by size: scripts never win


def group_lines(spans, body):
    """spans -> visual lines. Body-sized spans form the lines (by baseline); smaller spans (superscripts, subscripts,
    stacked indices) then join the line whose body they overlap vertically, or make a line of their own."""
    spans = [s for s in spans if s.text.strip()]                  # a label emptied by the stripping has no place on a line
    big = [s for s in spans if s.size >= 0.86 * body]
    small = [s for s in spans if s.size < 0.86 * body]
    lines = []
    for s in sorted(big, key=lambda s: (s.page, s.base, s.x0)):
        ln = next((ln for ln in lines if ln["page"] == s.page and abs(s.base - ln["base"]) <= 0.3 * body), None)
        if ln is None:
            lines.append({"spans": [s], "base": s.base, "size": s.size, "y0": s.y0, "y1": s.y1, "page": s.page, "n": 1})
        else:
            ln["spans"].append(s)
            ln["base"] = (ln["base"] * ln["n"] + s.base) / (ln["n"] + 1); ln["n"] += 1
            ln["size"] = max(ln["size"], s.size)
            ln["y0"], ln["y1"] = min(ln["y0"], s.y0), max(ln["y1"], s.y1)
    for s in sorted(small, key=lambda s: (s.page, -round(s.size), s.base, s.x0)):     # larger first: a 9pt line forms before its 5pt exponent attaches
        best, best_score = None, None
        for ln in lines:
            if ln["page"] != s.page:
                continue
            d = s.base - ln["base"]
            if s.size >= 0.72 * ln["size"] and len(s.text.strip()) > 3 and abs(d) > 0.3 * ln["size"]:   # smaller text off the baseline, more than an index: a line of its own
                continue
            if -0.95 * ln["size"] < d < 0.6 * ln["size"]:        # a superscript above, a subscript a little below
                score = abs(d)
            else:
                ov = min(s.y1, ln["y1"]) - max(s.y0, ln["y0"])
                if ov <= 0.35 * (s.y1 - s.y0):
                    continue
                score = 2 * ln["size"] - ov                        # a weaker claim than a script position
            if any(abs(o.x1 - s.x0) < 2.5 for o in ln["spans"]):  # right after a character of this line: its script
                score -= 100
            if best_score is None or score < best_score:
                best, best_score = ln, score
        if best is None:
            best = next((ln for ln in lines if ln["page"] == s.page and abs(s.base - ln["base"]) <= 0.3 * body and ln["size"] < 0.86 * body), None)
        if best is None:
            lines.append({"spans": [s], "base": s.base, "size": s.size, "y0": s.y0, "y1": s.y1, "page": s.page, "n": 1})
        else:
            best["spans"].append(s)
    for ln in lines:
        ln["spans"].sort(key=lambda s: s.x0)
        ln["x0"], ln["x1"] = ln["spans"][0].x0, max(s.x1 for s in ln["spans"])
        ln["text"] = " ".join(s.text.strip() for s in ln["spans"] if s.text.strip())
        ln["tsize"] = text_size(ln)
    lines.sort(key=lambda ln: (ln["page"], ln["base"]))
    return lines


def text_size(ln):
    """the size of a line's text: the largest size among its spans other than brackets and marks (a tall bracket
    glyph must not make the text beside it look like a script; a long subscript word must not outvote the text)"""
    sizes = [s.size for s in ln["spans"] if not s.mk and s.text.strip() and not set(s.text.strip()) <= set(BRACKET_TEX) | set("()[]{}")
             and not re.fullmatch(r"\(?\s*(\d|½|1½|2½)(\s+or\s+0)?\s*\)?", s.text.strip())]
    return max(sizes) if sizes else ln["size"]


def script_of(s, line):
    """'sup' / 'sub' / None for a span relative to its line"""
    ref = min(line["size"], 1.05 * line.get("tsize", line["size"]))       # a tall bracket on the line does not make its text small
    if s.size < 0.86 * ref and abs(s.base - line["base"]) > 0.12 * ref:
        return "sup" if s.base < line["base"] else "sub"
    prev = max((o for o in line["spans"] if o is not s and o.x1 <= s.x0 + 1.5 and o.text.strip()), key=lambda o: o.x1, default=None)
    if prev is not None and s.x0 - prev.x1 < 1.5 and s.size <= 0.75 * prev.size and s.base >= line["base"] - 0.12 * s.size \
            and 0 < len(s.text.strip()) <= 3 and prev.text.strip()[-1].isalnum():
        return "sub"                                   # a short, much smaller span set hard against its base on the baseline: f₀
    return None


def span_attrs(s, line, x0=None, x1=None):
    sc = script_of(s, line)
    attrs = {}
    if s.bold:
        attrs["b"] = 1
    if s.italic and not s.sym:
        attrs["i"] = 1
    if sc:
        attrs[sc] = 1
    if s.ul and x0 is not None and any(u0 - 1.5 <= (x0 + x1) / 2 <= u1 + 1.5 for u0, u1 in s.ul):
        attrs["u"] = 1
    if s.ov and x0 is not None and any(o0 - 0.5 <= (x0 + x1) / 2 <= o1 + 0.5 for o0, o1 in s.ov):
        attrs["ov"] = 1                                   # a bar over this letter (mean velocity)
    return attrs


def line_runs(line, body, keep_pos=False, stack=True):
    """a line's spans -> runs [{s, b, i, sup, sub}], with spaces where the spans leave a gap. Spans that overlap
    horizontally (a comma set in another face over a gap left for it) are interleaved character by character.
    keep_pos keeps each run's x-range as _x0/_x1 (for the maths heuristics; stripped before output); stack=False
    leaves stacked indices as sup / sub runs (the text layer wants their digits)."""
    spans = line["spans"]
    overlap = any(a.x1 - b.x0 > 1 and b.x1 - a.x0 > 1 for i, a in enumerate(spans) for b in spans[i + 1:]) or any(s.ul or s.ov for s in spans)
    runs, prev_x1, prev_text = [], None, ""
    if overlap:
        chars = sorted(((x0, x1, c, s) for s in spans for c, x0, x1 in s.chars), key=lambda t: t[0])
        for x0, x1, c, s in chars:
            if c == " " and prev_text.endswith(" "):
                continue
            if prev_x1 is not None and x0 - prev_x1 > 0.12 * body and c != " " and not prev_text.endswith(" "):
                runs.append({"s": " ", **{k: v for k, v in span_attrs(s, line).items() if k in ("sup", "sub")}, "_x0": prev_x1, "_x1": x0, "_sym": s.sym})
            runs.append({"s": c, **span_attrs(s, line, x0, x1), "_x0": x0, "_x1": x1, "_sym": s.sym, "_sz": s.size, "_b": s.base})
            prev_x1, prev_text = max(prev_x1 or x0, x1), c
    else:
        prev_script = None
        for s in spans:
            text = s.text
            sc = script_of(s, line)
            words = re.search(r"[A-Za-z]{2}$", prev_text.strip()) and re.match(r"[A-Za-z]{2}", text.strip())   # "down" "slope"
            if prev_x1 is not None and s.x0 - prev_x1 > 0.12 * body and not text.startswith(" ") and not prev_text.endswith(" ") \
                    and not (sc and sc == prev_script and not words):              # digits of one index are set glyph by glyph
                runs.append({"s": " ", **({sc: 1} if sc else {}), "_x0": prev_x1, "_x1": s.x0, "_sym": False})   # a plain space, not the span's style
            runs.append({"s": text, **span_attrs(s, line), "_x0": s.x0, "_x1": s.x1, "_sym": s.sym, "_sz": s.size, "_b": s.base})
            prev_x1, prev_text, prev_script = s.x1, text, sc
    runs = merge_runs(runs)
    for r in runs:                                        # on the merged runs: a space between two script spans is a run of its own
        if r.get("sup"):
            r["s"] = r["s"].replace("-", "−")
        if r.get("sup") or r.get("sub"):                  # glyph-by-glyph digits join; a space between two words stays ("down slope")
            r["s"] = re.sub(r"(?<![A-Za-z]{2})\s+|\s+(?![A-Za-z]{2})", "", r["s"])
            if re.fullmatch(r"[−\d]+", r["s"]):
                r.pop("i", None)
    runs = merge_runs(runs)                               # runs whose styles now agree join
    if stack:
        runs = stack_scripts(runs)
    return runs if keep_pos else clean_runs(runs)


def stack_scripts(runs):
    """a superscript and a subscript set one over the other (nuclear notation in prose, ⁴₂He) -> one tex run
    {}^{4}_{2}\\mathrm{He}, taking the element symbol from the run that follows"""
    out, i = [], 0
    while i < len(runs):
        r, nx = runs[i], runs[i + 1] if i + 1 < len(runs) else None
        stacked = nx is not None and {bool(r.get("sup")), bool(r.get("sub"))} == {True, False} and \
            {bool(nx.get("sup")), bool(nx.get("sub"))} == {True, False} and bool(r.get("sup")) != bool(nx.get("sup")) and \
            "_x0" in r and "_x0" in nx and nx["_x0"] < r["_x1"] + 0.5 and nx["_x1"] > r["_x0"] - 0.5 and \
            re.fullmatch(r"[\d−-]+", r["s"].strip()) and re.fullmatch(r"[\d−-]+", nx["s"].strip()) and \
            not (i + 2 < len(runs) and (runs[i + 2].get("sup") or runs[i + 2].get("sub"))) and \
            not (out and (out[-1].get("sup") or out[-1].get("sub")))                # a complete stack, not digits set one by one
        if not stacked:
            out.append(r); i += 1; continue
        sup, sub = (r, nx) if r.get("sup") else (nx, r)
        tex = "{}^{" + sup["s"].strip() + "}_{" + sub["s"].strip() + "}"
        i += 2
        if i < len(runs) and "s" in runs[i] and not runs[i].get("sup") and not runs[i].get("sub"):
            m = re.match(r"\s*([A-Z][a-z]?)", runs[i]["s"])
            if m:
                tex += r"\mathrm{" + m.group(1) + "}"
                rest = runs[i]["s"][m.end():]
                runs[i] = {**runs[i], "s": rest}
        out.append({"tex": tex, "_x0": r["_x0"], "_x1": nx["_x1"]})
    return out


def merge_runs(runs):
    """adjacent runs of one style join; a whitespace-only run (a gap, or a space set in another face) becomes a
    leading space on the run after it, and never extends a run's measured reach"""
    def join(runs):
        out = []
        for r in runs:
            nested = (r.get("sub") or r.get("sup")) and "_sz" in r and "_sz" in out[-1] if out else False
            nested = nested and abs(r["_sz"] - out[-1]["_sz"]) > 0.2 * max(r["_sz"], out[-1]["_sz"]) and abs(r.get("_b", 0) - out[-1].get("_b", 0)) > 0.1 * r["_sz"]   # a script of a script
            wide = "_x0" in r and "_x1" in out[-1] and r["_x0"] - out[-1]["_x1"] > 2.5 * r.get("_sz", 10) if out else False   # a gap worth keeping
            if out and not nested and not wide and all(out[-1].get(k) == r.get(k) for k in ("b", "i", "sup", "sub", "u", "ov")) and "tex" not in r and "tex" not in out[-1] \
                    and r.get("s", "").strip() and out[-1].get("s", "").strip():
                out[-1]["s"] += r["s"]
                if "_x1" in r:
                    out[-1]["_x1"] = r["_x1"]
                    out[-1]["_sym"] = out[-1].get("_sym", False) and r.get("_sym", False)
            else:
                out.append(dict(r))
        return out
    out = join(runs)
    styled = lambda r: any(r.get(k) for k in ("b", "i", "u", "sup", "sub", "ov"))
    kept, pending = [], False
    for r in out:
        if "tex" not in r and not r.get("s", "x").strip():
            pending = True
            continue
        if pending:                                      # the space goes to the plain neighbour; to the previous run when both are alike
            prev = kept[-1] if kept and "s" in kept[-1] else None
            if prev is not None and not prev["s"].endswith(" ") and (not styled(prev) or styled(r) or "s" not in r):
                prev["s"] += " "
            elif "s" in r and not r["s"].startswith(" ") and not (prev is not None and prev["s"].endswith(" ")):
                r = {**r, "s": " " + r["s"]}
        pending = False
        kept.append(r)
    if pending and kept and "s" in kept[-1] and not kept[-1]["s"].endswith(" "):
        kept[-1]["s"] += " "
    out = join(kept)
    for r in out:
        if "s" in r:
            r["s"] = re.sub(r"(\d[.·]) (\d)", r"\1\2", re.sub(r"(\d) ([.·]\d)", r"\1\2", re.sub(r"[ \t]+", " ", r["s"])))
    return out


def clean_runs(runs):
    """strip the private position keys and the whitespace at the ends of a run list; runs kept apart only for
    their positions (a wide gap) join"""
    out = []
    for r in ({k: v for k, v in r.items() if not k.startswith("_")} for r in runs):
        if out and "s" in r and "s" in out[-1] and all(out[-1].get(k) == r.get(k) for k in ("b", "i", "sup", "sub", "u", "ov")):
            out[-1] = {**out[-1], "s": re.sub(r"  +", " ", out[-1]["s"] + r["s"])}
        else:
            out.append(r)
    barred = []
    for r in out:                                      # a run under an overline: \bar{} on its (first) letter, the rest as text
        m = re.match(r"\s*([A-Za-z])(.*)", r.get("s", "")) if r.get("ov") else None
        if m:
            barred.append({"tex": "\\bar{" + m.group(1) + "}"})
            if m.group(2).strip():
                barred.append({**{k: v for k, v in r.items() if k != "ov"}, "s": m.group(2)})
        else:
            barred.append({k: v for k, v in r.items() if k != "ov"})
    out = barred
    for i, r in enumerate(out[:-1]):                  # a trailing space of an underlined run is not underlined
        if r.get("u") and r.get("s", "").endswith(" "):
            r["s"] = r["s"].rstrip()
            if "s" in out[i + 1] and not out[i + 1]["s"].startswith(" "):
                out[i + 1]["s"] = " " + out[i + 1]["s"]
        if r.get("s", "").endswith(" ") and (out[i + 1].get("sup") or out[i + 1].get("sub")) and not r.get("sup") and not r.get("sub"):
            r["s"] = r["s"].rstrip()                   # a script sits against its base: "d ²" is "d²"
    if out and "s" in out[0]:
        out[0]["s"] = out[0]["s"].lstrip()
    if out and "s" in out[-1]:
        out[-1]["s"] = out[-1]["s"].rstrip()
    return [r for r in out if r.get("s", "x") or "tex" in r]


def char_runs(line, body):
    """one run per character with its position (for partitioning a fraction); re-merged with merge_chars"""
    out = []
    for s in line["spans"]:
        for c, x0, x1 in s.chars:
            if c.strip():
                out.append({"s": c, **span_attrs(s, line, x0, x1), "_x0": x0, "_x1": x1, "_sym": s.sym, "_y": line["base"], "_yb": s.base, "_size": line["size"], "_y0": s.y0, "_y1": s.y1, "_sz": s.size, "_b": s.base})
    return out


def merge_chars(chars, body):
    """character runs (sorted by x) -> runs, with a space where characters leave a gap"""
    runs, prev = [], None
    for c in chars:
        if prev is not None and c["_x0"] - prev["_x1"] > 0.12 * body and not (c.get("sup") or c.get("sub")):
            runs.append({"s": " ", **{k: v for k, v in c.items() if k in ("b", "i", "sup", "sub", "u", "_sym")}, "_x0": prev["_x1"], "_x1": c["_x0"]})
        runs.append(dict(c))
        prev = c
    for r in runs:
        if r.get("sup"):
            r["s"] = r["s"].replace("-", "−")
    return merge_runs(runs)


def raw_runs(line):
    return [{"s": s.text, "x": round(s.x0, 1), "y": round(s.base, 1), "size": round(s.size, 1), "font": s.font,
             **({"i": 1} if s.italic else {}), **({"b": 1} if s.bold else {})} for s in line["spans"]]


def strip_leading_labels(lines, spec=None, name=None):
    """part labels at the start of a line ('(a)', '(i)', or '(a)(i)', possibly split over several spans) are
    structure the draft already knows: removed from the first lines of a piece, and from any line that starts at
    a recorded label position"""
    label = spec["labels"].get(name) if spec and name not in ("q", "stem") else None
    parent_lab = spec["labels"].get(spec["parents"].get(name)) if spec and name not in ("q", "stem") else None
    for k, ln in enumerate(lines):
        at_label = any(lab and lab["page"] == ln["page"] and abs(lab["rect"][1] - ln["y0"]) < 6 for lab in (label, parent_lab))
        if k > 0 and not at_label:
            continue
        for _ in range(2):
            spans = ln["spans"]
            if not spans:
                break
            done = False
            for n in range(1, min(4, len(spans)) + 1):
                joined = re.sub(r"\s+", "", "".join(x.text for x in spans[:n]))
                m = re.match("^" + LABEL_CORE, joined)
                if not m:
                    continue
                before = re.sub(r"\s+", "", "".join(x.text for x in spans[:n - 1]))
                take = len(m.group(0)) - len(before)                   # characters of the label inside span n
                last = spans[n - 1]
                stripped = re.sub(r"\s+", "", last.text)
                if take >= len(stripped):
                    del spans[:n]
                else:
                    kept = 0; i = 0
                    while i < len(last.text) and kept < take:            # skip `take` non-space characters
                        if not last.text[i].isspace():
                            kept += 1
                        i += 1
                    last.with_text(last.text[i:].lstrip())
                    del spans[:n - 1]
                done = True
                break
            if not done:
                break
        ln["text"] = " ".join(s.text.strip() for s in ln["spans"] if s.text.strip())
        if ln["spans"]:
            ln["x0"] = min(s.x0 for s in ln["spans"])                   # the line now starts where its text does
    return [ln for ln in lines if ln["spans"]]


def gap_above(ln, prev, body):
    """extra space above a block beyond one line's advance (pt), 0 when the block follows at the usual spacing"""
    if prev is None or prev.get("page") != ln.get("page"):
        return 0
    extra = ln["base"] - prev["base"] - 1.25 * body
    return round(extra) if extra > 0.35 * body else 0


def left_edge(lines):
    return min(l["x0"] for l in lines)


def right_edge(lines):
    return max(l["x1"] for l in lines)


def first_word_width(line):
    """the width of the first word of a line (to the first space in its first span, else the span)"""
    if not line["spans"]:
        return 0
    s = line["spans"][0]
    for c, x0, x1 in s.chars:
        if c == " " and x0 > s.x0 + 1:
            return x0 - s.x0
    return s.x1 - s.x0


def alignment(ln, lines):
    """'center' / 'right' for a line set away from the text margin, else None (left). The margin is where most
    lines start; a line sharing its start with another line is an indented list, not a centred one."""
    starts = collections.Counter(round(l["x0"]) for l in lines)
    left = min((x for x, n in starts.items() if n == max(starts.values())), default=left_edge(lines))
    right = ln.get("col_right") or right_edge(lines)
    width = right - left
    if width < 60 or ln["x0"] - left < 0.08 * width:
        return None
    shared = sum(1 for l in lines if l is not ln and abs(l["x0"] - ln["x0"]) < 2)
    body = [s for s in ln["spans"] if not s.mk and not re.fullmatch(r"\s*\(?(½|1½|2½|\d)\)?\s*", s.text)]   # the mark at the right is not the line
    x1 = max((s.x1 for s in body), default=ln["x1"])
    if abs((ln["x0"] - left) - (right - x1)) < 10 and x1 - ln["x0"] < 0.8 * width and not shared:
        return "center"
    if right - x1 < 6 and ln["x0"] - left > 0.3 * width:
        return "right"
    return None


def indent_of(ln, lines):
    """how far a left-aligned line starts in from the text margin (pt), 0 when it starts at the margin"""
    starts = collections.Counter(round(l["x0"]) for l in lines)
    left = min((x for x, n in starts.items() if n == max(starts.values())), default=left_edge(lines))
    dx = ln["x0"] - left
    return round(dx) if dx >= 8 else 0
