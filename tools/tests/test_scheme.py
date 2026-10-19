"""Marking schemes as printed (converter/scheme.py) and the rules their regions are cut at (converter/spec.py), on
made-up pages."""
from converter import scheme, spec


def _text(oid, s, x, y):
    return {"t": "text", "id": oid, "x": x, "y": y, "w": 6.0 * len(s), "paras": [{"runs": [{"s": s}]}]}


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


def _slot(oid, s, x=0.0, y=0.0, part=None):
    return {"t": "slot", "k": "marks", "id": oid, "x": x, "y": y, "_fill": {"s": s}, **({"part": part} if part else {})}


def test_an_old_schemes_question_total_column_is_left_out():
    t = {"t": "table", "id": "o9", "x": 0.0, "y": 0.0, "w": 398.0, "cols": [170.0, 160.0, 34.0, 34.0], "rows": [40.0],
         "stroke": 0.5, "rules": {"h": [[0, 0, 4], [1, 0, 4]], "v": [[e, 0, 1] for e in range(5)]},
         "cells": [{"r": 0, "c": 0, "children": [_text("o1", "v = u + at", 5.0, 0.0)]},
                   {"r": 0, "c": 1, "children": [_text("o2", "OR", 5.0, 0.0)]},
                   {"r": 0, "c": 2, "children": [_slot("o3", "2", 10.0)]},
                   {"r": 0, "c": 3, "children": [_slot("o4", "7", 10.0)]}]}
    piece = {"w": 398.0, "h": 40.0, "objects": [t, _text("o5", "7", 380.0, 0.0)]}
    head = {"w": 398.0, "h": 20.0, "objects": [_text("o6", "Inner", 334.0, 2.0), _text("o7", "Outer", 368.0, 2.0),
                                               {"t": "shape", "k": "line", "x": 0.0, "y": 20.0, "w": 398.0, "h": 0.0},
                                               {"t": "shape", "k": "line", "x": 364.0, "y": 0.0, "w": 0.0, "h": 20.0},
                                               {"t": "shape", "k": "line", "x": 398.0, "y": 0.0, "w": 0.0, "h": 20.0}]}
    scheme.schemes({"pieces": {}, "ms": {"q": piece}}, head)
    assert t["cols"] == [170.0, 160.0, 34.0] and [c["c"] for c in t["cells"]] == [0, 1, 2] and piece["w"] == 364.0
    assert t["rules"] == {"h": [[0, 0, 3], [1, 0, 3]], "v": [[e, 0, 1] for e in range(4)]}
    assert [o["id"] for o in piece["objects"]] == ["o9"]   # (the total printed outside the grid goes with it)
    assert head["w"] == 364.0 and [o.get("id") or (o["x"], o["w"]) for o in head["objects"]] == ["o6", (0.0, 364.0),
                                                                                                    (364.0, 0.0)]


def test_a_lone_mark_is_the_pieces_max_mark_and_a_piece_printing_none_takes_its_parts_from_the_paper():
    q = {"pieces": {"a": {"objects": [_slot("o1", "1", part="a")]}, "b": {"objects": [_slot("o2", "2", part="b")]}},
         "ms": {"a": {"w": 300.0, "h": 20.0, "objects": [_text("o3", "waves meet", 5.0, 4.0)]},
                "b": {"w": 300.0, "h": 20.0, "objects": [_slot("o4", "2 •", 280.0, 3.0)]}}}
    scheme.schemes(q)
    assert q["ms"]["a"]["marks"] == "1" and q["ms"]["b"]["marks"] == "2"
    assert [o["t"] for o in q["ms"]["a"]["objects"]] == ["text"]   # (nothing printed is added)


def test_a_piece_marking_its_lines_shows_its_marks_as_printed():
    lines = [_slot(f"o{k}", "1", 400.0, 14.0 * k) for k in range(1, 4)]
    q = {"pieces": {"q": {"objects": [_slot("o9", "3")]}}, "ms": {"q": {"w": 450.0, "h": 50.0, "objects": lines}},
         "ms_head": None}
    scheme.schemes(q, {"w": 450.0, "h": 30.0, "objects": []})
    texts = q["ms"]["q"]["objects"]
    assert [o["t"] for o in texts] == ["text"] * 3 and texts[1]["paras"][0]["runs"] == [{"s": "1", "b": 1}]
    assert (texts[1]["x"], texts[1]["y"]) == (400.0, 28.0) and q["ms"]["q"]["marks"] == "3"   # (the paper's)
    assert q["ms_head"] == {"w": 450.0, "h": 30.0, "objects": []}

