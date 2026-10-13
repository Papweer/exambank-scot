"""Marking rows (converter/scheme.py) and the rules their regions are cut at (converter/spec.py), on made-up pages."""
from converter import scheme, spec


def _text(oid, s, x, y):
    return {"t": "text", "id": oid, "x": x, "y": y, "w": 6.0 * len(s), "paras": [{"runs": [{"s": s}]}]}


def test_a_rows_own_label_printed_before_its_working_is_taken_out():
    piece = {"w": 400.0, "h": 40.0, "objects": [_text("o1", "A", 3.0, 1.0), _text("o2", "v = 11.6", 40.0, 0.0)]}
    kept = lambda key: [o["id"] for o in scheme.row(piece, None, key)["body"]["objects"]]
    assert kept("a.i.A") == ["o2"]
    assert kept("a.i.B") == ["o1", "o2"]                  # (another row's letter is its text)


def test_column_rules_are_kept_where_the_page_draws_them(monkeypatch):
    rule = lambda y0, y1: {"k": "v", "r": [249.8, y0, 250.3, y1]}
    page = {"drawings": [rule(100.0, 150.0), rule(260.0, 400.0), {"k": "v", "r": [400.0, 100.0, 400.5, 400.0]}]}
    monkeypatch.setattr(scheme, "pages", lambda doc: [page])
    piece = {"source": [{"doc": "d", "page": 0, "rect": [0.0, 100.0, 600.0, 400.0], "at": [50.0, 100.0], "dy": 0.0}]}
    assert scheme._printed(piece, [200.0], 0.0, 0.0, 300.0) == [[200.0, 0.0, 50.0], [200.0, 160.0, 300.0]]


def test_a_row_rule_drawn_column_by_column_is_one_rule():
    h = lambda x0, x1, y: {"k": "h", "r": [x0, y - 0.25, x1, y + 0.25]}
    page = {"w": 595.0, "drawings": [h(108.0, 277.0, 399.4), h(306.0, 495.0, 399.4), h(100.0, 200.0, 500.0)]}
    assert spec._row_rules(page) == [399.4]
