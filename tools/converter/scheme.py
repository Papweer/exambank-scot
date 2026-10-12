"""Marking pieces -> scheme rows (docs/editor_plan.md, "Marking schemes are rows; the table is drawn").

  row(piece, layout_cols) -> {"response": Frame, "marks": "2" | None, "guidance": Frame} (a Frame: {"w", "h",
      "objects"}): a marking piece as printed, its table's columns given roles by what they hold:
        label columns   leading columns of labels and numbers only (the renderer draws them from the part keys)
        marks           the first column holding a marks slot: the row's max mark; a marks column right of it is the
                        old schemes' outer margin (the question's total) and is dropped
        response        the first column of text (an old scheme's per-line marks inside it stay there, kept to the
                        cell's right edge by re-setting)
        guidance        the next column of text ("Notes" in the old schemes); any further text column joins it
      Objects outside the table (a brace drawn beside the working, a figure) go to the column their centre is in; the
      corner bits of the rules (shapes under 4 pt) are dropped. A piece without a table takes its columns from the
      question's other marking pieces (the same document's layout), else is all response.
  The cell contents keep their printed positions, moved so the leftmost starts at the cell's padding; re-setting
  fits them to the modern widths (WIDTHS).
"""
import re
from converter.page import pages

LABEL = re.compile(r"^(\d{1,2}\.?|\((?:[a-h]|[ivx]+|[A-D])\)|[a-h]|[A-D]|[ivx]+)$")   # a label printed as text
                                                                          # (the revised schemes print "a", "ii" bare)
LABELS, RESPONSE, MARKS, GUIDANCE = 84.0, 193.0, 40.0, 193.0   # pt: the modern papers' columns (3 x 28 for labels)
WIDTHS = {"response": RESPONSE, "guidance": GUIDANCE}
PAD = 4.0              # pt: a cell's text starts this far in (the modern papers': 3.9)
TINY = 4.0             # pt: a shape smaller than this both ways is a rule's corner, not content
LABEL_COL = 60.0       # pt: a label column is no wider


def _centre(o):
    b = o.get("from") or [o["x"], o["y"], o["x"] + o.get("w", 0.0), o["y"] + o.get("h", 0.0)]
    return (b[0] + b[2]) / 2, (b[1] + b[3]) / 2


def _text(o):
    return "".join(r.get("s", "") for p in o.get("paras", []) for r in p["runs"]).strip()


def _label(o):
    """a label: a label or number slot, or a text that is only a label ("(i)", "A")"""
    return (o["t"] == "slot" and o["k"] in ("num", "label")) or (o["t"] == "text" and LABEL.match(_text(o)) is not None)


def _kind(objs):
    """what a column holds: "labels", "marks", "text" or "empty\""""
    if not objs:
        return "empty"
    if any(o["t"] == "slot" and o["k"] == "marks" for o in objs) and all(o["t"] == "slot" for o in objs):
        return "marks"
    if all(_label(o) for o in objs):
        return "labels"
    return "text"


def _roles(cols, contents):
    """column index -> role, from what each column holds (contents: [[object]])"""
    roles, text_seen, marks_seen = {}, 0, False
    for c, (w, objs) in enumerate(zip(cols, contents)):
        k = _kind(objs)
        if k == "labels" and w <= LABEL_COL and not text_seen:
            roles[c] = "labels"
        elif k == "marks":
            roles[c] = "drop" if marks_seen else "marks"
            marks_seen = True
        elif k == "text" or (k == "empty" and not marks_seen and text_seen == 0 and w > LABEL_COL):
            roles[c] = "response" if text_seen == 0 else "guidance"
            text_seen += 1
        elif k == "empty":
            roles[c] = "labels" if w <= LABEL_COL and not text_seen else ("drop" if marks_seen else "guidance")
    return roles


def _frame(objs, role):
    """a cell's objects moved so the leftmost starts at PAD and the topmost at 0"""
    objs = [o for o in objs if not (o["t"] == "slot" and o["k"] in ("num", "label"))]
    if objs:                                              # a label written at the cell's top left ("A" before the working)
        top, left = min(_box(o)[1] for o in objs), min(_box(o)[0] for o in objs)
        objs = [o for o in objs if not (_label(o) and _box(o)[1] <= top + 3.0 and _box(o)[0] <= left + 3.0
                                        and any(p is not o for p in objs))]
    if not objs:
        return {"w": WIDTHS[role], "h": 0.0, "objects": []}
    x0 = min(_box(o)[0] for o in objs)
    y0 = min(_box(o)[1] for o in objs)
    for o in objs:
        dx, dy = PAD - x0, -y0
        o["x"], o["y"] = round(o["x"] + dx, 2), round(o["y"] + dy, 2)
        if "from" in o:
            f = o["from"]
            o["from"] = [round(f[0] + dx, 2), round(f[1] + dy, 2), round(f[2] + dx, 2), round(f[3] + dy, 2)]
    h = max(_box(o)[3] for o in objs)
    return {"w": WIDTHS[role], "h": round(h, 2), "objects": objs}


def _box(o):
    return o.get("from") or [o["x"], o["y"], o["x"] + o.get("w", 0.0), o["y"] + o.get("h", 0.0)]


def _tiny(o):
    """a table's rules taken for a figure: a corner bit, or a drawing of straight rules only with no labels"""
    if o["t"] != "group":
        return False
    b = _box(o)
    if b[2] - b[0] < TINY and b[3] - b[1] < TINY:
        return True
    src = o.get("_src")
    if o.get("role") == "figure" and src and len(o.get("children", [])) == 1 and o.get("_draw"):
        ds = pages(src["doc"])[src["page"]]["drawings"]
        return all(ds[i]["k"] in ("h", "v") for i in o["_draw"])
    return False


def _at(o, ox, oy):
    """an object moved into another frame"""
    o = dict(o)
    o["x"], o["y"] = round(o["x"] + ox, 2), round(o["y"] + oy, 2)
    if "from" in o:
        f = o["from"]
        o["from"] = [round(f[0] + ox, 2), round(f[1] + oy, 2), round(f[2] + ox, 2), round(f[3] + oy, 2)]
    return o


def layout_of(pieces):
    """a question's marking table layout: its column widths, from its first table"""
    for p in pieces:
        for o in p["objects"]:
            if o["t"] == "table":
                return o["x"], o["cols"]
    return None


def row(piece, layout=None):
    objs = piece["objects"]
    table = next((o for o in objs if o["t"] == "table"), None)
    if table is not None:
        tx, cols = table["x"], table["cols"]
    elif layout is not None:
        tx, cols = layout
    else:
        return {"response": _frame([o for o in objs if not _tiny(o)], "response"), "marks": _marks(objs), "guidance":
                {"w": GUIDANCE, "h": 0.0, "objects": []}}
    edges = [tx]
    for w in cols:
        edges.append(edges[-1] + w)
    contents = [[] for _ in cols]
    if table is not None:                                 # each cell's children, in the piece's frame
        cy = [table["y"]]
        for h in table["rows"]:
            cy.append(cy[-1] + h)
        for cell in table["cells"]:
            ox, oy = edges[cell["c"]], cy[cell["r"]]
            contents[cell["c"]] += [_at(o, ox, oy) for o in cell["children"]]
    for o in objs:                                        # everything else: the column its centre is in
        if o is table or _tiny(o):
            continue
        cx, _ = _centre(o)
        c = next((k for k in range(len(cols)) if edges[k] - 1.0 <= cx < edges[k + 1] + 1.0), None)
        if c is not None:
            contents[c].append(o)
    roles = _roles(cols, contents)
    cells = {"response": [], "guidance": []}
    marks = None
    for c, objs_c in enumerate(contents):
        r = roles.get(c)
        if r in cells:
            cells[r] += objs_c
        elif r == "marks":
            marks = _marks(objs_c)
    return {"response": _frame(cells["response"], "response"), "marks": marks,
            "guidance": _frame(cells["guidance"], "guidance")}


def _marks(objs):
    """the max mark: the first marks slot's printed text ("2", an old scheme's "2•" as "2")"""
    s = next((o for o in objs if o["t"] == "slot" and o["k"] == "marks"), None)
    if s is None:
        return None
    t = s.get("_fill", {}).get("s", "").strip()
    return t.rstrip("•+").strip() or None


def rows(q):
    """every marking piece of the question made a row (the table's layout shared by pieces drawn without one)"""
    pieces = q.get("ms") or {}
    lay = layout_of(pieces.values())
    for key, piece in pieces.items():
        r = row(piece, lay)
        piece["row"] = r
        piece["_frame"] = {"w": piece["w"], "h": piece["h"]}      # the printed frame (the review's original crop)
        del piece["objects"]
