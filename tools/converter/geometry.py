"""Boxes, [x0, y0, x1, y1] in page points with y down, and the tests the stages share on them.

  centre(b) -> (x, y);  centre_x(g) -> a glyph's box centre along x
  point_in(pt, rect, pad) / centre_in(b, rect, pad) -> a point / a box's centre inside rect grown by pad (edges in)
  object_box(o) -> an object's box: its printed box (`from`) where it has one, else its place and size
  joins(x, y, drawing) -> a drawing's line passes within JOIN of the point (a line ending there joins it)
  lines_of(drawing) -> its path as straight segments (x0, y0, x1, y1), a curve by its control polygon
"""

JOIN = 0.75              # pt: a line ending this close to another drawing's line joins it (a wire, an arrow's shaft,
                         # an angle's other ray)


def centre(b):
    return (b[0] + b[2]) / 2, (b[1] + b[3]) / 2


def centre_x(g):
    return (g["bb"][0] + g["bb"][2]) / 2


def point_in(pt, rect, pad=0.0):
    return rect[0] - pad <= pt[0] <= rect[2] + pad and rect[1] - pad <= pt[1] <= rect[3] + pad


def centre_in(b, rect, pad=0.0):
    cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    return rect[0] - pad <= cx <= rect[2] + pad and rect[1] - pad <= cy <= rect[3] + pad


def object_box(o):
    f = o.get("from")
    return list(f) if f else [o["x"], o["y"], o["x"] + o.get("w", 0.0), o["y"] + o.get("h", 0.0)]


def joins(x, y, d):
    b = d["r"]
    return b[0] - JOIN <= x <= b[2] + JOIN and b[1] - JOIN <= y <= b[3] + JOIN and \
        any(_distance(x, y, s) <= JOIN for s in lines_of(d))


def lines_of(d):
    """a drawing's path as straight segments (x0, y0, x1, y1); a curve by its control polygon"""
    for it in d["items"]:
        if it[0] == "l":
            yield tuple(it[1:5])
        elif it[0] == "re":
            x0, y0, x1, y1 = it[1:5]
            yield from ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0))
        elif it[0] in ("c", "qu"):
            pts = [(it[k], it[k + 1]) for k in (1, 3, 5, 7)] + ([(it[1], it[2])] if it[0] == "qu" else [])
            yield from ((a[0], a[1], b[0], b[1]) for a, b in zip(pts, pts[1:]))


def _distance(x, y, s):
    """from the point (x, y) to the segment s"""
    x0, y0, x1, y1 = s
    dx, dy = x1 - x0, y1 - y0
    t = max(0.0, min(1.0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))) if dx or dy else 0.0
    return ((x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2) ** 0.5
