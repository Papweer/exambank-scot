"""Boxes, [x0, y0, x1, y1] in page points with y down, and the tests the stages share on them.

  centre(b) -> (x, y);  centre_x(g) -> a glyph's box centre along x
  point_in(pt, rect, pad) / centre_in(b, rect, pad) -> a point / a box's centre inside rect grown by pad (edges in)
  object_box(o) -> an object's box: its printed box (`from`) where it has one, else its place and size
"""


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
