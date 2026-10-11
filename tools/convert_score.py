"""Score drafts against the truth set (docs/draft_redesign.md, "How we know it works").

  python tools/convert_score.py                    both halves, the current drafts (tools/convert/draft/)
  python tools/convert_score.py --store draft-old  another store under tools/convert/ (e.g. a saved baseline)
  python tools/convert_score.py --show <id>        the differences for one question
  python tools/convert_score.py --per-question     a line per development question

Each piece and marking row is flattened into a stream of characters, each carrying its block kind (p, math, cell,
option, brace) and its style (b, i, u, sup, sub); maths contributes the letters its LaTeX prints, as the text checks
do. The truth and the draft streams are aligned and scored:

  text      1 - character error rate of the text with its spaces (edit distance / truth length)
  letters   the same on letters and digits only (what is said, whatever the spacing)
  spaces    F1 of the word breaks (where one stream has a space between two aligned characters)
  style     share of aligned characters whose style matches
  kind      share of aligned characters in the same kind of block
  breaks    F1 of block starts (a new paragraph, a new line of maths, a new cell)
  maths     similarity of the piece's maths (normalised LaTeX of its maths blocks, joined) to the draft's
  figures   F1 of figures matched by box overlap (intersection over union of at least a half)
  align     share of truth blocks whose alignment the draft gives (blocks matched by their first character)
  marks     share of marking rows whose max mark matches

Both halves (truth_dev, truth_held) are reported separately. The held-out half is no longer kept unseen (the user
dropped that rule on 2026-10-10); a fix must still be a general rule, never written for one question."""
import argparse, collections, difflib, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import load_json
from convert_common import CONVERT_DIR, bank_ids, tex_letters, canon, row_letter_cells

TRUTH_DIR = os.path.join(CONVERT_DIR, "truth")
STYLES = ("b", "i", "u", "sup", "sub")


# ---------------------------------------------------------------- flattening
class Stream:
    """a flattened piece: characters with (block kind, style); maths as the symbols it prints"""
    def __init__(self):
        self.chars, self.attrs, self.starts, self.blocks, self.maths, self.figs = [], [], set(), [], [], []

    def add(self, text, kind, style):
        for c in text:
            self.chars.append(c); self.attrs.append((kind, style))

    def start(self, block):
        """a new block begins at the next character"""
        if self.chars and self.chars[-1] != "\n":
            self.chars.append("\n"); self.attrs.append(("sep", ()))
        self.starts.add(len(self.chars))
        self.blocks.append((len(self.chars), block))

    @property
    def text(self):
        return "".join(self.chars)


MATH_SYMBOLS = {"cdot": "·", "times": "×", "rightarrow": "→", "to": "→", "approx": "≈", "le": "≤", "leq": "≤", "ge": "≥",
                "geq": "≥", "pm": "±", "propto": "∝", "infty": "∞", "Rightarrow": "⇒", "ne": "≠", "div": "÷", "circ": "°",
                "sim": "∼", "therefore": "∴", "prime": "'", "%": "%", "surd": "√", "sqrt": "√"}


def math_plain(tex):
    """what a piece of LaTeX prints, as plain symbols without spaces (spacing in maths is LaTeX's own business):
    letters and digits, operators, Greek, ½ for \frac{1}{2}"""
    from convert_common import GREEK_TEX
    t = re.sub(r"\\[dt]?frac\s*\{\s*1\s*\}\s*\{\s*2\s*\}", "½", tex)
    t = re.sub(r"\\%", "%", t)
    def cmd(m):
        name = m.group(1)
        if name in MATH_SYMBOLS:
            return MATH_SYMBOLS[name]
        if name in GREEK_TEX:
            return GREEK_TEX[name]
        if name.startswith("var") and name[3:] in GREEK_TEX:
            return GREEK_TEX[name[3:]]
        if name in ("sin", "cos", "tan", "log", "ln", "exp"):
            return name
        return ""
    t = re.sub(r"\\([A-Za-z]+)", cmd, t)
    t = re.sub(r"[{}\s\\^_&]", "", t)
    return canon(t).replace("-", "−")


def norm_text(s):
    return re.sub(r"[ \t]+", " ", canon(s))           # a tab stop is layout: it reads as a space


def flatten(blocks, st, kind="p"):
    for b in blocks or []:
        if not isinstance(b, dict):
            continue
        t = b.get("t")
        if t == "p":
            st.start(b)
            for r in b.get("runs", []):
                if "tex" in r:
                    st.add(math_plain(r["tex"]), kind + ":tex", ())
                else:
                    st.add(norm_text(r.get("s", "")), kind, tuple(k for k in STYLES if r.get(k)))
        elif t == "math":
            for i, line in enumerate(re.split(r"\\\\", b.get("tex", ""))):
                st.start(b if i == 0 else {"t": "math-line"})
                st.add(math_plain(line), "math", ())
            st.maths.append(norm_tex(b.get("tex", "")))
        elif t == "fig":
            st.figs.append((b.get("page"), b.get("box")))
        elif t == "table":
            letters = {id(c) for c in row_letter_cells(b)}      # their alignment means nothing: not compared
            for row in b.get("rows", []):
                for cell in row:
                    if cell:
                        flatten([{k: v for k, v in c.items() if k != "align"} if isinstance(c, dict) else c for c in cell]
                                if id(cell) in letters else cell, st, "cell")
        elif t in ("opts", "list"):
            kind_ = "opt" if t == "opts" else "list"
            for letter, bl in b.get("items", []):
                st.start({"t": kind_})
                st.add(letter, kind_ + "-label", ())
                flatten(bl, st, kind_)
        elif t == "brace":
            flatten(b.get("lines"), st, "brace")
            flatten(b.get("label"), st, "brace-label")


def norm_tex(tex):
    """LaTeX with the differences that do not change what is printed taken out"""
    t = re.sub(r"\\(quad|qquad|,|;|:|!| )", " ", tex)
    t = re.sub(r"\\(left|right)", "", t)
    for _ in range(3):                                     # weight is style, not content
        t = re.sub(r"\\(mathbf|boldsymbol|mathit|textbf)\{([^{}]*)\}", r"\2", t)
    t = re.sub(r"\\(mathrm|text|textrm)\{([^{}]*)\}", r"\2", t)
    t = re.sub(r"\{\}", "", t)
    return re.sub(r"\s+", "", t)


def streams(item):
    """{(where, name): Stream} for every piece and marking row of an item (truth or draft)"""
    out = {}
    for name, p in (item.get("pieces") or {}).items():
        st = Stream(); flatten(p.get("blocks") if isinstance(p, dict) else [], st); out[("piece", name)] = st
    for name, r in (item.get("ms") or {}).items():
        st = Stream(); flatten(r.get("answer"), st); flatten(r.get("guidance"), st, "guide"); out[("ms", name)] = st
    return out


# ---------------------------------------------------------------- comparing
def iou(a, b):
    x0, y0, x1, y1 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x1 - x0) * max(0, y1 - y0)
    area = lambda r: max(0, r[2] - r[0]) * max(0, r[3] - r[1])
    u = area(a) + area(b) - inter
    return inter / u if u else 0


def f1(tp, fp, fn):
    return (tp, fp, fn)


def compare(truth, draft):
    """counts for one stream pair -> Counter"""
    c = collections.Counter()
    tt, dt = truth.text, draft.text
    sm = difflib.SequenceMatcher(None, tt, dt, autojunk=False)
    # edit distance from the opcodes (an approximation of Levenshtein good enough to rank drafts)
    edits = sum(max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != "equal")
    c["text_err"] += edits; c["text_len"] += len(tt)
    lt, ld = [ch for ch in tt if ch.isalnum()], [ch for ch in dt if ch.isalnum()]
    sl = difflib.SequenceMatcher(None, lt, ld, autojunk=False)
    c["let_err"] += sum(max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sl.get_opcodes() if op != "equal"); c["let_len"] += len(lt)
    # aligned characters: style and kind
    pairs = [(i, j) for a, b, n in sm.get_matching_blocks() for i, j in zip(range(a, a + n), range(b, b + n))]
    tmap = dict(pairs)
    for i, j in pairs:
        if tt[i].isspace():
            continue
        tk, ts = truth.attrs[i]; dk, ds = draft.attrs[j]
        c["aligned"] += 1
        c["style_ok"] += ts == ds
        c["kind_ok"] += tk.split(":")[0] == dk.split(":")[0]
    # word breaks: between consecutive non-space truth characters both aligned
    tnon = [i for i, ch in enumerate(tt) if not ch.isspace()]
    for a, b in zip(tnon, tnon[1:]):
        if a in tmap and b in tmap:
            t_sp = any(tt[k] in " \n" for k in range(a + 1, b))
            d_sp = any(dt[k] in " \n" for k in range(tmap[a] + 1, tmap[b]))
            c["sp_tp"] += t_sp and d_sp; c["sp_fn"] += t_sp and not d_sp; c["sp_fp"] += d_sp and not t_sp
    # block starts: a truth start whose first character aligns to a draft start
    dstarts = draft.starts
    for s in truth.starts:
        k = next((k for k in range(s, len(tt)) if not tt[k].isspace()), None)
        if k is None or k not in tmap:
            c["br_fn"] += 1; continue
        j = tmap[k]
        jj = j
        while jj > 0 and dt[jj - 1] == " ":
            jj -= 1
        c["br_tp" if jj in dstarts else "br_fn"] += 1
    inv = {j: i for i, j in pairs}
    for s in dstarts:
        k = next((k for k in range(s, len(dt)) if not dt[k].isspace()), None)
        if k is None or k not in inv:
            c["br_fp"] += 1; continue
        i = inv[k]
        ii = i
        while ii > 0 and tt[ii - 1] == " ":
            ii -= 1
        if ii not in truth.starts:
            c["br_fp"] += 1
    # maths: by the similarity of the normalised LaTeX (exact matches would turn on spellings that print the same)
    # (all of a piece's maths together: how the working is split into blocks is scored under breaks)
    if truth.maths:
        tm, dm = "\\".join(truth.maths), "\\".join(draft.maths)
        c["math_n"] += len(tm)
        c["math_ok"] += len(tm) * difflib.SequenceMatcher(None, tm, dm, autojunk=False).ratio()
    # figures
    used = set()
    for page, box in truth.figs:
        c["fig_t"] += 1
        hit = next((k for k, (p2, b2) in enumerate(draft.figs) if k not in used and p2 == page and box and b2 and iou(box, b2) >= 0.5), None)
        if hit is not None:
            used.add(hit); c["fig_tp"] += 1
    c["fig_d"] += len(draft.figs)
    # alignment of truth blocks, matched by their first character
    dblock = {}
    for pos, b in draft.blocks:
        k = next((k for k in range(pos, len(dt)) if not dt[k].isspace()), None)
        if k is not None:
            dblock[k] = b
    for pos, b in truth.blocks:
        k = next((k for k in range(pos, len(tt)) if not tt[k].isspace()), None)
        if k is None or b.get("t") not in ("p", "math"):
            continue
        c["al_n"] += 1
        j = tmap.get(k)
        db = dblock.get(j) if j is not None else None
        c["al_ok"] += db is not None and (b.get("align") or "left") == (db.get("align") or "left")
    return c


def score_item(truth, draft):
    c = collections.Counter()
    ts, ds = streams(truth), streams(draft or {})
    for key, st in ts.items():
        c += compare(st, ds.get(key) or Stream())
    for name, r in (truth.get("ms") or {}).items():
        c["mark_n"] += 1
        dm = ((draft or {}).get("ms") or {}).get(name, {}).get("mark")
        c["mark_ok"] += dm == r.get("mark")
    return c


def summary(c):
    rate = lambda a, b: (c[a] / c[b]) if c[b] else None
    f = lambda tp, fp, fn: (2 * c[tp] / (2 * c[tp] + c[fp] + c[fn])) if (c[tp] + c[fp] + c[fn]) else None
    return collections.OrderedDict([
        ("text", 1 - c["text_err"] / c["text_len"] if c["text_len"] else None),
        ("letters", 1 - c["let_err"] / c["let_len"] if c["let_len"] else None),
        ("spaces", f("sp_tp", "sp_fp", "sp_fn")),
        ("style", rate("style_ok", "aligned")),
        ("kind", rate("kind_ok", "aligned")),
        ("breaks", f("br_tp", "br_fp", "br_fn")),
        ("maths", rate("math_ok", "math_n")),
        ("figures", (2 * c["fig_tp"] / (c["fig_t"] + c["fig_d"])) if (c["fig_t"] + c["fig_d"]) else None),
        ("align", rate("al_ok", "al_n")),
        ("marks", rate("mark_ok", "mark_n")),
    ])


def fmt(s):
    return "  ".join(f"{k} {v * 100:5.1f}" if v is not None else f"{k}   -  " for k, v in s.items())


def load_store(store, qid):
    return load_json(os.path.join(CONVERT_DIR, store, qid + ".json"))


def truths(bank):
    out = []
    for qid in bank_ids(bank):
        t = load_json(os.path.join(TRUTH_DIR, qid + ".json"))
        if t and t.get("status") in ("checked", "confirmed"):
            out.append((qid, t))
    return out


def show(qid, store):
    t = load_json(os.path.join(TRUTH_DIR, qid + ".json"))
    d = load_store(store, qid)
    ts, ds = streams(t), streams(d or {})
    for key, st in ts.items():
        dst = ds.get(key) or Stream()
        s = summary(compare(st, dst))
        print(f"--- {key[0]} {key[1]}   {fmt(s)}")
        for line in difflib.unified_diff(st.text.split("\n"), dst.text.split("\n"), "truth", "draft", lineterm="", n=0):
            if not line.startswith(("---", "+++", "@@")):
                print("   " + line)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--store", default="draft")
    ap.add_argument("--show")
    ap.add_argument("--per-question", action="store_true")
    a = ap.parse_args()
    if a.show:
        show(a.show, a.store); return
    for bank in ("truth_dev", "truth_held"):
        items = truths(bank)
        tot, fam = collections.Counter(), collections.defaultdict(collections.Counter)
        for qid, t in items:
            c = score_item(t, load_store(a.store, qid))
            tot += c; fam["modern" if qid.startswith("modern") else "old"] += c
            if a.per_question and bank == "truth_dev":
                print(f"  {qid:28} {fmt(summary(c))}")
        print(f"{bank} ({len(items)} questions with truth)\n  all     {fmt(summary(tot))}")
        for k in sorted(fam):
            print(f"  {k:7} {fmt(summary(fam[k]))}")


if __name__ == "__main__":
    main()
