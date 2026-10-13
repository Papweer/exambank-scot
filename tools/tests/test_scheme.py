"""Marking rows (converter/scheme.py) and the rules their regions are cut at (converter/spec.py), on made-up pages."""
from converter import scheme, spec


def _text(oid, s, x, y):
    return {"t": "text", "id": oid, "x": x, "y": y, "w": 6.0 * len(s), "paras": [{"runs": [{"s": s}]}]}


def test_a_rows_own_label_printed_before_its_working_is_taken_out():
    piece = {"w": 400.0, "h": 40.0, "objects": [_text("o1", "A", 3.0, 1.0), _text("o2", "v = 11.6", 40.0, 0.0)]}
    kept = lambda key: [o["id"] for o in scheme.row(piece, None, key)["body"]["objects"]]
    assert kept("a.i.A") == ["o2"]
    assert kept("a.i.B") == ["o1", "o2"]                  # (another row's letter is its text)


def test_a_row_rule_drawn_column_by_column_is_one_rule():
    h = lambda x0, x1, y: {"k": "h", "r": [x0, y - 0.25, x1, y + 0.25]}
    page = {"w": 595.0, "drawings": [h(108.0, 277.0, 399.4), h(306.0, 495.0, 399.4), h(100.0, 200.0, 500.0)]}
    assert spec._row_rules(page) == [399.4]
