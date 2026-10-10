"""Lines -> blocks: paragraphs (with the paper's own breaks), option lists, maths lines, fraction groups and brace
groups, flowed round the figures and tables found among the drawings. Depends on draft_lines and draft_math."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draft_spans import BRACKET_TEX
from draft_lines import (OPTION_LETTERS, line_runs, merge_runs, clean_runs, raw_runs, gap_above, alignment, indent_of,
                         right_edge, first_word_width)
from draft_math import math_like, rough_tex, fraction_tex


class Flags:
    def __init__(self):
        self.items = []

    def add(self, code, note="", block=None):
        self.items.append({"code": code, "note": note, **({"block": block} if block is not None else {})})


def paragraphs(lines, body, flags, offset, mcq=False, prev=None):
    """lines -> p / math / opts blocks; in a multiple-choice question, options start with a lone letter A-E.
    `prev` is the line before these (the gap above the first block is measured from it)"""
    blocks = []
    i = 0
    opts = None
    while i < len(lines):
        ln = lines[i]
        first = ln["spans"][0].text.strip() if ln["spans"] else ""
        letter = first if mcq and first in OPTION_LETTERS and len(first) == 1 and (len(ln["spans"]) > 1 or ln.get("pre") is not None) else None
        if letter is None and mcq and len(ln["spans"]) >= 1 and first in OPTION_LETTERS and len(first) == 1 and i + 1 < len(lines) and abs(lines[i + 1]["base"] - ln["base"]) < 0.5 * body:
            letter = first
        if ln.get("pre") is not None and not (first in OPTION_LETTERS and len(first) == 1):
            blocks.append(ln["pre"]); prev = ln; i += 1
            continue
        if ln.get("pre") is not None:
            letter = first
        if letter:
            if opts is None or OPTION_LETTERS.index(letter) != len(opts["items"]):
                opts = {"t": "opts", "items": []}            # a new list (lists split by a fraction line rejoin in flow)
                blocks.append(opts)
            if ln.get("pre") is not None:
                opts["items"].append([letter, [ln["pre"]]])
                prev = ln; i += 1
                continue
            rest = dict(ln); rest["spans"] = ln["spans"][1:]
            rest["text"] = " ".join(s.text.strip() for s in rest["spans"])
            if rest["spans"] and math_like(rest):
                item_blocks = [{"t": "math", "tex": rough_tex(rest), "raw": raw_runs(rest)}]
                flags.add("maths-in-option", rest["text"], len(blocks) - 1 + offset)
            else:
                item_blocks = [{"t": "p", "runs": line_runs(rest, body)}] if rest["spans"] else []
            opts["items"].append([letter, item_blocks])
            prev = ln; i += 1
            continue
        if opts is not None and ln["x0"] > opts_text_x(opts, lines, i) - 2 and prev is not None and ln["base"] - prev["base"] < 1.8 * body and not letter:
            # continuation of the last option's text
            item = opts["items"][-1][1]
            if item and item[0]["t"] == "p":
                item[0]["runs"] = clean_runs(merge_runs(item[0]["runs"] + [{"s": " "}] + line_runs(ln, body)))
            else:
                item.append({"t": "p", "runs": line_runs(ln, body)})
            prev = ln; i += 1
            continue
        opts = None if (opts and len(opts["items"]) >= 2) else opts
        only_marks = lambda b: b["t"] == "p" and re.fullmatch(r"[\s()½\d]*", "".join(r.get("s", "") for r in b["runs"])) is not None
        if re.fullmatch(r"\((\d|½|1½|2½)\)", ln["text"].strip()) and blocks and blocks[-1]["t"] in ("p", "math") and not only_marks(blocks[-1]):
            if blocks[-1]["t"] == "p":
                blocks[-1]["runs"].append({"s": " " + ln["text"].strip(), "b": 1})
            else:
                blocks[-1]["tex"] += " \\quad " + ln["text"].strip()
            prev = ln; i += 1
            continue
        body_ln = {**ln, "spans": ln["spans"][:-1], "text": " ".join(x.text.strip() for x in ln["spans"][:-1])}
        if ln["spans"] and ln["spans"][-1].mk and len(ln["spans"]) > 1 and math_like(body_ln):     # a maths line ending with its mark
            blocks.append({"t": "math", "tex": rough_tex(body_ln) + " \\quad " + ln["spans"][-1].text.strip(), "raw": raw_runs(ln), "page": ln["page"],
                           **layout_of(ln, lines, prev, body)})
            flags.add("display-maths", ln["text"], len(blocks) - 1 + offset)
            prev = ln; i += 1
            continue
        if math_like(ln):
            blocks.append({"t": "math", "tex": rough_tex(ln), "raw": raw_runs(ln), "page": ln["page"], **layout_of(ln, lines, prev, body)})
            flags.add("display-maths", ln["text"], len(blocks) - 1 + offset)
            prev = ln; i += 1
            continue
        # a paragraph: lines that follow closely
        runs = line_runs(ln, body)
        if re.fullmatch(r"I{1,3}|IV", first) and len(ln["spans"]) > 1 and ln["spans"][1].x0 - ln["spans"][0].x1 > 0.4 * body:
            runs = clean_runs(merge_runs([{"s": first + "\u2003"}] + line_runs({**ln, "spans": ln["spans"][1:]}, body)))
        j = i + 1
        while j < len(lines):
            nx = lines[j]
            gap = nx["base"] - lines[j - 1]["base"]
            nfirst = nx["spans"][0].text.strip() if nx["spans"] else ""
            if nx["page"] != ln["page"] or gap > 1.75 * body or gap < 0.4 * body or math_like(nx) or (mcq and nfirst in OPTION_LETTERS and len(nfirst) == 1):
                break
            if lines[j - 1]["spans"] and lines[j - 1]["spans"][-1].mk:
                break                                       # a line that ends with a mark is a complete point
            if re.fullmatch(r"I{1,3}|IV", nfirst) and len(nx["spans"]) > 1 and nx["spans"][1].x0 - nx["spans"][0].x1 > 0.4 * body:
                break                                       # numbered statements I, II, III
            if nx["x0"] > ln["x0"] + 0.5 * body and lines[j - 1]["x1"] < lines[j - 1]["x0"] + 0.6 * (nx["x1"] - nx["x0"]):
                break                                       # a short line then an indented one: a new block
            pv = lines[j - 1]
            if re.search(r"[.?!:]\s*$", pv["text"]) and pv["x1"] < pv.get("col_right", right_edge(lines)) - 15 and \
                    re.match(r"^[A-Z(\u201c\"]", nx["text"].strip()):
                break                                       # the paper starts the next sentence on a new line
            if nx.get("brace_label") or pv.get("brace_label"):
                break
            if re.match(r"^[·•\u2013-]\s", nx["text"]):
                break                                       # a bulleted item
            if "col_right" in pv:                                 # a scheme column: items are set one per line
                last = pv["spans"][-1] if pv["spans"] else None
                if last is not None and re.fullmatch(r"\(?(½|1½|\d)\)?", last.text.strip()) and (last.bold or "(" in last.text) and len(pv["spans"]) > 1:
                    break                                       # a point ending with its mark
                if re.search(r"[.?!:…]\s*$", pv["text"]) and re.match(r"^[A-Z0-9(\u201c\"]", nx["text"].strip()):
                    break                                       # the next item starts a sentence ("1 mark for ...")
            if "col_right" in pv and pv["x1"] + first_word_width(nx) + 2.0 * body < pv["col_right"] and not alignment(pv, lines):
                break                                       # a scheme column: the next word would have fitted, so the break is the author's
            if runs and runs[-1].get("s", "").rstrip().endswith("-"):
                flags.add("hyphen-at-line-end", runs[-1]["s"], len(blocks) + offset)
            runs = merge_runs(runs + [{"s": " "}] + line_runs(nx, body))
            j += 1
        if runs:
            blk = {"t": "p", "runs": clean_runs(runs), **layout_of(ln, lines, prev, body)}
            text = "".join(r.get("s", "") for r in runs)
            if re.search(r"\bpage \d+", text):
                flags.add("page-reference", text[:80], len(blocks) + offset)
            blocks.append(blk)
        prev = lines[j - 1]
        i = j
    return blocks


def layout_of(ln, lines, prev, body, first=None):
    """the layout keys of a block starting at line `ln`: the gap above (measured from `first`, the block's top
    line, when it differs), then its alignment, else its indent"""
    out = {}
    g = gap_above(first or ln, prev, body)
    if g:
        out["gap"] = g
    al = alignment(ln, lines)
    if al:
        out["align"] = al
    elif indent_of(ln, lines):
        out["indent"] = indent_of(ln, lines)
    return out


def opts_text_x(opts, lines, i):
    return min(ln["spans"][1].x0 for ln in lines[:i] if len(ln["spans"]) > 1 and ln["spans"][0].text.strip() in OPTION_LETTERS) if any(len(ln["spans"]) > 1 and ln["spans"][0].text.strip() in OPTION_LETTERS for ln in lines[:i]) else 1e9


def split_brace_lines(lines, flags, offset, braces=None):
    """a bracket placeholder on a prose line (a brace grouping lines of text, with a label beside it): dropped, the
    label after it set as a line of its own; a brace is recorded (its lines are grouped by flow)"""
    out = []
    for ln in lines:
        br = [s for s in ln["spans"] if s.text in BRACKET_TEX]
        labels = [s for s in ln["spans"] if s.bl]
        if not (br or labels) or (math_like(ln) and not labels):
            out.append(ln); continue
        x = min(s.x0 for s in br + labels)
        for s in br:
            if s.text in "⦃⦄" and braces is not None:
                side = "right" if any(o.x1 <= s.x0 + 1 for o in ln["spans"] if o is not s) else "left"
                braces.append({"y0": s.y0, "y1": s.y1, "x": s.x0, "side": side})
                flags.add("brace", f"a brace {side} of the lines at y={s.y0:.0f}-{s.y1:.0f}")
            else:
                flags.add("brace-in-text", ln["text"][:60], offset + len(out))
        left = [s for s in ln["spans"] if s not in br and s.x1 <= x + 1]
        right = [s for s in ln["spans"] if s not in br and s.x1 > x + 1]
        for spans, lab in ((left, False), (right, True)):
            if not spans:
                continue
            new = dict(ln); new["spans"] = spans
            new["x0"], new["x1"] = spans[0].x0, max(s.x1 for s in spans)
            new["text"] = " ".join(s.text.strip() for s in spans if s.text.strip())
            new["size"] = max(s.size for s in spans)                                      # its own metrics: the baseline of its full-size text
            full = sorted(s.base for s in spans if s.size >= 0.86 * new["size"]) or sorted(s.base for s in spans)
            new["base"] = full[len(full) // 2]
            new["y0"], new["y1"] = min(s.y0 for s in spans), max(s.y1 for s in spans)
            if lab:
                new["brace_label"] = True
            out.append(new)
    return out


def flow(lines, pending, body, flags, bars=(), mcq=False, braces=()):
    """merge the text blocks and the positioned blocks (figures, tables) in page order; the lines beside a brace
    become one brace block with the brace's labels"""
    braces = list(braces)
    lines = split_brace_lines(lines, flags, 0, braces)
    groups, cur = [], []
    boundaries = sorted(pending, key=lambda yb: yb[0])          # (y, block): side-by-side figures share a y
    for ln in lines:
        while boundaries and ln["base"] > boundaries[0][0]:
            groups.append(("text", cur)); cur = []
            groups.append(("blk", boundaries.pop(0)[1]))
        cur.append(ln)
    groups.append(("text", cur))
    for _, b in boundaries:
        groups.append(("blk", b))
    blocks = []
    def text_blocks(v):
        """the blocks of a run of lines, the lines beside each brace grouped under it"""
        out, buf = [], []
        prev = None                                   # the line before the buffer: the gap above its first block
        inside = lambda ln, br: br["y0"] - 0.6 * body <= ln["base"] <= br["y1"] + 0.6 * body
        def flush():
            nonlocal prev
            if buf:
                out.extend(paragraphs_with_fracs(buf, body, flags, len(blocks) + len(out), bars, mcq, prev))
                prev = buf[-1]; buf.clear()
        i = 0
        while i < len(v):
            ln = v[i]
            br = next((b for b in braces if inside(ln, b) and not ln.get("brace_label")), None)
            if br is None:
                buf.append(ln); i += 1; continue
            flush()
            members, labels = [], []
            while i < len(v) and inside(v[i], br):
                (labels if v[i].get("brace_label") else members).append(v[i]); i += 1
            out.append({"t": "brace", "side": br["side"], "lines": paragraphs_with_fracs(members, body, flags, 0, bars, mcq),
                        "label": paragraphs(labels, body, Flags(), 0) if labels else []})
            prev = members[-1] if members else prev
        flush()
        return out
    for kind, v in groups:
        if kind == "text":
            if v:
                blocks += text_blocks(v)
        else:
            blocks.append(v)
    merged = []
    for b in blocks:                      # options split by a fraction line rejoin their list
        if b["t"] == "opts" and merged and merged[-1]["t"] == "opts" and \
                OPTION_LETTERS.index(b["items"][0][0]) == len(merged[-1]["items"]):
            merged[-1]["items"] += b["items"]
        else:
            merged.append(b)
    return merged


def paragraphs_with_fracs(lines, body, flags, offset, bars=(), mcq=False, prev=None):
    """fraction lines (numerator / denominator around a bar) are folded into one math block"""
    out, buf = [], []
    def flush():
        nonlocal prev
        if buf:
            out.extend(paragraphs(buf, body, flags, offset + len(out), mcq, prev))
            prev = buf[-1]
            buf.clear()
    i = 0
    while i < len(lines):
        if lines[i].get("frac"):
            flush()
            grp = [lines[i]]
            while i + 1 < len(lines) and lines[i + 1]["base"] - lines[i]["base"] < 1.9 * body and \
                    (lines[i + 1].get("frac") or math_like(lines[i + 1]) or re.fullmatch(r"\(\d\)", lines[i + 1]["text"].strip())):
                i += 1; grp.append(lines[i])
            y0, y1 = grp[0]["y0"] - body, grp[-1]["y1"] + body
            mine = [b for b in bars if y0 <= b.y0 <= y1]
            letter = None
            if mcq:                                             # an option whose text is a fraction: the letter stays an option
                for ln in grp:
                    if ln["spans"] and ln["spans"][0].text.strip() in OPTION_LETTERS and len(ln["spans"][0].text.strip()) == 1 and ln["spans"][0].x0 < ln["x0"] + 2:
                        letter = ln["spans"].pop(0); break
            tex = fraction_tex(grp, mine, body) if mine else None
            if tex is None:
                tex = " \\\\ ".join(rough_tex(ln) for ln in grp)
                flags.add("fraction-unresolved", " | ".join(ln["text"] for ln in grp), offset + len(out))
            else:
                flags.add("fraction", " | ".join(ln["text"] for ln in grp), offset + len(out))
            widest = max(grp, key=lambda l: l["x1"] - l["x0"])
            prev_line = lines[lines.index(grp[0]) - 1] if lines.index(grp[0]) > 0 else None
            block = {"t": "math", "tex": tex, "raw": [r for ln in grp for r in raw_runs(ln)], "page": grp[0]["page"],
                     **layout_of(widest, lines, prev_line, body, first=grp[0])}
            if letter is not None:
                for k in ("gap", "indent", "align"):            # an option's text sits by its letter, not by its own layout
                    block.pop(k, None)
                buf.append({**grp[0], "spans": [letter], "text": letter.text.strip(), "pre": block})
            else:
                flush()
                out.append(block)
                prev = grp[-1]
            i += 1
        else:
            buf.append(lines[i]); i += 1
    flush()
    return out
