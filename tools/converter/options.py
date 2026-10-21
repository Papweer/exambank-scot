"""Multiple-choice options -> option groups or a table's row keys (docs/converter.md, "Options").

  options(objects) -> (objects, report): a multiple-choice piece's objects with its options made groups
  (role "option", its key: a key slot where the letter was, and everything set after it up to the next option) or,
  when the letters label a table's rows ("which row is correct?", the letters beside the rows, in an open first
  column or in the table's first column), the table's `rowkeys`, each letter a key slot where it was printed.
  report: {"keys": letters found, "kind": "groups" | "rowkeys" | None}.
  split_letters(objs, style) -> objs with a text of option letters alone on their lines (printed one under another,
      read as one paragraph) split into one text per letter, each where it was printed
  letter_ids(objs) -> the ids of the objects that are option letters (no figure label takes them)

The letters (KEYS: the course's, course.json "options"; A-E in Higher Physics) are the text objects that are a single
one of them, one of each, set in one column or two (a letter elsewhere is a diagram's); an object belongs to the
option whose letter is above it and to its left, the nearest such (options set in a list, in a row, or in a grid of
graphs), by its middle; one set on a row of letters' line (covering most of a letter's height) and on no other goes
with that row (a structural formula reaching up beside the option before).
"""
from common import CONFIG

KEYS = CONFIG.get("options", "ABCDE")
TOL = 3.0
ROW = 5.0          # pt: letters this close in height are one row of options


def _letter(o):
    if o["t"] != "text" or len(o["paras"]) != 1:
        return None
    s = "".join(r.get("s", "") for r in o["paras"][0]["runs"]).strip()
    return s if len(s) == 1 and s in KEYS else None


def _height(o):
    if o["t"] == "table":
        return sum(o["rows"])
    return o.get("_h", o.get("h", 12.0))


def _reaches(o, l):
    """o's box covers most of letter l's height: it is set on l's line (a structural formula's "C" on option B's
    line, its "O" over the "=" up beside option A: old Higher Chemistry 2009 Q22, whose centre is A's)"""
    top, bottom = l["y"], l["y"] + _height(l)
    return o["y"] <= top + REACH * (bottom - top) and min(bottom, o["y"] + _height(o)) - max(top, o["y"]) >= REACH * (bottom - top)


REACH = 0.6        # of a letter's height


def _rowkeys(table, letters):
    """the letters beside a table's rows (or in its first column) -> rowkeys, or None"""
    ys = [table["y"]]
    for h in table["rows"]:
        ys.append(ys[-1] + h)
    keys = [""] * len(table["rows"])
    for k, o in letters.items():
        cy = o["y"] + _height(o) / 2
        row = next((r for r in range(len(keys)) if ys[r] - TOL <= cy <= ys[r + 1] + TOL), None)
        if row is None or keys[row] or o["x"] > table["x"] + (table["cols"][0] if table["cols"] else 0) + TOL:
            return None
        keys[row] = k
    return keys if sorted(k for k in keys if k) == sorted(letters) else None


def split_letters(objs, style):
    """a text whose lines are each just an option letter (A-E printed one under another and read as one paragraph)
    split into one text per letter, each where its line was printed"""
    from converter import layout
    out = []
    for o in objs:
        if o["t"] == "text" and len(o.get("paras", [])) >= 1:
            placed = layout.place_runs(o, style)
            texts = ["".join(r["run"].get("s", "") for r in p["runs"]).strip() for p in placed]
            if len(placed) >= 2 and all(t in KEYS and len(t) == 1 for t in texts):
                for p in placed:
                    runs = [r["run"] for r in p["runs"]]
                    top = p["baseline"] - layout.first(runs, style)
                    out.append({"t": "text", "x": round(o["x"] + p["x"], 2), "y": round(o["y"] + top, 2),
                                "w": round(p["width"], 2), "_x1": o["x"] + p["x"] + p["width"],
                                "_h": layout.step(runs, style), "_lines": 1, "paras": [{"runs": runs}]})
                continue
        out.append(o)
    return out


def _choose(cands):
    """one letter of each key, set in line: all in one column (a list), else in two columns (a grid of options);
    a letter elsewhere (an ammeter's A in a diagram) is no option"""
    columns = []
    for o in sorted(cands, key=lambda o: o["x"]):
        col = next((c for c in columns if abs(c[0]["x"] - o["x"]) <= 2.0), None)   # (one column: 2 pt apart at most)
        (col.append(o) if col is not None else columns.append([o]))
    def one_each(objs):
        """one of each letter, in reading order A-E; where a letter is printed twice ("A car accelerates…"), the
        choice spanning the least height"""
        import itertools
        per = {k: [o for o in objs if _letter(o) == k] for k in KEYS}
        if any(not v for v in per.values()) or len(objs) > 8:
            return None
        best = None
        for combo in itertools.product(*(per[k] for k in KEYS)):
            rows = sorted(combo, key=lambda o: (round(o["y"] / ROW), o["x"]))      # read along the rows, or down
            cols = sorted(combo, key=lambda o: (round(o["x"] / ROW), o["y"]))      # the columns (A B C | D E)
            if [_letter(o) for o in rows] != list(KEYS) and [_letter(o) for o in cols] != list(KEYS):
                continue
            span = max(o["y"] for o in combo) - min(o["y"] for o in combo)
            if best is None or span < best[0]:
                best = (span, dict(zip(KEYS, combo)))
        return best[1] if best else None
    for col in columns:
        got = one_each(col)
        if got:
            return got
    for a in range(len(columns)):
        for b in range(a + 1, len(columns)):
            got = one_each(columns[a] + columns[b])
            if got:
                return got
    return one_each(cands)                                # (a grid with E centred under it: three columns)


def _key_slot(o):
    """an option's printed letter as its key slot (the builder fills in the letter the option gets)"""
    return {"t": "slot", "k": "key", "key": _letter(o), "x": o["x"], "y": o["y"], "_h": _height(o),
            "_fill": o["paras"][0]["runs"][0], **({"from": o["from"]} if "from" in o else {}),
            **({"id": o["id"]} if "id" in o else {})}


def _cell_keys(table):
    """letters A-E printed in a table's first column, one per row (a "which row is correct?" table) -> rowkeys, the
    letter objects taken out of their cells; or None"""
    keys = [""] * len(table["rows"])
    found = []
    for cell in table["cells"]:
        if cell["c"] != 0:
            continue
        ls = [o for o in cell["children"] if _letter(o)]
        if len(ls) == 1 and not keys[cell["r"]]:
            keys[cell["r"]] = _letter(ls[0])
            found.append((cell, ls[0]))
    if sorted(k for k in keys if k) != list(KEYS):
        return None
    for cell, o in found:                                 # each letter a key slot where it was printed
        k = cell["children"].index(o)
        cell["children"][k] = _key_slot(o)
    return keys


def letter_ids(objs):
    """the ids of the objects that are the option letters A-E, when they can be told (they are no figure labels)"""
    letters = _choose([o for o in objs if _letter(o)])
    return {id(o) for o in (letters or {}).values()}


def options(objects):
    cands = [o for o in objects if _letter(o)]
    if not cands:                                         # the letters inside a table: its rows are the options
        for t in (o for o in objects if o["t"] == "table"):
            keys = _cell_keys(t)
            if keys:
                t["rowkeys"] = keys
                return objects, {"keys": list(KEYS), "kind": "rowkeys"}
    letters = _choose(cands)
    if letters is None:
        return objects, {"keys": sorted({_letter(o) for o in cands}), "kind": None}
    for t in (o for o in objects if o["t"] == "table"):
        keys = _rowkeys(t, letters)
        if keys:
            t["rowkeys"] = keys
            keyed = {id(o) for o in letters.values()}
            return [_key_slot(o) if id(o) in keyed else o for o in objects], {"keys": list(KEYS), "kind": "rowkeys"}
    groups = {k: [] for k in KEYS}
    rest = []
    for o in objects:
        if o in letters.values():
            continue
        cy = o["y"] + _height(o) / 2
        onto = [l["y"] for l in letters.values() if _reaches(o, l)]   # (set on one row of letters' line: that
        one = bool(onto) and max(onto) - min(onto) <= ROW               #  row's; on more, a figure the options
        owners = [(k, l) for k, l in letters.items() if l["x"] - TOL <= o["x"] and   #  share: by its middle)
                  (abs(l["y"] - max(onto)) <= ROW if one else l["y"] - TOL <= cy)]
        if not owners:
            rest.append(o)
            continue
        top = max(l["y"] for _, l in owners)                  # the nearest row of letters above, then the nearest
        k, _ = max((kl for kl in owners if kl[1]["y"] >= top - ROW), key=lambda kl: kl[1]["x"])   # letter on the left
        groups[k].append(o)
    out = list(rest)
    for k in KEYS:
        l = letters[k]
        members = groups[k]
        x0 = min([l["x"]] + [o["x"] for o in members])
        y0 = min([l["y"]] + [o["y"] for o in members])
        x1 = max([l["x"] + l.get("w", 0.0)] + [o["x"] + o.get("w", 0.0) for o in members])
        y1 = max([l["y"] + _height(l)] + [o["y"] + _height(o) for o in members])
        key = {"t": "slot", "k": "key", "x": l["x"] - x0, "y": l["y"] - y0, "_h": _height(l),
               "_fill": l["paras"][0]["runs"][0]}
        children = [key]
        for o in members:
            children.append({**o, "x": round(o["x"] - x0, 2), "y": round(o["y"] - y0, 2)})
        out.append({"t": "group", "role": "option", "key": k, "x": round(x0, 2), "y": round(y0, 2),
                    "w": round(x1 - x0, 2), "h": round(y1 - y0, 2), "_h": y1 - y0, "children": children})
    return out, {"keys": list(KEYS), "kind": "groups"}
