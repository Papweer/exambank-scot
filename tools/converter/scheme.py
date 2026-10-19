"""Marking pieces -> scheme rows (docs/converter.md, "Marking rows").

  row(piece, layout, key) -> {"body": Frame, "cols": [{"role", "w"}], "marks": "2" | None}: a marking piece as
      printed (key: its part, whose own label it may print in its response column).
      The body (a Frame: {"w", "h", "objects", "rules"}) is everything right of the table's label columns, at its
      printed place (x from the first content column's left rule, y from the row's top), crossing columns where the
      paper does (a graph drawn across Expected response, Max mark and Additional guidance); `rules` are the inner
      column rules as printed, [x, y0, y1] for each stretch (a table leaves a column's rule out beside a figure
      drawn across it), which a line of text beside one keeps to when re-set. `cols` are the content columns'
      printed widths and roles, for the header and the rules:
        labels     leading columns of labels and numbers only (not in the body: the renderer draws the question
                   column from the part keys)
        marks      the first column holding a marks slot ("Max mark"); a marks column right of it (the old schemes'
                   outer margin: the question's total) is "total", left out with what it holds (the modern
                   schemes have none: the user, 2026-10-14)
        response   the first column of text ("Expected response"; an old scheme's answer column, labels and all)
        guidance   the next column of text ("Additional guidance"; an old scheme's notes)
      Label slots are taken out wherever they were printed (an old scheme's answer column holds them), label texts
      in the label columns ("a", "ii" printed bare), and the row's own label printed first at the response column's
      left (the 2015 scheme's "A" before its working); nothing else moves (a "1" in the working is a mark). Objects
      outside the table (a brace beside the working, the rest of a row continued on the next page) keep their places;
      a figure drawn only from straight rules is the table's own rules, dropped. A piece without a table takes its
      columns from the question's other marking pieces (the same document's layout: layout_of).
  rows(q) -> every marking piece of the question made a row, the response column's empty left margin trimmed alike,
      a row printing no max mark given its part's from the paper
  plain(o) -> an object's text as plain characters
"""
import re
from converter.page import pages
from converter.geometry import object_box
from converter.drawings import PAD          # (a figure's drawing file's margin round its drawings)
from vocabulary import LETTER, ROMAN, CAPITAL

LABEL = re.compile(rf"^(\d{{1,2}}\.?|\((?:{LETTER}|{ROMAN}|{CAPITAL})\)|{LETTER}|{CAPITAL}|{ROMAN})$")   # a label printed as text
                                                                          # (the revised schemes print "a", "ii" bare)
NUMBER = re.compile(r"^\d{1,2}\s*[•●+]?$")            # a max mark as printed ("2", the old schemes' "2•", "2+")
MARK_NOTE = re.compile(r"^\(\d{1,2}\s*[A-Z]\)$")       # a note under a max mark ("(3A)": its marks of a kind)
TINY = 4.0             # pt: a shape smaller than this both ways is a rule's corner, not content
EDGE = 2.0             # pt: a straight line this close to a column's edge or a row's border is the table's rule
LABEL_COL = 60.0       # pt: a label column is no wider
MARKS_COL = 80.0       # pt: nor a max mark's column after the text (the 2014 scheme's "Max Mark": 67.8; guidance 150+)
RUN_IN = 12.0          # pt: a row's own label printed at its response column's left starts within this of the rule
RULE_X = 1.5           # pt: a printed vertical rule this close to a column's edge is that column's rule
RULE_GAP = 1.5         # pt: stretches of a column's rule this close are one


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


def _roles(cols, contents, label_w=LABEL_COL):
    """column index -> role, from what each of the table's columns holds (contents: [[object]]; label_w, a label
    column's widest: a header's Question cell spans the three)"""
    roles, text_seen, marks_seen = {}, 0, False
    for c, (w, objs) in enumerate(zip(cols, contents)):
        kind = _kind(objs)
        if kind in ("labels", "empty") and w <= label_w and not text_seen and not marks_seen:
            roles[c] = "labels"
        elif kind == "marks" or (kind == "labels" and text_seen >= 1 and not marks_seen and w <= MARKS_COL
                                 and all(o["t"] == "text" and NUMBER.match(plain(o)) for o in objs)):
            roles[c] = "total" if marks_seen else "marks"     # (or a narrow column after the text holding only a
            marks_seen = True                                  # lone number: its row's mark inside the table's cell)
        elif text_seen == 0 and not marks_seen:
            roles[c] = "response"
            text_seen += 1
        elif kind == "empty" and w <= MARKS_COL and text_seen >= 1:   # a narrow empty column after the text: the
            roles[c] = "total" if marks_seen else "marks"          # marks (its mark printed just outside the
            marks_seen = True                                      # table's row, or in a figure across it)
        elif kind == "empty" and marks_seen and c == len(cols) - 1 and w <= LABEL_COL:
            roles[c] = "total"
        else:
            roles[c] = "guidance"
            text_seen += 1
    return roles


def _tiny(o, xs, ys):
    """a table's rules taken for a figure: a corner bit, or a drawing of straight rules only with no labels, each a
    piece of the grid: a vertical one on a column edge (xs, in the row's frame), a horizontal one on a row border (ys)
    or running from a column edge to a column edge; a line ending inside a cell (a leader line from a mark to its
    note: old 2008 Q25 (b)(iii)) is content"""
    if o["t"] != "group":
        return False
    b = object_box(o)
    if b[2] - b[0] < TINY and b[3] - b[1] < TINY:
        return True
    src = o.get("_src")
    if o.get("role") == "figure" and src and len(o.get("children", [])) == 1 and o.get("_draw"):
        ds = pages(src["doc"])[src["page"]]["drawings"]
        img = o["children"][0]                            # (a page point in the row's frame: from the image's corner)
        dx, dy = o["x"] + img["x"] - (o["_box"][0] - PAD), o["y"] + img["y"] - (o["_box"][1] - PAD)
        def along(d):
            r = d["r"]
            if d["k"] == "v":
                return any(abs((r[0] + r[2]) / 2 + dx - x) <= EDGE for x in xs)
            on = lambda x: any(abs(x + dx - e) <= EDGE for e in xs)
            return d["k"] == "h" and (any(abs((r[1] + r[3]) / 2 + dy - y) <= EDGE for y in ys) or on(r[0]) and on(r[2]))
        return all(along(ds[i]) for i in o["_draw"])
    return False


def _at(o, ox, oy):
    """an object moved into another frame"""
    o = dict(o)
    o["x"], o["y"] = round(o["x"] + ox, 2), round(o["y"] + oy, 2)
    if "from" in o:
        f = o["from"]
        o["from"] = [round(f[0] + ox, 2), round(f[1] + oy, 2), round(f[2] + ox, 2), round(f[3] + oy, 2)]
    return o


def _edges(x, cols):
    out = [x]
    for w in cols:
        out.append(out[-1] + w)
    return out


def _cells(table, edges):
    """each column's cell children, in the piece's frame"""
    contents = [[] for _ in table["cols"]]
    cy = [table["y"]]
    for h in table["rows"]:
        cy.append(cy[-1] + h)
    for cell in table["cells"]:
        contents[cell["c"]] += [_at(o, edges[cell["c"]], cy[cell["r"]]) for o in cell["children"]]
    return contents


def _split(t):
    """a marking row's grid -> (the row's table, a table printed in one of its cells or None): the row's columns are
    cut by rules running most of its height; a block of rules running only part of it inside one column is a table of
    data whose rules joined the row's (old 2012 P1 Q24 (a): P/T and five readings), taken out as a table of its own"""
    cols, rows, v = t["cols"], t["rows"], t["rules"]["v"]
    height = sum(rows) or 1.0
    cover = {e: sum(rows[r] for e2, r0, r1 in v if e2 == e for r in range(r0, r1)) / height for e in range(len(cols) + 1)}
    main = [e for e in range(len(cols) + 1) if e in (0, len(cols)) or cover[e] >= 0.5]
    inner = [e for e in range(len(cols) + 1) if e not in main and cover[e] > 0]
    if not inner:
        return t, None
    lo, hi = min(inner), max(inner)
    r_lo = min(r0 for e, r0, r1 in v if e in inner)
    r_hi = max(r1 for e, r0, r1 in v if e in inner)
    if any(lo < e < hi for e in main) or hi - lo < 2:
        return t, None                                    # (not one block inside one column)
    within = lambda c: (c["r"] >= r_lo and c["r"] + c.get("rs", 1) <= r_hi and c["c"] >= lo
                        and c["c"] + c.get("cs", 1) <= hi)
    x, y = round(t["x"] + sum(cols[:lo]), 2), round(t["y"] + sum(rows[:r_lo]), 2)
    w, h = round(sum(cols[lo:hi]), 2), round(sum(rows[r_lo:r_hi]), 2)
    data = {"t": "table", "id": t["id"], "x": x, "y": y, "w": w, "from": [x, y, round(x + w, 2), round(y + h, 2)],
            "cols": cols[lo:hi], "rows": rows[r_lo:r_hi], "stroke": t["stroke"],   # (its box: what is under it keeps its gap)
            "cells": [{**c, "r": c["r"] - r_lo, "c": c["c"] - lo} for c in t["cells"] if within(c)],
            "rules": {"h": [[e - r_lo, max(c0, lo) - lo, min(c1, hi) - lo] for e, c0, c1 in t["rules"]["h"]
                            if r_lo <= e <= r_hi and c0 < hi and c1 > lo],
                      "v": [[e - lo, max(r0, r_lo) - r_lo, min(r1, r_hi) - r_lo] for e, r0, r1 in v
                            if lo <= e <= hi and r0 < r_hi and r1 > r_lo]}}
    col_of = lambda c: max(k for k, e in enumerate(main) if e <= c)
    def moved(c):                                         # (a cell's children placed from its own left edge)
        k, dx = col_of(c["c"]), sum(cols[main[col_of(c["c"])]:c["c"]])
        return {**c, "c": k, "cs": col_of(c["c"] + c.get("cs", 1) - 1) - k + 1,
                "children": [{**ch, "x": round(ch["x"] + dx, 2)} for ch in c["children"]]}
    row_table = {**t, "cols": [sum(cols[a:b]) for a, b in zip(main, main[1:])],
                 "cells": [moved(c) for c in t["cells"] if not within(c)]}
    return row_table, data


def layout_of(pieces):
    """a question's marking table layout: its first table's x, column widths and the roles its cells give them"""
    for p in pieces:
        for o in p.get("objects", []):
            if o["t"] == "table":
                o = _split(o)[0]
                return o["x"], o["cols"], _roles(o["cols"], _cells(o, _edges(o["x"], o["cols"])))
    return None


def _header(piece):
    """the column edges of the header printed over the table on the page of the piece's first region (its ruled
    title row, furniture's), in the piece's frame, or None (no header ruled into three columns or more)"""
    from converter.furniture import furniture
    src = (piece.get("source") or [None])[0]
    if src is None:
        return None
    pg, furn = pages(src["doc"])[src["page"]], furniture(src["doc"])[src["page"]]["drawings"]
    xs = []
    for x in sorted((d["r"][0] + d["r"][2]) / 2 for i, d in enumerate(pg["drawings"]) if d["k"] == "v" and furn.get(i) == "header"):
        if not xs or x - xs[-1] > RULE_X:
            xs.append(x)
    return [round(x - src["at"][0], 2) for x in xs] if len(xs) >= 4 else None


def _by_column(objs, edges):
    """objects by the column they start in (a text laid out to a frame's width starts where printed; one outside the
    table: the nearest)"""
    out = [[] for _ in edges[1:]]
    for o in objs:
        out[max(0, min(len(edges) - 2, sum(o["x"] + 0.5 >= e for e in edges[1:-1])))].append(o)
    return out


HEAD_ROLES = [("labels", r"^question"), ("marks", r"^(max\b|marks?$)"),
              ("response", r"generic|expected|answer|response|sample"), ("guidance", r"illustrative|additional|guidance|notes|commentary")]


def _head_roles(piece, head, contents):
    """the header's columns' roles, by their printed titles ("Generic scheme": response, "Illustrative scheme":
    guidance, "Max mark": marks), a column with none by what it holds; the narrow columns before the answer's are the
    Question cell's, however its title is cut by its rules ("Q", "uesti", "on") or a row's notes start in it, printed
    across the table -> roles, or None (a header read otherwise than as its scheme's columns)"""
    cols = [b - a for a, b in zip(head, head[1:])]
    titles = _titles(piece, head)
    first = next((c for c in sorted(titles) if re.search(dict(HEAD_ROLES)["response"], titles[c], re.I)), 1)
    labels = [c for c in range(first) if cols[c] <= 3 * LABEL_COL / 2]
    roles = _roles(cols, [[] if c in labels else objs for c, objs in enumerate(contents)], 3 * LABEL_COL / 2)
    for c, t in titles.items():
        roles[c] = next((r for r, rx in HEAD_ROLES if re.search(rx, t, re.I)), roles[c])
    roles.update({c: "labels" for c in labels})
    content = [roles[c] for c in sorted(roles) if roles[c] != "labels"]
    return roles if content[:1] == ["response"] and "marks" in content else None


def row(piece, layout=None, key=None):
    objs = piece["objects"]
    table = next((o for o in objs if o["t"] == "table"), None)
    data = None
    head = _header(piece)                                 # (a row's columns are the header's where its own grid is
    if table is not None:                                 # missing or plainly broken: AH Mathematics' rows, whose
        table, data = _split(table)                       # notes cross the table under them, break its rules)
        objs = [table if o["t"] == "table" and o["id"] == table["id"] else o for o in objs]
        cols = table["cols"]
        edges = _edges(table["x"], cols)
        contents = _cells(table, edges)
        roles, top = _roles(cols, contents), table["y"]
        content = [roles.get(c) for c in range(len(cols)) if roles.get(c) != "labels"]
        lost = len(content) <= 1 or content.count("guidance") >= 2      # (a frame with its inner rules lost, or a
        by_head = _by_column([o for c in contents for o in c], head) if head and lost and any(contents) else None   # table in the notes
        head_roles = _head_roles(piece, head, by_head) if by_head is not None else None            # adding its columns)
        if head_roles:
            contents, edges, cols, roles = by_head, head, [round(b - a, 2) for a, b in zip(head, head[1:])], head_roles
    elif head is not None and objs and (roles := _head_roles(piece, head, by := _by_column(objs, head))):
        edges, cols, top = head, [round(b - a, 2) for a, b in zip(head, head[1:])], 0.0
        contents, objs = by, []                           # (its objects in their columns, as a grid's cells')
    elif layout is not None:
        tx, cols, roles = layout
        edges, contents, top = _edges(tx, cols), [[] for _ in cols], 0.0
    else:                                                 # no layout at all: one response column, as printed
        cols, roles, edges, contents, top = [piece["w"]], {0: "response"}, [0.0, piece["w"]], [[]], 0.0
    ys = [y for s in piece.get("source", ()) for y in (s["rect"][1] - s["at"][1] + s["dy"], s["rect"][3] - s["at"][1] + s["dy"])]
    if table is not None:
        ys += [table["y"] + sum(table["rows"][:k]) for k in range(len(table["rows"]) + 1)]
    grid = edges + (head or []) + (_edges(layout[0], layout[1]) if layout else [])   # (the header's rules and the
    tiny = lambda o: _tiny(o, grid, ys)                                                # question's table's are the table's too)
    everything = [o for c in contents for o in c if not tiny(o)] + [o for o in objs if o is not table and not tiny(o)] \
        + ([data] if data else [])
    first = next((c for c in range(len(cols)) if roles.get(c) != "labels"), 0)
    x0 = edges[first]
    for c, r in roles.items():                            # a lone number outside the table in the marks column: the
        if r == "marks" and not any(o["t"] == "slot" and o["k"] == "marks" for o in contents[c]):   # row's mark
            found = None
            for o in everything:                          # (or taken as a label of a figure drawn across the column)
                for t, ox, oy, holder in [(o, 0.0, 0.0, None)] + [(ch, o["x"], o["y"], o) for ch in o.get("children", [])]:
                    if t["t"] == "text" and NUMBER.match(plain(t)) and edges[c] - 1 <= (t["x"] + ox + t.get("w", 0) / 2) <= edges[c + 1] + 1:
                        found = (t, ox, oy, holder)
                        break
                if found:
                    break
            if found:
                t, ox, oy, holder = found
                slot = {"t": "slot", "k": "marks", "x": round(t["x"] + ox, 2), "y": round(t["y"] + oy, 2),
                        "_fill": {"s": plain(t)}, **({"id": t["id"]} if "id" in t else {})}
                if holder is None:
                    slot["from"] = t.get("from")
                    everything[everything.index(t)] = slot
                else:
                    holder["children"] = [ch for ch in holder["children"] if ch is not t]
                    everything.append(slot)
                contents[c].append(slot)
    marks = next((_marks(contents[c]) for c, r in sorted(roles.items()) if r == "marks"), None)
    label_x = [(edges[c], edges[c + 1]) for c, r in roles.items() if r == "labels"]
    if data:                                              # (a grid split out of the row, AH Mathematics' row over its
        dx = [data["x"] + sum(data["cols"][:k]) for k in range(len(data["cols"]) + 1)]   # notes: the labels in its
        for cell in data["cells"]:                                                         # question column go too)
            mid = (dx[cell["c"]] + dx[cell["c"] + cell.get("cs", 1)]) / 2
            if any(a - 1 <= mid <= b + 1 for a, b in label_x):
                cell["children"] = [o for o in cell["children"] if not ((o["t"] == "slot" and o["k"] in ("num", "label")) or _label(o))]
    in_labels = {id(o) for c, r in roles.items() if r == "labels" for o in contents[c]} | \
        {id(o) for o in everything if any(a - 1 <= (object_box(o)[0] + object_box(o)[2]) / 2 <= b + 1 for a, b in label_x)}
    own = key.split(".")[-1] if key else None
    def run_in(o):                                        # the row's own label first at the response column's left
        b = object_box(o)
        return own is not None and o["t"] == "text" and plain(o) in (own, f"({own})") and b[0] - x0 <= RUN_IN and \
            b[1] - top <= RUN_IN
    body = [_at(o, -x0, -top) for o in everything        # (a label slot anywhere; a label text only in a label
            if not ((o["t"] == "slot" and o["k"] in ("num", "label")) or (id(o) in in_labels and _label(o))
                    or run_in(o))]
    end = len(cols)                                       # the question's total (an old scheme's outer margin)
    while end - 1 > first and roles.get(end - 1) == "total":   # goes, with what it holds: the modern schemes have no
        end -= 1                                                # total column (the user, 2026-10-14)
    body = [o for o in body if (object_box(o)[0] + object_box(o)[2]) / 2 <= edges[end] - x0]
    reach = lambda o: o.get("_reach", (0.0, 0.0))        # (a text's formulas printed above or below its lines)
    over = max([0.0] + [reach(o)[0] - o["y"] for o in body])   # content printed on the row's top rule: the row's
    body = [_at(o, 0.0, over) for o in body] if over else body   # content moved down into it together (a box round
                                                                  # a number stays round it; content left of the
                                                                  # first column stays where printed)
    h = max([sum(table["rows"]) if table is not None else 0.0] + [object_box(o)[3] + reach(o)[1] for o in body])
    printed = _printed(piece, [edges[c] for c in range(first, end)], x0, top - over, h,   # (the left one with the rest:
                       [object_box(o) for o in body])
    rules = [r for r in printed if r[0] != 0.0]                                       # where the table's rules stop,
    lrules = [[y0, y1] for x, y0, y1 in printed if x == 0.0]                           # a note crossing it)
    titles = _titles(piece, edges)
    return {"body": {"w": round(edges[end] - x0, 2), "h": round(h, 2), "objects": body, "rules": rules,
                     **({"lrules": lrules} if lrules and lrules != [[0.0, round(h, 2)]] else {})},
            "cols": [{"role": roles.get(c, "guidance"), "w": round(cols[c], 2),
                      **({"title": titles[c]} if titles.get(c) else {})} for c in range(first, end)],
            "marks": marks}


def _titles(piece, edges):
    """each column's title as the scheme prints it in the header over its table ("Generic scheme", "Illustrative
    Scheme", "Max mark"): the header words (furniture's) on the page of the piece's first region, by column, top down
    -> {column index: title}; the site shows them where the course asks (course.json "scheme_titles")"""
    from converter.furniture import furniture
    from converter import lines
    src = (piece.get("source") or [None])[0]
    if src is None:
        return {}
    pg, furn = pages(src["doc"])[src["page"]], furniture(src["doc"])[src["page"]]["glyphs"]
    ax = src["at"][0]
    head = [g for g in pg["glyphs"] if furn.get(g["n"]) == "header" and not g["c"].isspace()]
    out = {}
    for c in range(len(edges) - 1):
        a, b = ax + edges[c], ax + edges[c + 1]
        mine = [g for g in head if a <= (g["bb"][0] + g["bb"][2]) / 2 <= b]
        words = " ".join(lines.text(w).strip() for r in lines.rows(mine) for w in lines.words(r))
        if words:
            out[c] = re.sub(r"\s+", " ", words)
    return out


def _printed(piece, xs, x0, top, h, boxes=()):
    """the column rules at xs (the piece's frame) as the page draws them in the piece's regions: [x, y0, y1] for each
    stretch, in the body's frame (x from x0, y from top), within the row's height h (boxes: the body's objects', in
    its frame)"""
    found = {x: [] for x in xs}
    for s in piece.get("source", []):
        (ax, ay), y_lo, y_hi = s["at"], s["rect"][1], s["rect"][3]
        for d in pages(s["doc"])[s["page"]]["drawings"]:
            r = d["r"]
            if d["k"] != "v" or r[3] <= y_lo or r[1] >= y_hi or min(r[3], y_hi) - max(r[1], y_lo) < RULE_GAP:
                continue                                  # (the next row's rule just showing at the region's foot)
            for x in xs:
                if abs((r[0] + r[2]) / 2 - ax - x) <= RULE_X:
                    found[x].append((max(r[1], y_lo) - ay + s["dy"] - top, min(r[3], y_hi) - ay + s["dy"] - top))
    runs = {}
    for x in xs:
        runs[x] = []
        for y0, y1 in sorted(found[x]):
            y0, y1 = max(y0, 0.0), min(y1, h)
            if y1 <= y0:
                continue
            if runs[x] and y0 <= runs[x][-1][1] + RULE_GAP:
                runs[x][-1][1] = max(runs[x][-1][1], y1)
            else:
                runs[x].append([y0, y1])
    every = [r for rs in runs.values() for r in rs]
    if every:                                             # the table's top and bottom: a rule reaching them reaches
        top, bottom = min(r[0] for r in every), max(r[1] for r in every)   # the row's borders (its box may run a
        for x, rs in runs.items():                                          # little past the printed table; never
            if rs and rs[0][0] <= top + RULE_GAP:                           # through a note printed across the
                rs[0][0] = 0.0                                              # table under it: AH Mathematics' rows)
            if rs and rs[-1][1] >= bottom - RULE_GAP and not any(b[1] >= bottom - RULE_GAP and b[0] < x - x0 < b[2] for b in boxes):
                rs[-1][1] = h
    return [[round(x - x0, 2), round(y0, 2), round(y1, 2)] for x in xs for y0, y1 in runs[x]]


def _marks(objs):
    """the max mark: the first marks slot's printed text ("2", an old scheme's "2•" as "2")"""
    s = next((o for o in objs if o["t"] == "slot" and o["k"] == "marks"), None)
    if s is None:
        return None
    t = s.get("_fill", {}).get("s", "").strip()
    return t.rstrip("•●+").strip() or None


def rows(q):
    """every marking piece of the question made a row (the table's layout shared by pieces drawn without one)"""
    pieces = q.get("ms") or {}
    lay = layout_of(pieces.values())
    for key, piece in pieces.items():
        piece["row"] = row(piece, lay, key)
        del piece["objects"]
    _trim([p["row"] for p in pieces.values()])
    _part_marks(q, pieces)


def _part_marks(q, pieces):
    """a row the scheme prints no max mark for (an old scheme printing only the question's total, which goes) takes
    its part's mark from the paper, in its Max mark column on its first line where the question's other rows have
    theirs: the modern schemes give every row its mark"""
    from converter.assemble import walk
    printed = {o.get("part"): o for p in q.get("pieces", {}).values() for o, _, _ in walk(p["objects"])
               if o["t"] == "slot" and o["k"] == "marks"}       # (None: the question's own, printed without parts)
    def marks_x(r):
        x = 0.0
        for c in r["cols"]:
            if c["role"] == "marks":
                return x
            x += c["w"]
        return None
    ids = [int(o["id"][1:]) for side in ("pieces", "ms") for p in q.get(side, {}).values()
           for o, _, _ in walk(p["row"]["body"]["objects"] if "row" in p else p["objects"]) if o.get("id", "")[1:].isdigit()]
    n = max(ids, default=0)
    seen = [o["x"] - marks_x(p["row"]) for p in pieces.values() for o in p["row"]["body"]["objects"]
            if o["t"] == "slot" and o["k"] == "marks" and marks_x(p["row"]) is not None]
    dx = sorted(seen)[len(seen) // 2] if seen else INSET
    xs = sorted(x for x in (marks_x(p["row"]) for p in pieces.values()) if x is not None)
    if None in printed and "q" in pieces:                 # (a question without parts: the paper prints its total,
        printed["q"] = printed[None]                      # "(3)", its mark: revised AH 2015 Q4's open question)
    for key, p in pieces.items():
        r = p["row"]
        x = marks_x(r)
        if x is None and xs:                              # (a row whose Max mark cell the scheme left out of its
            x = xs[len(xs) // 2]                          # grid: the column where the question's other rows have it)
        own = _marks(r["body"]["objects"])               # (a mark printed off the table's grid is its mark too)
        if own is not None:
            r["marks"] = r["marks"] or own
            continue
        if key not in printed or x is None or not r["body"]["objects"]:
            continue
        n += 1
        text = printed[key].get("_fill", {}).get("s", "").strip("()")
        r["body"]["objects"].append({"t": "slot", "k": "marks", "part": key, "id": f"o{n}", "x": round(x + dx, 2),
                                     "y": round(min(o["y"] for o in r["body"]["objects"]), 2),
                                     **({"_fill": {"s": text}} if text else {})})
        r["marks"] = text.rstrip("•●+").strip() or None


INSET = 6.0          # pt: the response column's text stands this far in from its rule (the modern schemes': 5.9-6.4)


def _trim(rows):
    """the response column's empty left margin taken off (an old scheme printed its labels inside that column: the
    table's own label columns hold them now), down to INSET from its leftmost content, every row alike"""
    if not rows or any(r["cols"][0]["role"] != "response" for r in rows):
        return
    xs = [o["x"] for r in rows for o in r["body"]["objects"]]
    cut = round(min(xs) - INSET, 2) if xs else 0.0
    if cut <= 1.0:                                        # (a point or less: no margin)
        return
    for r in rows:
        b = r["body"]
        b["objects"] = [_at(o, -cut, 0.0) for o in b["objects"]]
        b["rules"] = [[round(x - cut, 2), y0, y1] for x, y0, y1 in b["rules"]]
        b["w"] = round(b["w"] - cut, 2)
        r["cols"][0]["w"] = round(r["cols"][0]["w"] - cut, 2)
