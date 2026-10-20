"""A question's marking scheme as printed (docs/schemes.md; docs/converter.md, "Marking schemes").

  schemes(q, head, units) -> the question's marking pieces made its scheme, in place. Each piece stays the frame
      assembly made of its part's regions: everything printed there at its printed place, the label columns included
      (the scheme's tables with their rules as drawn, texts, label and marks slots, figures, the rules no table holds
      as line shapes). It gains its max mark, `marks`: its marks slot's, or where the scheme prints none (old AH
      Mathematics marks its lines, not its parts) its part's, from the classification (units: label -> marks) or the
      paper. An old scheme's outer margin, the question's total, is left out with its column, from every piece and
      the header (the user, 2026-10-14: the modern schemes have none). head: the header row printed over the
      question's first piece, a frame of its own (assemble.head), kept as `ms_head`.
  plain(o) -> an object's text as plain characters
"""
import re
from vocabulary import LETTER, ROMAN, CAPITAL, SUBROMAN

LABEL = re.compile(rf"^(\d{{1,2}}\.?|\((?:{LETTER}|{ROMAN}|{CAPITAL}|{SUBROMAN})\)|{LETTER}|[A-D]|{ROMAN})$")   # a label printed as
                                          # text (the revised schemes print "a", "ii", "A" bare; a bare "E" or "F" is a field's, a force's)
NUMBER = re.compile(r"^\d{1,2}\s*[•●+]?$")            # a max mark as printed ("2", the old schemes' "2•", "2+")
MARK_NOTE = re.compile(r"^\(\d{1,2}\s*[A-Z]\)$")       # a note under a max mark ("(3A)": its marks of a kind)
LABEL_COL = 60.0       # pt: a label column is no wider
MARKS_COL = 80.0       # pt: nor a max mark's column after the text (the 2014 scheme's "Max Mark": 67.8; guidance 150+)


def plain(o):
    """an object's text as plain characters (formulas left out)"""
    return "".join(r.get("s", "") for p in o.get("paras", []) for r in p["runs"]).strip()


def _label(o):
    """a label: a label or number slot, or a text that is only a label ("(i)", "A", "ii")"""
    return (o["t"] == "slot" and o["k"] in ("num", "label")) or (o["t"] == "text" and LABEL.match(plain(o)) is not None)


def _kind(objs):
    """what a column holds: "labels", "marks", "text" or "empty\""""
    if not objs:
        return "empty"
    if any(o["t"] == "slot" and o["k"] == "marks" for o in objs) and \
            all(o["t"] == "slot" or (o["t"] == "text" and MARK_NOTE.match(plain(o))) for o in objs):
        return "marks"
    if all(_label(o) for o in objs):
        return "labels"
    return "text"


def _total(table):
    """the column of a table holding an old scheme's question total: its last, narrow, after a marks column (the
    inner margin holds the part's mark, the outer margin the question's), holding marks or nothing -> its index or
    None"""
    cols = table["cols"]
    contents = [[] for _ in cols]
    for cell in table["cells"]:
        if cell.get("cs", 1) == 1:
            contents[cell["c"]] += cell["children"]
    kinds = [_kind(objs) for objs in contents]
    last = len(cols) - 1
    if last < 2 or cols[last] > MARKS_COL or kinds[last] not in ("marks", "empty", "labels"):
        return None
    if kinds[last] == "labels" and not all(o["t"] == "text" and NUMBER.match(plain(o)) for o in contents[last]):
        return None                                       # (a lone number in it: the total printed as text)
    before = kinds[last - 1]
    return last if before == "marks" and cols[last - 1] <= MARKS_COL else None


def _drop_column(table, c):
    """a table without its column c (its last): cells in it gone, cells spanning into it narrowed, its rules cut"""
    table["cols"] = table["cols"][:c]
    table["cells"] = [{**cell, "cs": min(cell.get("cs", 1), c - cell["c"])} for cell in table["cells"] if cell["c"] < c]
    for cell in table["cells"]:
        if cell["cs"] == 1:
            cell.pop("cs")
    rules = table.get("rules")
    if rules:
        table["rules"] = {"h": [[e, c0, min(c1, c)] for e, c0, c1 in rules["h"] if c0 < c],
                          "v": [[e, r0, r1] for e, r0, r1 in rules["v"] if e <= c]}
    table["w"] = round(sum(table["cols"]), 2)


def _total_edge(piece):
    """where an old scheme's outer margin starts in a piece: its tables' total column's left rule, or None"""
    for o in piece["objects"]:
        if o["t"] == "table" and (c := _total(o)) is not None:
            return o["x"] + sum(o["cols"][:c])
    return None


def _cut(frame, edge):
    """a frame (a piece, the header) without what an old scheme prints in its outer margin, right of edge: its tables'
    columns past it, its lines clipped to it (the margin's left rule the frame's right border), anything else printed
    there (the margin's title, a total outside the grid) left out; the frame as wide as what is left"""
    from converter.geometry import object_box
    out = []
    for o in frame["objects"]:
        if o["t"] == "table":
            xs = [o["x"] + sum(o["cols"][:c]) for c in range(len(o["cols"]) + 1)]
            c = next((k for k, x in enumerate(xs) if abs(x - edge) <= 1.5), None)
            while c is not None and len(o["cols"]) > c > 0:
                _drop_column(o, len(o["cols"]) - 1)
        elif o["t"] == "shape":
            if o["x"] > edge + 0.5 or (o["w"] > 0 and o["x"] >= edge - 0.5):
                continue                                  # (past it, or a line across the margin starting at it)
            if o["x"] + o["w"] > edge:
                o["w"] = round(max(edge - o["x"], 0.0), 2)
        elif (object_box(o)[0] + object_box(o)[2]) / 2 > edge + 1.0:
            continue
        out.append(o)
    frame["objects"] = out
    frame["w"] = round(min(frame["w"], edge), 2)


def _marks(objs):
    """the max mark: the first marks slot's printed text ("2", an old scheme's "2•" as "2")"""
    s = next((o for o in objs if o["t"] == "slot" and o["k"] == "marks"), None)
    if s is None:
        return None
    t = s.get("_fill", {}).get("s", "").strip()
    return t.rstrip("•●+").strip() or None


def _printed(slots):
    """the mark the paper prints for a part: its marks slots' numbers summed (a question's total "(3)": 3; steps,
    "2,2": 4; its paragraphs' marks: theirs), or None"""
    total = 0
    for slot in slots:
        s = slot.get("_fill", {}).get("s", "").strip("()").rstrip("•●+").strip()
        if not re.fullmatch(r"\d{1,2}(?:,\d{1,2})*", s):
            return None
        total += sum(int(n) for n in s.split(","))
    return str(total) if slots else None


def _line_marks(objs, keep):
    """a piece's marks slots made texts but the one kept (its max mark, in a narrow column): a scheme marking its lines
    (old AH Mathematics, a "1" by each line of working; a "1" by a line of guidance) shows each mark as printed, bold,
    as wide as its characters"""
    for k, o in enumerate(objs):
        if o["t"] == "slot" and o["k"] == "marks" and o is not keep:
            fill = o.get("_fill", {})
            size = fill.get("size", 11.0)
            objs[k] = {"t": "text", **({"id": o["id"]} if "id" in o else {}), "x": o["x"], "y": o["y"],
                       "w": round(0.62 * size * max(1, len(fill.get("s", ""))) + 1.0, 2),
                       "paras": [{"runs": [{"s": fill.get("s", ""), "b": 1, **({"size": fill["size"]} if "size" in fill else {})}]}],
                       **({k: o[k] for k in ("from", "_words", "_at") if o.get(k)})}
        _line_marks(o.get("children", []), keep)
        for cell in o.get("cells", []):
            _line_marks(cell["children"], keep)


def _max_mark(piece):
    """the piece's max mark's slot: the first marks slot in a column no wider than a marks column (a table's cell)"""
    for o in piece["objects"]:
        if o["t"] != "table":
            continue
        for cell in sorted(o["cells"], key=lambda c: (c["r"], c["c"])):
            if sum(o["cols"][cell["c"]:cell["c"] + cell.get("cs", 1)]) <= MARKS_COL:
                found = next((ch for ch in cell["children"] if ch["t"] == "slot" and ch["k"] == "marks"), None)
                if found is not None:
                    return found
    return None


def _loose(piece):
    """what a table's cell holds but is printed outside it (a formula reaching over its row's top, a note starting
    left of its column) made the frame's, at the same place: drawn the same, and a cell holds only what is in it"""
    out = []
    for t in piece["objects"]:
        if t["t"] != "table":
            continue
        cx = [sum(t["cols"][:c]) for c in range(len(t["cols"]) + 1)]
        cy = [sum(t["rows"][:r]) for r in range(len(t["rows"]) + 1)]
        for cell in t["cells"]:
            w = cx[cell["c"] + cell.get("cs", 1)] - cx[cell["c"]]
            gone = [ch for ch in cell["children"] if ch["x"] < -2 or ch["y"] < -3 or ch["x"] + ch.get("w", 0) > w + 2]
            for ch in gone:
                ox, oy = t["x"] + cx[cell["c"]], t["y"] + cy[cell["r"]]
                moved = {**ch, "x": round(ch["x"] + ox, 2), "y": round(ch["y"] + oy, 2)}
                if "from" in ch:
                    f = ch["from"]
                    moved["from"] = [round(f[0] + ox, 2), round(f[1] + oy, 2), round(f[2] + ox, 2), round(f[3] + oy, 2)]
                out.append(moved)
            cell["children"] = [ch for ch in cell["children"] if not any(ch is g for g in gone)]
    piece["objects"] += out


def schemes(q, head=None, units=None):
    """the question's marking pieces made its scheme, in place (module docstring)"""
    from converter.assemble import walk
    pieces = q.get("ms") or {}
    printed = {}                                          # each part's marks slots on the paper (None: the question's
    for p in q.get("pieces", {}).values():                # own, printed without parts)
        for o, _, _ in walk(p["objects"]):
            if o["t"] == "slot" and o["k"] == "marks":
                printed.setdefault(o.get("part"), []).append(o)
    if None in printed and "q" in pieces:                 # (a question without parts: the paper prints its total,
        printed["q"] = printed[None]                      # "(3)", its mark: revised AH 2015 Q4's open question)
    edges = [e for piece in pieces.values() if (e := _total_edge(piece)) is not None]
    if edges:                                             # (every frame cut where one piece's margin starts: a row
        for frame in [*pieces.values(), *([head] if head else [])]:     # whose margin holds nothing, the header's
            _cut(frame, min(edges))                                     # "Outer Margin")
    for key, piece in pieces.items():
        slots = [o for o, _, _ in walk(piece["objects"]) if o["t"] == "slot" and o["k"] == "marks"]
        if len(slots) > 1:
            _line_marks(piece["objects"], _max_mark(piece))
        _loose(piece)
        own = _marks([o for o, _, _ in walk(piece["objects"])])
        given = str((units or {}).get(key) or "") or None   # (the classification's marks for the part)
        paper = _printed(printed.get(key, []))
        total = str(q["marks"]) if key == "q" and q.get("marks") else None     # (a question without parts: its total)
        piece["marks"] = own or given or ((total or paper) if len(slots) > 1 else (paper or total)) or None
    if head is not None:
        q["ms_head"] = head
