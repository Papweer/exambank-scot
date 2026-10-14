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


def _rows(monkeypatch, page, *rows):
    import converter.page
    monkeypatch.setattr(converter.page, "pages", lambda ms: [page])
    pieces = [{"key": k, "regions": [{"page": 0, "rect": [0.0, y0, 595.0, y1]}], "labels": labels} for k, y0, y1, labels in rows]
    return [p["regions"][0]["rect"][1::2] for p in spec._snap_rows(pieces, "ms")]


def test_the_band_before_the_first_part_gives_it_the_lines_under_the_tables_rule(monkeypatch):
    page = {"w": 595.0, "drawings": [{"k": "h", "r": [20.0, 113.0, 575.0, 113.6]}],
            "glyphs": [{"c": "2", "bb": [30.0, 120.0, 36.0, 132.0]}]}             # (its first line, above its label)
    label = [{"page": 0, "box": [60.0, 139.2, 70.0, 151.4]}]
    assert _rows(monkeypatch, page, ("q", 117.6, 136.2, []), ("a.i", 136.2, 226.0, label)) == [[117.6, 117.6],
                                                                                              [117.6, 226.0]]


def test_a_boundary_with_no_rule_near_moves_above_a_line_it_cuts(monkeypatch):
    page = {"w": 595.0, "drawings": [], "glyphs": [{"c": "2", "bb": [100.0, 206.0, 106.0, 218.0]}]}
    assert _rows(monkeypatch, page, ("a.i.A", 100.0, 208.8, []), ("a.i.B", 208.8, 260.0, [])) == [[100.0, 205.0],
                                                                                                  [205.0, 260.0]]


def test_a_row_is_cut_where_its_question_now_ends():
    r = lambda y0, y1: {"page": 11, "rect": [0.0, y0, 595.0, y1]}
    assert spec._within([r(59.8, 125.8), r(130.0, 140.0), {**r(59.8, 125.8), "page": 10}], {11: 102.7}) == \
        [r(59.8, 102.7), {**r(59.8, 125.8), "page": 10}]


def test_column_rules_reaching_the_tables_bottom_reach_the_rows(monkeypatch):
    rule = lambda x, y0, y1: {"k": "v", "r": [x - 0.25, y0, x + 0.25, y1]}
    page = {"drawings": [rule(250.0, 100.0, 395.0), rule(300.0, 100.0, 180.0)]}     # (one stops beside a figure)
    monkeypatch.setattr(scheme, "pages", lambda doc: [page])
    piece = {"source": [{"doc": "d", "page": 0, "rect": [0.0, 100.0, 600.0, 404.0], "at": [50.0, 100.0], "dy": 0.0}]}
    assert scheme._printed(piece, [200.0, 250.0], 0.0, 0.0, 304.0) == [[200.0, 0.0, 304.0], [250.0, 0.0, 80.0]]
