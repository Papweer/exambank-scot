"""The converter's foundations (docs/converter.md): glyph names, rows, furniture rules, ruled grids, coverage of the
test set.

  .venv/bin/python -m pytest tools/tests          (the coverage test reads the cached pages: a first run is slow)
"""
import json
import pytest
from converter import symbols, names, lines, spec, checks
from converter.page import _settle_case
from converter.furniture import _segments, _header_bands, _rule_pieces
from converter import tables, slots
import common                 # (common.testset_ids: a name starting "test" pytest would collect)


def glyph(c, x, y=100.0, sz=10.0, w=5.0):
    return {"c": c, "f": "F", "sz": sz, "dir": [1.0, 0.0], "x": x, "y": y, "bb": [x, y - 7, x + w, y + 2], "n": 0}


def test_dingbats_and_unnamed():
    assert symbols.dingbat_char("", "Wingdings2") == "✓"
    assert symbols.dingbat_char("", "Wingdings 2") == "·"           # the schemes' decimal point
    assert symbols.is_unnamed("�") and symbols.is_unnamed("\x07") and not symbols.is_unnamed("μ")
    assert symbols.font_char("", "MT-Extra") == "˙"           # MT Extra's dot accent (Symbol's &)
    assert symbols.font_char("o", "MTExtra") == "∘"                 # its ring, old 2007's degree sign
    assert symbols.font_char("", "MT-Extra") is None          # a code it has no character for: unnamed
    assert symbols.font_char("", "Symbol") == "&"


def test_shape_candidates():
    assert names._candidate("p") and names._candidate("μ") and names._candidate("³") and names._candidate("−")
    assert not names._candidate("р")            # Cyrillic er
    assert not names._candidate("ʳ")            # modifier letter
    assert not names._candidate("ₚ")            # subscript form
    assert not names._candidate("‒")            # figure dash
    assert min("µμ", key=names._plainness) == "μ" and min("PΡ", key=names._plainness) == "P"


def test_settle_case():
    word = [glyph("V", 0), glyph("o", 6), glyph("Il", 12), glyph("u", 18)]
    alone = [glyph("Il", 100)]
    _settle_case(word + alone)
    assert word[2]["c"] == "l" and alone[0]["c"] == "I"


def test_rows_and_words():
    row = [glyph(c, 6 * i) for i, c in enumerate("ab cd")] + [glyph("x", 0, y=130)]
    rs = lines.rows(row)
    assert [lines.text(r) for r in rs] == ["ab cd", "x"]
    assert [lines.text(w) for w in lines.words(rs[0])] == ["ab", "cd"]


def test_segments_split_far_text():
    row = [glyph(c, 6 * i) for i, c in enumerate("[Turn")] + [glyph("–", 200), glyph("2", 206)]
    assert [lines.text(s) for s in _segments(row)] == ["[Turn", "–2"]


def test_a_marking_tables_header_takes_its_shading_and_frame():
    titles = [glyph(c, 6 * i, y=85.0) for i, c in enumerate("Max")]     # (box 78..87)
    assert _header_bands([titles]) == [(74.0, 95.0)]
    assert _header_bands([titles], [[-4.0, 68.6, 40.0, 102.7]]) == [(67.6, 103.7)]
    assert _header_bands([titles], [[60.0, 68.6, 90.0, 102.7]]) == [(74.0, 95.0)]       # (shading beside it)
    assert _header_bands([titles], [[-4.0, 68.6, 40.0, 87.5], [-4.0, 87.5, 40.0, 100.0]]) == [(67.6, 101.0)]
                                                       # (an empty shaded cell under the titles' own)
    assert _header_bands([titles], (), (), [[-10.0, 66.0, 40.0, 66.5], [-10.0, 99.0, 40.0, 99.5], [0.0, 104.0, 8.0, 104.5]]) \
        == [(65.0, 99.25)]                             # (to the rules over and under, but not a short bar's)


def test_dashed_lines_make_no_table():
    def grid(**kw):
        rules = [{"k": "h", "r": [0, y, 100, y], "w": 0.5, **kw} for y in (0, 20, 40)] + \
                [{"k": "v", "r": [x, 0, x, 40], "w": 0.5, **kw} for x in (0, 50, 100)]
        return list(enumerate(rules))
    words = [[10, 5, 20, 15], [60, 25, 70, 35]]
    assert len(tables.grids(grid(), words=words)) == 1
    assert tables.grids(grid(dash=1), words=words) == []


def test_rules_end_to_end_are_one_rule_unless_a_row_rule_parts_them():
    V = [(50.0, 0.0, 12.7), (50.0, 12.7, 25.4), (50.0, 25.4, 60.0), (50.0, 60.0, 90.0),   # (drawn line by line)
         (0.0, -3.0, 0.0), (0.0, 0.0, 60.0), (0.0, 60.0, 90.0),         # (a stub over the top border's corner)
         (100.0, 0.0, 20.0), (100.0, 20.0, 60.0), (100.0, 60.0, 90.0),  # (a heading's rule ending against it)
         (150.0, 0.0, 90.0)]
    H = [(0.0, 0.0, 150.0), (20.0, 100.0, 150.0), (60.0, 0.0, 150.0), (90.0, 0.0, 150.0)]   # (60: a row rule across)
    assert [[v[1:] for v in r] for r in tables._runs(V, H)] == [
        [(-3.0, 0.0)], [(0.0, 60.0), (60.0, 90.0)], [(0.0, 12.7), (12.7, 25.4), (25.4, 60.0)], [(60.0, 90.0)],
        [(0.0, 20.0), (20.0, 60.0)], [(60.0, 90.0)], [(0.0, 90.0)]]


def test_a_label_box_a_glyph_off_takes_the_printed_label(monkeypatch):
    printed = [glyph(c, 6 * i) for i, c in enumerate("(b)")] + [glyph("S", 30)]
    monkeypatch.setattr(slots, "_glyphs_in", lambda src, page, box, pad=0.5:
                        [g for g in printed if box[0] - pad <= (g["bb"][0] + g["bb"][2]) / 2 <= box[2] + pad])
    assert lines.text(slots._label_glyphs("doc", {"page": 0, "box": [6, 93, 20, 102], "text": "(b)"})) == "(b)"


def test_repeated_pieces_of_a_rule_running_on_are_the_rules():
    v = lambda y0, y1, x=525.0: {"k": "v", "r": [x, y0, x + 0.4, y1]}
    page = {"h": 842.0, "drawings": [v(385.0, 397.0), v(397.0, 409.0), v(410.5, 450.0), v(40.0, 60.0), v(60.5, 90.0),
                                     v(300.0, 312.0, x=560.0)]}
    marks = {0: "repeated", 1: "repeated", 3: "repeated", 5: "repeated"}    # (3: in the top band; 5: on its own)
    _rule_pieces(page, marks)
    assert marks == {3: "repeated", 5: "repeated"}


def test_parse_id():
    assert spec.parse_id("old_higher_2015_p1_q26") == ("old_higher_2015_paper", 1, 26)


@pytest.mark.slow
def test_testset_coverage():
    ids = common.testset_ids()
    bad = {}
    for qid in ids:
        r = checks.coverage(spec.spec(qid))
        if not r["ok"]:
            bad[qid] = {k: v for k, v in r.items() if k in ("paper", "ms", "outside", "totals", "missing_marks")}
    assert not bad, json.dumps(bad, ensure_ascii=False)[:2000]


def test_a_space_lying_on_a_word_is_no_word_break():
    word = [glyph(c, 100 + 6 * i, w=6.1) for i, c in enumerate("Anywhere")]
    stray = glyph(" ", 121.5, y=100.3, w=2.8)                 # (another span's, over "w|h")
    gap = [glyph(" ", 148.8, w=2.8), glyph("c", 151.6)]
    assert [lines.text(r) for r in lines.rows(word + [stray] + gap)] == ["Anywhere c"]


def test_a_ligatures_later_letters_stand_at_its_end():
    from converter.page import _ligatures
    f, l, a = glyph("f", 175.34, w=6.87), glyph("l", 175.34, w=0.0), glyph("a", 182.21)
    for x in (f, l, a):
        x["sq"] = 3
    _ligatures([f, l, a])
    assert l["x"] == l["bb"][0] == l["bb"][2] == f["bb"][2] and l["px"] == 175.34


def test_an_enlarged_dash_is_a_minus_and_a_range_an_en_dash():
    from converter.page import _minus
    x, d, y = glyph("X", 100, sz=11.0), glyph("–", 108, sz=16.5), glyph("Y", 116, sz=11.0)
    one, d2, three = glyph("1", 100, sz=11.0), glyph("–", 108, sz=16.5), glyph("3", 116, sz=11.0)
    _minus([x, d, y]); _minus([one, d2, three])
    assert (d["c"], d["sz"]) == ("−", 11.0) and (d2["c"], d2["sz"]) == ("–", 11.0)


def test_a_lone_extender_is_a_bar_on_its_line():
    from converter.page import _lone_extenders
    s, bar, c = glyph(")", 100), glyph("⏐", 104, y=102.0), glyph("C", 108)
    up, down = glyph("⏐", 200, y=100.0), glyph("⏐", 200, y=108.0)            # (a tall arrow's pieces stay)
    _lone_extenders([s, bar, c, up, down])
    assert bar["c"] == "|" and bar["y"] == 100.0 and bar["py"] == 102.0 and up["c"] == down["c"] == "⏐"
