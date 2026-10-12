"""Multiple-choice options -> option groups or a table's row keys (docs/converter_plan.md, stage 6).

  options(objects, answer) -> (objects, report): a multiple-choice piece's objects with its options made groups
  (role "option", key A-E: a key slot where the letter was, and everything set after it up to the next option) or,
  when the letters label a table's rows ("which row is correct?", the letters beside the rows or in an open first
  column), the table's `rowkeys`. report: {"keys": letters found, "kind": "groups" | "rowkeys" | None}.

The letters are the text objects that are a single capital A-E, one of each, set in one column or two (a letter
elsewhere is a diagram's); an object belongs to the option whose
letter is above it and to its left, the nearest such (options set in a list, in a row, or in a grid of graphs).
"""
KEYS = "ABCDE"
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


def _choose(cands):
    """one letter of each key, set in line: all in one column (a list), else in two columns (a grid of options);
    a letter elsewhere (an ammeter's A in a diagram) is no option"""
    columns = []
    for o in sorted(cands, key=lambda o: o["x"]):
        col = next((c for c in columns if abs(c[0]["x"] - o["x"]) <= 2.0), None)
        (col.append(o) if col is not None else columns.append([o]))
    def one_each(objs):
        by = {}
        for o in sorted(objs, key=lambda o: (o["y"], o["x"])):
            by.setdefault(_letter(o), o)
        return by if sorted(by) == list(KEYS) and len(objs) == 5 else None
    for col in columns:
        got = one_each(col)
        if got:
            return got
    for a in range(len(columns)):
        for b in range(a + 1, len(columns)):
            got = one_each(columns[a] + columns[b])
            if got:
                return got
    return None


def options(objects, answer=None):
    cands = [o for o in objects if _letter(o)]
    letters = _choose(cands)
    if letters is None:
        return objects, {"keys": sorted({_letter(o) for o in cands}), "kind": None}
    for t in (o for o in objects if o["t"] == "table"):
        keys = _rowkeys(t, letters)
        if keys:
            t["rowkeys"] = keys
            return [o for o in objects if o not in letters.values()], {"keys": list(KEYS), "kind": "rowkeys"}
    groups = {k: [] for k in KEYS}
    rest = []
    for o in objects:
        if o in letters.values():
            continue
        cy = o["y"] + _height(o) / 2
        owners = [(k, l) for k, l in letters.items() if l["y"] - TOL <= cy and l["x"] - TOL <= o["x"]]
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
