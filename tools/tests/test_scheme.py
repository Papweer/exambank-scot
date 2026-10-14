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


def test_a_table_of_data_in_a_rows_cell_is_split_from_the_rows_grid():
    t = {"t": "table", "id": "o9", "x": 0.0, "y": 0.0, "cols": [100.0, 20.0, 20.0, 40.0, 190.0], "rows": [13.0, 19.0, 140.0],
         "stroke": 0.5, "rules": {"h": [[1, 1, 3], [2, 1, 3], [3, 0, 5]],
                                   "v": [[0, 0, 3], [1, 1, 2], [2, 1, 2], [3, 1, 2], [4, 0, 3], [5, 0, 3]]},
         "cells": [{"r": 1, "c": 1, "children": [_text("o1", "347", 2.0, 3.0)]},
                   {"r": 1, "c": 3, "rs": 2, "children": [_text("o2", "(1)", 5.0, 3.0)]},
                   {"r": 0, "c": 4, "rs": 3, "children": [_text("o3", "notes", 3.0, 0.0)]}]}
    row, data = scheme._split(t)
    assert row["cols"] == [180.0, 190.0] and data["cols"] == [20.0, 20.0] and data["rows"] == [19.0]
    assert (data["x"], data["y"]) == (100.0, 13.0) and [c["children"][0]["id"] for c in data["cells"]] == ["o1"]
    assert data["rules"] == {"h": [[0, 0, 2], [1, 0, 2]], "v": [[0, 0, 1], [1, 0, 1], [2, 0, 1]]}
    moved = {c["children"][0]["id"]: (c["c"], c["children"][0]["x"]) for c in row["cells"]}
    assert moved == {"o2": (0, 145.0), "o3": (1, 3.0)}    # ("(1)" placed from its new column's edge)


def test_an_old_schemes_question_total_column_is_left_out():
    t = {"t": "table", "id": "o9", "x": 0.0, "y": 0.0, "cols": [170.0, 160.0, 34.0, 34.0], "rows": [40.0], "stroke": 0.5,
         "rules": {"h": [], "v": [[e, 0, 1] for e in range(5)]},
         "cells": [{"r": 0, "c": 0, "children": [_text("o1", "v = u + at", 5.0, 0.0)]},
                   {"r": 0, "c": 1, "children": [_text("o2", "OR", 5.0, 0.0)]},
                   {"r": 0, "c": 2, "children": [{"t": "slot", "k": "marks", "id": "o3", "x": 10.0, "y": 0.0}]},
                   {"r": 0, "c": 3, "children": [{"t": "slot", "k": "marks", "id": "o4", "x": 10.0, "y": 0.0}]}]}
    row = scheme.row({"w": 400.0, "h": 40.0, "objects": [t]}, None, "a.i")
    assert [c["role"] for c in row["cols"]] == ["response", "guidance", "marks"] and row["body"]["w"] == 364.0
    assert [o["id"] for o in row["body"]["objects"]] == ["o1", "o2", "o3"]


def test_a_row_printing_no_max_mark_takes_its_parts_from_the_paper():
    cols = [{"role": "response", "w": 300.0}, {"role": "guidance", "w": 150.0}, {"role": "marks", "w": 36.0}]
    slot = lambda oid, x, y, s, part=None: {"t": "slot", "k": "marks", "id": oid, "x": x, "y": y, "_fill": {"s": s},
                                            **({"part": part} if part else {})}
    q = {"pieces": {"a": {"objects": [slot("o1", 400.0, 0.0, "1", "a")]}, "b": {"objects": [slot("o2", 400.0, 0.0, "1", "b")]}},
         "ms": {"a": {"row": {"cols": cols, "marks": None, "body": {"objects": [_text("o3", "waves meet", 5.0, 4.0)]}}},
                "b": {"row": {"cols": cols, "marks": "1", "body": {"objects": [slot("o4", 461.0, 13.0, "1 •")]}}}}}
    scheme._part_marks(q, q["ms"])
    a = q["ms"]["a"]["row"]
    assert a["marks"] == "1" and a["body"]["objects"][-1] == {**slot("o5", 461.0, 4.0, "1"), "part": "a"}
    assert len(q["ms"]["b"]["row"]["body"]["objects"]) == 1


def test_a_rows_mark_printed_off_its_grid_is_its_mark():
    cols = [{"role": "response", "w": 300.0}, {"role": "marks", "w": 36.0}]
    mark = {"t": "slot", "k": "marks", "id": "o2", "x": 305.0, "y": 15.0, "_fill": {"s": "2"}}
    q = {"pieces": {"b": {"objects": [{**mark, "id": "o1", "part": "b"}]}},
         "ms": {"b": {"row": {"cols": cols, "marks": None, "body": {"objects": [mark]}}}}}
    scheme._part_marks(q, q["ms"])
    assert q["ms"]["b"]["row"]["marks"] == "2" and q["ms"]["b"]["row"]["body"]["objects"] == [mark]


def test_how_far_a_line_or_a_box_reaches_into_a_word():
    from converter import reset
    word = [10.0, 0.0, 30.0, 10.0]
    assert reset._through([0.0, 20.0, 40.0, 20.0], word) == 0.0                   # (passes under it)
    assert abs(reset._through([20.0, -5.0, 20.0, 15.0], word) - 5.0) < 0.5      # (through its middle)
    assert reset._depth(word, [28.0, 2.0, 40.0, 8.0]) == 2.0


def test_an_overlap_is_named_and_kept_with_each_place_it_happens():
    from converter import reset
    st = reset.Setting(None, None, 1.0, {"overlaps": []})
    st.piece = "a"
    a = {**_text("o1", "", 0.0, 0.0), "paras": [{"runs": [{"s": "drawn to"}, {"br": 1}, {"s": "scale"}]}]}
    b = {"t": "slot", "k": "marks", "id": "o2"}
    what = [reset._what(a), reset._what(b)]
    for box in ([1.0, 1.0, 5.0, 5.0], [2.0, 2.0, 4.0, 4.0], [10.0, 1.0, 12.0, 5.0]):   # (the second lies in the first)
        st.overlap(a, b, box, what)
    assert st.report["overlaps"] == [{"piece": "a", "ids": ["o1", "o2"], "what": ['"drawn to scale"', "a mark"],
                                      "at": [[1.0, 1.0, 5.0, 5.0], [10.0, 1.0, 12.0, 5.0]]}]
