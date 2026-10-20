"""The maths fallback (docs/converter.md, "Maths fallback"): formulas the rules read wrongly, transcribed by a
model from their image. Paid: within the maintainer's budget, as batches; answers are stored and reused.

  .venv/bin/python tools/convert.py --stage maths-model [ids…|--all|--failed]   (only formulas failing the maths
                                                                                 check and without a stored answer)
  answers: courses/<course>/maths_model.json  {key: {"tex", "model", "ok", "why", "usage", "tries"}}   (in git: paid for)
  by hand: courses/<course>/maths_hand.json   {key: {"tex": …} or {"not_formula": "what it is"}, "note": …}: what a
           maintainer read where the model could not; it wins over the model's answer
  choose(src, page, ph, size) -> (LaTeX, how, expect): a hand fix, else the model's verified answer, else the
      rules' -- the one choice the export, the maths check and the review lists make (expect: the rules' printed
      glyphs and their places, tex.latex's; None for the others)
  override(src, page, ph) -> the stored LaTeX for a formula, if its answer passed (or was given by hand)
  not_formula(src, page, ph) -> what it is, when the model or a maintainer said the glyphs are no formula
  failing(ids) -> the formulas the model would be asked about (free: no model call)

Each formula is sent as a picture of its place on the page with its text layer and the rules' reading (and why that
failed); the answer is kept only if MathJax compiles it, it holds the text layer's characters (more only where the
formula has characters drawn as outlines) and, drawn with the formula's own settings, it looks like the printed
formula as the maths check judges every formula (look.compare_formula). Only formulas the rules may have misread
are asked: a failure of the reading, or a look differing by ASK em² in one place or more, or drawn 1.25 times
taller or shorter (a look's smaller differences are MathType's spacing, which an answer would only repeat).
A second try gets the reason the first failed. Each try goes as one batch (tools/batches.py: half the price, every paid
request's way) and the stage waits for it (a day at most); a run stopped while waiting leaves the batch's id in
cache/maths_model_batch.json, and the next run collects it rather than paying for it again. Model: CONVERT_MODEL,
default claude-opus-5-5.
"""
import base64, hashlib, json, os, sys
from collections import Counter
import pymupdf
import batches
from common import COURSE_DIR, CONFIG, pdf_path

MODEL = os.environ.get("CONVERT_MODEL", "claude-opus-5-5")
STORE = os.path.join(COURSE_DIR, "maths_model.json")
SCALE = 4
TRIES = 2
ASK = 0.05         # em²: a look's difference in one place this big or more may be a misreading (asked)
SYSTEM = f"You transcribe one formula from an SQA {CONFIG['name']} exam paper or marking scheme into LaTeX for MathJax 4.\n" + """\
Write exactly what is printed, in the order printed, nothing added or left out:
- italic letters as plain letters (x, v, E); upright letters in units, labels and element symbols as \\mathrm{} (\\mathrm{m\\,s^{-1}}, \\mathrm{He}); words as \\text{}
- Greek letters: italic ones as \\lambda etc., upright ones as \\mathrm{λ} (the character itself inside \\mathrm)
- a fraction printed stacked as \\dfrac{}{} when its parts are as large as the surrounding text, \\frac{}{} when smaller; a slanted fraction as {}^{a}/_{b} only if printed so
- the decimal point as printed: a raised dot as {\\cdot}, a full stop as .
- tall brackets round a fraction as \\left( \\right); nuclear notation as {}^{A}_{Z}\\mathrm{X}
- spaces: \\  between a number and its unit, \\quad where the paper leaves a wide gap
Reply with the LaTeX only: no $ signs, no explanation.
If the picture is not a formula (a table's headings and values, labels of a diagram, ordinary text), reply
NOT A FORMULA: followed by a few words saying what it is."""


def _load():
    return json.load(open(STORE)) if os.path.exists(STORE) else {}


def _save(store):
    _pages.clear()                                        # (answers added: their pages looked up afresh)
    with open(STORE, "w") as fh:
        json.dump(store, fh, ensure_ascii=False, indent=1, sort_keys=True)


def key_of(src, page, ph):
    b = ph["box"]
    return f"{src}:{page}:{round(b[0])},{round(b[1])},{round(b[2])},{round(b[3])}"


HAND = os.path.join(COURSE_DIR, "maths_hand.json")
_hand = None


def _by_hand():
    global _hand
    if _hand is None:
        _hand = json.load(open(HAND))["formulas"] if os.path.exists(HAND) else {}
    return _hand


MATCH = 0.5      # a stored answer goes with the formula on its page whose box overlaps its own by this much (the
                 # rules' formula boxes move a little as they improve)


_pages = {}             # id(table) -> {(src, page): [(box, answer)]}: a formula's answer looked up on its own page


def _find(table, src, page, ph):
    key = key_of(src, page, ph)
    if key in table:
        return table[key]
    if id(table) not in _pages:
        by = _pages[id(table)] = {}
        for other, v in table.items():
            s, p, box = other.rsplit(":", 2)
            by.setdefault((s, int(p)), []).append(([float(x) for x in box.split(",")], v))
    b = ph["box"]
    best, score = None, 0.0
    for o, v in _pages[id(table)].get((src, page), ()):
        ix = max(0.0, min(o[2], b[2]) - max(o[0], b[0])) * max(0.0, min(o[3], b[3]) - max(o[1], b[1]))
        union = (o[2] - o[0]) * (o[3] - o[1]) + (b[2] - b[0]) * (b[3] - b[1]) - ix
        if union > 0 and ix / union > score:
            best, score = v, ix / union
    return best if score >= MATCH else None


def override(src, page, ph):
    h = _find(_by_hand(), src, page, ph)
    if h is not None:
        return h.get("tex")
    a = _find(_store(), src, page, ph)
    return a["tex"] if a and a.get("ok") and not a.get("not_formula") else None


def choose(src, page, ph, size):
    """a formula's LaTeX, how it was read and what it printed: a hand fix ("hand"), the model's verified answer
    ("model"), else the rules' (tex.latex, "rules", with its expected glyphs): the one choice the export, the maths
    check and the review lists all make (a hand entry without LaTeX leaves the rules' in place, as override does)"""
    from converter import tex
    from converter.page import pages
    h = _find(_by_hand(), src, page, ph)
    if h is not None and h.get("tex"):
        return tex.prescripts(h["tex"]), "hand", None
    if h is None:
        a = _find(_store(), src, page, ph)
        if a and a.get("ok") and not a.get("not_formula"):
            return tex.prescripts(a["tex"]), "model", None
    t, expect = tex.latex(ph, pages(src)[page], size)
    return t, "rules", expect


def not_formula(src, page, ph):
    h = _find(_by_hand(), src, page, ph)
    if h is not None:
        return h.get("not_formula")
    a = _find(_store(), src, page, ph)
    return a.get("not_formula") if a else None


_cache = None


def _store():
    global _cache
    if _cache is None:
        _cache = _load()
    return _cache


PENDING = os.path.join(COURSE_DIR, "cache", "maths_model_batch.json")   # a batch sent, not yet collected
WAIT = 24 * 3600     # s: a batch ends within a day


def _answers(asks, wait=WAIT):
    """{custom_id: (text, usage) or None} for these requests ({custom_id: content}), sent as one batch; a batch sent
    before and not collected is collected first, and its answers are not asked again"""
    got = {}
    if os.path.exists(PENDING):
        batch = json.load(open(PENDING))["batch"]
        b = batches.wait(batch, wait) or sys.exit(f"batch {batch} still running: run the stage again later")
        got = {k: v for k, v in batches.results(b).items() if k in asks}
        os.remove(PENDING)
    todo = {cid: content for cid, content in asks.items() if cid not in got}
    if todo:
        batch = batches.submit([{"custom_id": cid, "params": {"model": MODEL, "max_tokens": 1024, "system": SYSTEM,
                                                               "messages": [{"role": "user", "content": content}]}}
                                for cid, content in todo.items()])
        with open(PENDING, "w") as fh:
            json.dump({"batch": batch}, fh)
        print(f"batch {batch}: {len(todo)} formulas", flush=True)
        b = batches.wait(batch, wait) or sys.exit(f"batch {batch} still running: run the stage again to collect it")
        got.update(batches.results(b))
        os.remove(PENDING)
    return got


def _image(src, page, box, pad=4.0):
    doc = pymupdf.open(pdf_path(src))
    clip = pymupdf.Rect(box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad)
    pix = doc[page].get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), clip=clip, alpha=False)
    return pix


_originals = []


def verify(tex, f):
    """(ok, why) for an answer: it compiles, holds the text layer's characters, and looks like the printed formula"""
    from converter.checks import PIECE_CHARS
    from converter.mathjax import typeset
    from converter.tex import canon
    from converter import look
    r = typeset([{"id": "a", "tex": tex, "size": f["size"], **f["own"]}])["a"]
    if not r["ok"]:
        return False, "does not compile: " + str(r.get("error"))[:100]
    norm = lambda c: canon(PIECE_CHARS.get(c, c))
    skip = set("()[]{}√⎯")
    got = Counter(norm(g["c"]) for g in r["glyphs"] if not g["c"].isspace() and norm(g["c"]) and norm(g["c"]) not in skip)
    want = Counter(norm(c) for c in f["chars"] if not c.isspace() and norm(c) and norm(c) not in skip)
    if f.get("outline"):
        if want - got:
            return False, "leaves out " + "".join((want - got).elements())
    elif got != want:
        return False, "characters differ: missing " + "".join((want - got).elements()) + ", extra " + "".join((got - want).elements())
    if not _originals:
        _originals.append(look.Originals())
    O, bo, _ = look.printed_formula(f["look"], look.SCALE, _originals[0])
    R, br = look.svg_ink(r["svg"], f["size"], look.SCALE, f["own"].get("sy", 1.0))
    res = look.compare_formula(O, bo, R, br, f["size"] * look.SCALE)
    return (True, None) if res["ok"] else (False, "it does not look like the printed one: " + res["why"])


def _own(run):
    """a formula's own settings as an answer of the model's is drawn with them (not the spacing fitted to the rules'
    reading: formula_run fits none for it)"""
    from converter.mathjax import own
    return {k: v for k, v in own(run).items() if k not in ("rel", "bin")}


def _worth(bad):
    """a failing formula the model may read better: its reading failed, or its look differs by ASK in one place or
    its height by 1.25"""
    looks = bad.get("looks")
    if not bad["why"].startswith("looks:") or not looks or not looks.get("measure"):
        return True
    m = looks["measure"]
    return max([a for side in m["far"] for a, _ in side] + [0.0]) >= ASK or not 0.8 <= m["tall"] <= 1.25


def failing(ids):
    """the formulas of these questions that fail the maths check, worth asking (_worth), and have no stored answer or
    one that failed with tries left (a run stopped while its second try's batch ran: that batch is collected, not sent
    again); each with its tries so far and its last answer"""
    from converter import spec as spec_mod, checks
    from converter.sections import sections, style_of, each_formula
    from converter import tex as texmod
    from converter.page import pages
    from converter.assemble import formula_run
    out = []
    for qid in ids:
        sp = spec_mod.spec(qid)
        secs = sections(sp)
        bad = {b["key"]: b for b in checks.maths(sp, secs)["bad"] if _worth(b)}
        if not bad:
            continue
        for side, piece, src, sec, ph, _ in each_formula(sp, secs):
            key = key_of(src, sec["page"], ph)
            a = _find(_store(), src, sec["page"], ph)
            if key not in bad or _find(_by_hand(), src, sec["page"], ph) or a and (
                    a.get("ok") or a.get("not_formula") or a.get("tries", TRIES) >= TRIES):
                continue
            t, _ = texmod.latex(ph, pages(src)[sec["page"]], style_of(src)["size"])
            out.append({"qid": qid, "src": src, "page": sec["page"], "box": ph["box"], "tex": t, "why": bad[key]["why"],
                        "size": ph["size"], "outline": ph.get("outline"), "own": _own(formula_run(src, sec["page"], ph,
                                                                                                style_of(src))[0]),
                        "look": {"doc": src, "page": sec["page"], "glyphs": ph["glyphs"], "drawings": ph["drawings"],
                                 "box": ph["box"], "y": ph["y"], "size": ph["size"]},
                        "chars": [ph["chars"][n] for n in sorted(ph["chars"], key=lambda n: n)],
                        "text": ph["text"], "key": key, "tries": a.get("tries", TRIES) if a else 0,
                        "last": (a["tex"], a.get("why")) if a else None})
    return out


def recheck(ids):
    """the stored answers of these questions judged again as an answer is judged now (verify: free, no model call):
    those that no longer pass are kept, not used (the rules' reading is), and not asked again"""
    from converter import spec as spec_mod
    from converter.sections import sections, style_of, each_formula
    from converter.assemble import formula_run
    store, changed = _store(), 0
    for qid in ids:
        sp = spec_mod.spec(qid)
        for side, piece, src, sec, ph, _ in each_formula(sp, sections(sp)):
            a = _find(store, src, sec["page"], ph)
            if not a or a.get("not_formula") or not a.get("tex"):
                continue
            f = {"size": ph["size"], "outline": ph.get("outline"), "chars": [ph["chars"][n] for n in sorted(ph["chars"])],
                 "own": _own(formula_run(src, sec["page"], ph, style_of(src))[0]),
                 "look": {"doc": src, "page": sec["page"], "glyphs": ph["glyphs"], "drawings": ph["drawings"],
                          "box": ph["box"], "y": ph["y"], "size": ph["size"]}}
            ok, why = verify(a["tex"], f)
            if ok != a.get("ok") or why != a.get("why"):
                a["ok"], a["why"] = ok, why
                changed += 1
    if changed:
        _save(store)
    print(f"{changed} stored answers judged anew")


def run(ids):
    recheck(ids)
    store, todo, spent = _store(), failing(ids), Counter()
    asked = {}                                            # key -> (formula, picture, note)
    for f in todo:
        pix = _image(f["src"], f["page"], f["box"])
        img = {"type": "image", "source": {"type": "base64", "media_type": "image/png",
                                           "data": base64.b64encode(pix.tobytes("png")).decode()}}
        note = (f"The PDF's text layer has these characters, left to right: {f['text']}\n"
                f"Our rules read it as: {f['tex']}\nThat failed the check: {f['why']}")
        asked[f["key"]] = (f, img, note)
    last = {f["key"]: f["last"] for f in todo if f.get("last")}
    tries = {f["key"]: f.get("tries", 0) for f in todo}          # (a try's request is named by it: a batch sent and
    left = list(asked)                                            # not collected is the same requests, collected)
    while left:
        cid = {k: hashlib.sha1(f"{k}|{tries[k]}".encode()).hexdigest()[:24] for k in left}
        got = _answers({cid[k]: [asked[k][1], {"type": "text", "text": asked[k][2] + (
            f"\nYour last answer, {last[k][0]}, failed: {last[k][1]}" if k in last else "")}] for k in left})
        again = []
        for k in left:
            f, reply = asked[k][0], got.get(cid[k])
            if reply is None:                             # (no answer: the formula stays failing, asked next run)
                continue
            answer, usage = reply[0].strip().strip("$ \n"), reply[1]
            spent.update(usage)
            tries[k] += 1
            if answer.upper().startswith("NOT A FORMULA"):     # (what it is instead: its glyphs stay text)
                store[k] = {"tex": "", "not_formula": answer.split(":", 1)[-1].strip(), "model": MODEL, "ok": False,
                            "qid": f["qid"], "rules": f["tex"], "usage": usage, "tries": tries[k]}
            else:
                ok, why = verify(answer, f)
                store[k] = {"tex": answer, "model": MODEL, "ok": ok, "why": why, "qid": f["qid"], "rules": f["tex"],
                            "usage": usage, "tries": tries[k]}
                if not ok and tries[k] < TRIES:
                    last[k] = (answer, why)
                    again.append(k)
        _save(store)
        left = again
    for f in todo:
        a = store.get(f["key"], {})
        print(f"{'not' if a.get('not_formula') else 'ok ' if a.get('ok') else 'BAD'} {f['qid']:28} {a.get('tex', '')[:70]}"
              + ("" if a.get("ok") or a.get("not_formula") else f"   ({a.get('why', 'no answer')})"))
    settled = [f for f in todo if store.get(f["key"], {}).get("ok") or store.get(f["key"], {}).get("not_formula")]
    print(f"\n{len(settled)}/{len(todo)} formulas answered (not formulas included); tokens: {dict(spent)}")
    return len(todo) - len(settled)
