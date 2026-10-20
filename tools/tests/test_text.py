"""The converter's text (docs/converter.md): lines and scripts, chunks, runs, formulas held as placeholders, the
layout model, sections, and the layout check on the test set."""
import json, os
import pytest
from converter import lines, runs, maths, layout, sections, spec, checks
import common                 # (common.testset_ids: a name starting "test" pytest would collect)

STYLE = {"size": 11.0, "lf": 1.2, "ps": 5.65, "sup": {"size": 0.6664, "up": 0.4}, "sub": {"size": 0.6664, "down": 0.25},
         "space": 0.28}


def g(c, x, y=100.0, sz=11.0, f="Trebuchet2010", i=False, b=False, w=None):
    w = layout.text_width(c, "Regular", sz) if w is None else w
    return {"c": c, "f": f, "sz": sz, "b": b, "i": i, "col": None, "dir": [1.0, 0.0], "x": x, "y": y,
            "bb": [x, y - 0.75 * sz, x + w, y + 0.25 * sz], "sq": 0, "n": int(x * 100)}


def word(text, x, **kw):
    out = []
    for c in text:
        out.append(g(c, x, **kw))
        x = out[-1]["bb"][2]
    return out


def test_superscript_attaches_to_its_base():
    base = word("m s", 100)
    sup = word("−1", base[-1]["bb"][2], y=95.6, sz=7.33)
    (ln,) = lines.lines(base + sup)
    assert [h["lv"] for h in ln if not h["c"].isspace()] == [0, 0, 1, 1]


def test_prescripts_stack_into_a_formula():
    sup, sub = g("2", 100, y=95.6, sz=7.33), g("1", 100, y=102.7, sz=7.33)
    h = g("H", 105, y=100)
    out, found = maths.formulas([sup, sub, h], [], "trebuchet", 0.38, 11.0)
    assert len(found) == 1 and found[0]["text"].replace(" ", "") in ("21H", "12H")


def test_a_lone_prescript_joins_the_formula_it_stands_before():
    eq, n = g("=", 146.0, y=440.6, sz=12.0, w=6.7), g("n", 159.4, y=440.6, sz=12.0, i=True, w=6.0)
    a, sub = g("a", 155.8, y=442.1, sz=8.0, w=3.5), g("g", 165.4, y=442.1, sz=8.0, w=4.0)
    out, found = maths.formulas([eq, a, n, sub], [], "trebuchet", 0.38, 12.0)
    assert len(found) == 1 and found[0]["text"].replace(" ", "") == "ang"


def test_raised_full_stop_between_digits_is_a_decimal_point():
    five, zero = g("5", 100, y=100, sz=12, f="ImprintMT"), g("0", 109.75, y=100, sz=12, f="ImprintMT")
    dot = g(".", 106.25, y=97.0, sz=12, f="ImprintMT", w=3.5)
    (ln,) = lines.lines([five, dot, zero])
    assert lines.text(ln) == "5·0"


def test_chunks_cut_at_a_wide_gap_but_not_a_stretched_justified_line():
    left, right = word("value", 100), word("(1)", 200)
    assert len(lines.chunks(left + right, 0.4)) == 2
    stretched = []
    x = 100
    for w in ("one", "two", "three", "four"):
        ws = word(w, x)
        stretched += ws + [g(" ", ws[-1]["bb"][2])]
        x = ws[-1]["bb"][2] + 0.6 * 11                     # every space stretched alike to 0.6 em
    (ln,) = lines.lines(stretched[:-1])
    assert len(lines.chunks(ln, 0.4)) == 1


def test_a_label_and_a_tab_cut_a_chunk():
    bullet = [g("•", 100)]
    text = word("text", bullet[0]["bb"][2] + 1.0 * 11)
    (ln,) = lines.lines(bullet + text)
    assert len(lines.chunks(ln, 1.2, space=0.28)) == 2


def test_a_sixth_space_is_kept():
    m = word("m", 100)
    s = word("s", m[-1]["bb"][2] + 11 / 6)
    space = g(" ", m[-1]["bb"][2])
    ctx = {"size": 11.0, "space": 0.28, "sup": 0.6664, "sub": 0.6664, "rules": [], "spaces": {" ": 1 / 6}}
    (ln,) = lines.lines(m + [space] + s)
    rs = runs.runs(ln, ctx)
    assert rs[0]["s"] == "m s"


def test_an_italic_letter_in_upright_text_is_maths_and_an_italic_phrase_is_not():
    text = word("where ", 100) + [g("v", 140, f="TimesNewRomanPS-ItalicMT", i=True)] + word(" is", 146)
    out, found = maths.formulas(text, [], "trebuchet", 0.38, 11.0)
    assert [f["text"] for f in found] == ["v"]
    phrase = word("deduct", 100, i=True, f="Trebuchet2010-Italic")
    assert maths.formulas(phrase, [], "trebuchet", 0.38, 11.0)[1] == []


def test_one_times_glyph_is_text_two_are_maths():
    ohm = word("5 ", 100) + [g("Ω", 112, f="TimesNewRomanPSMT")]
    assert maths.formulas(ohm, [], "trebuchet", 0.38, 11.0)[1] == []
    two = [g("3", 100, f="TimesNewRomanPSMT"), g("0", 105.5, f="TimesNewRomanPSMT")]
    assert len(maths.formulas(two, [], "trebuchet", 0.38, 11.0)[1]) == 1


def test_a_formula_never_cuts_a_number():
    z = [g("z", 100, f="TimesNewRomanPS-ItalicMT", i=True), g("=", 106, f="TimesNewRomanPSMT"),
         g("0", 114, f="TimesNewRomanPSMT"), g(".", 119.5, f="TimesNewRomanPSMT")] + word("159", 122.25)
    assert [f["text"] for f in maths.formulas(z, [], "trebuchet", 0.38, 11.0)[1]] == ["z=0.159"]


def test_a_fraction_before_brackets_set_a_little_lower_stays_in_its_formula():
    it, up, sym = "TimesNewRomanPS-ItalicMT", "TimesNewRomanPSMT", "SymbolMT"
    glyphs = [g("s", 352.46, 127.43, 12.23, it, True, w=4.76), g("=", 360.18, 127.43, 12.23, sym, w=6.71),
              g("1", 370.34, 119.82, 12.23, up, w=6.11), g("2", 370.53, 136.87, 12.23, up, w=6.11),
              g("(", 378.62, 128.31, 12.03, sym, w=4.01), g("u", 383.21, 127.43, 12.23, it, True, w=6.11),
              g("+", 391.69, 127.43, 12.23, sym, w=6.71), g("v", 400.31, 127.43, 12.23, it, True, w=5.43),
              g(")", 406.61, 128.31, 12.03, sym, w=4.01), g("t", 411.68, 127.43, 12.23, it, True, w=3.4)]
    bar = {"k": "h", "r": [369.76, 124.16, 376.91, 124.66], "items": [["l", 369.76, 124.41, 376.91, 124.41]]}
    assert [f["text"] for f in maths.formulas(glyphs, [(0, bar)], "trebuchet", 0.38, 12.0)[1]] == ["s=12(u+v)t"]


def test_a_line_holding_a_12pt_superscript_steps_at_14_4():
    line = [{"s": "m s"}, {"s": "−", "sup": 1, "size": 7.99}, {"s": "1", "sup": 1}]
    assert abs(layout.step(line, STYLE) - 14.4) < 0.02
    assert abs(layout.step([{"s": "text"}], STYLE) - 13.2) < 0.01


def test_place_a_hanging_justified_paragraph():
    sec = {"w": 300.0, "paras": [{"hang": 20.0, "align": "j",
                                  "runs": [{"s": "•"}, {"tab": 1}, {"s": "one two"}, {"lb": 1}, {"s": "three"}]}]}
    (x0, y0, w0), (x1, y1, w1) = layout.place(sec, STYLE)
    assert x0 == 0.0 and x1 == 20.0 and w0 == 300.0 and abs(y1 - y0 - 13.2) < 0.01
    assert abs(w1 - layout.text_width("three", "Regular", 11.0)) < 0.01


def test_a_justified_paragraphs_last_line_is_squeezed_to_fit_never_stretched():
    para = {"align": "j", "runs": [{"s": "one two"}, {"lb": 1}, {"s": "three four five"}]}
    natural = layout.text_width("three four five", "Regular", 11.0)
    (_, _, w0), (_, _, w1) = layout.place({"w": 300.0, "paras": [para]}, STYLE)
    assert w0 == 300.0 and abs(w1 - natural) < 0.01
    (_, _, w0), (_, _, w1) = layout.place({"w": natural - 2.0, "paras": [para]}, STYLE)
    assert w0 == w1 == natural - 2.0
    (_, _, w0), (_, _, w1) = layout.place({"w": 300.0, "paras": [{**para, "align": "ja"}]}, STYLE)
    assert w0 == w1 == 300.0


def test_a_last_line_at_the_column_edge_with_its_spaces_changed_is_justified():
    def line(text, gap, y=100.0):
        ws, x = [], 100.0
        for k, w in enumerate(text.split()):
            if k:
                ws.append({**g(" ", x, y=y, w=gap), "lv": 0})
                x += gap
            ws += [{**h, "lv": 0} for h in word(w, x, y=y)]
            x = ws[-1]["bb"][2]
        return {"glyphs": ws, "runs": [{"s": text, "_g": ws}], "base": y, "line": 0, "alone": True, "x0": 100.0,
                "x1": x, "dir": (1.0, 0.0), "page": 0, "top": y - 8, "bottom": y + 3}
    natural = STYLE["space"] * STYLE["size"]
    for gap, align in ((natural + 2.0, "ja"), (natural - 1.0, "j"), (natural, None)):
        rec = line("one two three", gap)                          # stretched: the paragraph carries on elsewhere;
        (sec,) = sections._build([rec], [], STYLE, rec["x1"])     # squeezed to fit; as set, filling the column
        assert sec["paras"][0].get("align") == align and sec["w"] == round(rec["x1"] - 100.0, 2)


def test_lines_join_at_the_step_and_split_at_anything_else():
    recs = []
    for k, (y, t) in enumerate(((100.0, "first line"), (113.2, "second line"), (132.05, "new paragraph"), (170.0, "apart"))):
        ws = [{**h, "lv": 0} for h in word(t, 100, y=y)]
        recs.append({"glyphs": ws, "runs": [{"s": t, "_g": ws}], "base": y, "line": k, "alone": True, "x0": 100.0,
                     "x1": ws[-1]["bb"][2], "dir": (1.0, 0.0), "page": 0, "top": y - 8, "bottom": y + 3})
    secs = sections._build(recs, [], STYLE, None)
    assert [len(s["paras"]) for s in secs] == [2, 1]
    assert secs[0]["paras"][0]["runs"][1] == {"br": 1}


@pytest.mark.slow
def test_testset_layout():
    ids = common.testset_ids()
    bad = {}
    for qid in ids:
        r = checks.layout(spec.spec(qid))
        if not r["ok"]:
            bad[qid] = r["bad"][:3]
    assert not bad, json.dumps(bad, ensure_ascii=False)[:2000]


def test_layout_fixtures():
    from make_layout_fixtures import placed
    fixtures = json.load(open(os.path.join(os.path.dirname(__file__), "layout_fixtures.json")))
    layout.MATHS.update(fixtures["maths"])
    bad = [c["id"] for c in fixtures["cases"] if placed(c["section"], c["style"]) != c["expect"]]
    assert not bad, bad[:10]


def test_a_symbol_drawn_in_another_font_is_judged_by_its_place():
    import numpy as np
    from converter import compare
    printed, drawn = np.zeros((40, 30), bool), np.zeros((40, 30), bool)
    printed[24, 6:24] = printed[31, 6:24] = True                     # (Symbol's "=": thin bars, lower)
    drawn[18:21, 7:22] = drawn[24:27, 7:22] = True                   # (Trebuchet's: bolder, closer, higher)
    assert compare._match(printed, drawn) < compare.CLEAR
    assert compare._placed(printed, drawn, 8) >= compare.SYMBOL_CLEAR
    high = np.roll(drawn, -13, axis=0)                               # (drawn 0.4 em off its place)
    assert compare._placed(printed, high, 8) < compare.SYMBOL_CLEAR


def _latex(glyphs, drawings=()):
    """the formulas found and their LaTeX"""
    from converter import tex
    out, found = maths.formulas(glyphs, list(drawings), "trebuchet", 0.38, 11.0)
    page = {"glyphs": glyphs, "drawings": [d for _, d in sorted(drawings, key=lambda t: t[0])]}
    return found, [tex.latex(f, page, 11.0)[0] for f in found]


def test_small_letters_on_a_letters_baseline_are_its_subscript_and_not_the_formulas_size():
    it, sym = "TimesNewRomanPS-ItalicMT", "SymbolMT"
    glyphs = [g("T", 134.9, 128.8, 12.26, it, True, w=6.8)] + word("kelvin", 141.7, y=128.8, sz=7.1, f=it, i=True) + \
        [g("=", 161.2, 128.8, 12.26, sym, w=6.7), g("x", 171.4, 128.8, 12.26, it, True, w=5.4)]
    found, texs = _latex(glyphs)
    assert found[0]["size"] == 12.26 and texs == [r"T_{\mathit{kelvin}}=x"]


def test_a_big_operator_set_lower_on_its_own_baseline_joins_the_row_it_stands_against():
    sym, up = "SymbolMT", "TimesNewRoman"
    row = word("ds", 98.7, y=235.8, sz=11.04, f=up) + [g("=", 111.0, 235.8, 10.98, up, w=6.2)]
    ints = [g("∫", 92.0, 240.1, 18.07, sym, w=4.9), g("∫", 121.9, 240.1, 18.07, sym, w=5.0)]
    (ln,) = lines.lines(row + ints + [g("u", 128.6, 235.8, 11.04, up)])
    assert lines.text(ln).replace(" ", "") == "∫ds=∫u" and all(h["y"] == 235.8 for h in ln)


def test_an_underlined_letter_after_an_equals_sign_over_a_number_is_a_fraction():
    up, sym = "TimesNewRoman", "SymbolMT"
    lam = {**g("λ", 237.9, 225.2, 11.03, sym, w=6.1), "bb": [237.9, 216.2, 244.0, 227.2]}   # (as printed: its box
    glyphs = word("path", 200.0, y=225.2, sz=11.03, f=up) + [g("=", 228.9, 225.2, 11.03, up, w=6.2), lam,  # above
                                                             g("2", 237.8, 237.9, 11.03, up, w=5.5)]      # its rule)
    bar = {"k": "h", "r": [237.9, 226.44, 243.9, 226.98], "items": [["re", 237.9, 226.44, 243.9, 226.98]]}
    assert "2λ" in [f["text"] for f in maths.formulas(glyphs, [(0, bar)], "trebuchet", 0.38, 11.0)[1]]


def test_a_mark_under_a_long_bar_is_no_part_of_the_fraction():
    up = "TimesNewRoman"
    num = word("6×10×7×10", 120.0, y=210.0, f=up)
    den = word("(3×10)", 128.0, y=223.0, f=up) + word("(½)", 163.0, y=223.0, f=up)
    bar = {"k": "h", "r": [120.0, 212.5, 173.0, 213.0], "items": [["re", 120.0, 212.5, 173.0, 213.0]]}
    found = maths.formulas(num + den, [(0, bar)], "trebuchet", 0.38, 11.0)[1]
    assert sorted(found[0]["text"]) == sorted("6×10×7×10(3×10)")          # (by x: its parts' glyphs interleave)


def test_a_stroke_through_a_letter_cancels_it():
    up = "TimesNewRoman"
    m = g("m", 119.0, 191.7, 11.0, up, w=8.6)
    stroke = {"k": "shape", "r": [118.5, 178.5, 127.5, 196.5], "items": [["l", 118.5, 196.5, 127.5, 178.5]]}
    found, texs = _latex([m, g("v", 127.6, 191.7, 11.0, up)], [(0, stroke)])
    assert texs[0].startswith(r"\cancel{\mathrm{m}}") and found[0]["drawings"] == [0]


def _bar(x0, x1, y):
    return {"k": "h", "r": [x0, y - 0.25, x1, y + 0.25], "items": [["re", x0, y - 0.25, x1, y + 0.25]]}


def test_an_underline_broken_at_its_spaces_is_no_fraction_bar():
    up = "TimesNewRoman"
    num = word("1·00", 180.0, y=533.0, f=up) + [g("×", 203.0, 533.0, 11.0, up, w=5.5)] + word("10", 209.0, y=533.0, f=up)
    den = word("3·14", 181.0, y=546.0, f=up) + word("×10", 209.0, y=546.0, f=up)
    bars = [(0, _bar(179.1, 202.4, 536.85)), (1, _bar(208.6, 228.1, 536.85))]
    assert maths.constructs(num + den, bars, 11.0) == []


def test_fractions_side_by_side_keep_their_bars():
    it = "TimesNewRomanPS-ItalicMT"
    a, three = g("a", 101.0, 120.0, 11.0, it, True), g("3", 101.0, 134.0, 11.0)
    plus = g("+", 111.0, 127.0, 11.0, w=6.0)
    b, two = g("b", 121.0, 120.0, 11.0, it, True), g("2", 121.0, 134.0, 11.0)
    bars = [(0, _bar(100.0, 108.0, 124.0)), (1, _bar(120.0, 128.0, 124.0))]
    assert len(maths.constructs([a, three, plus, b, two], bars, 11.0)) == 2


def test_a_denominator_is_its_first_line_not_the_line_under_it():
    it = "TimesNewRomanPS-ItalicMT"
    num = word("1.6", 116.0, y=96.0, sz=7.4)
    den = word("4", 112.0, y=106.0, sz=7.4) + [g("·", 116.2, 105.0, 7.4, w=2.0)] + word("85", 118.2, y=106.0, sz=7.4)
    under = [g("W", 100.0, 115.0, 7.4, it, True), g("=", 107.0, 115.0, 7.4, w=4.0), g("Q", 113.0, 115.0, 7.4, it, True),
             g("V", 119.0, 115.0, 7.4, it, True)]
    (c,) = maths.constructs(num + den + under, [(0, _bar(111.0, 133.0, 100.0))], 11.0)
    assert sorted(h["c"] for h in c["glyphs"]) == sorted("1.6" + "4·85")


def test_codes_that_print_nothing_are_blank():
    from converter.symbols import blank_code
    assert all(blank_code(u) for u in (0x20, 0x200B, 0x034F, 0xFEFF, 0x00AD))
    assert not any(blank_code(ord(c)) for c in "·.−×1aλ")


def test_a_rule_stepping_once_is_one_bar_but_a_grid_line_or_a_curve_stays_in_pieces():
    step = [(0, {"r": [211.4, 572.4, 218.1, 572.8]}), (1, {"r": [218.1, 573.4, 219.9, 573.8]})]   # (R_f's bar, Word's)
    assert [ids for ids, _ in maths.stepped(step)] == [[0, 1]]
    grid = [(k, {"r": [50.0 + 5 * k, 300.0, 55.0 + 5 * k, 300.2]}) for k in range(20)]       # (squares end to end)
    assert all(len(ids) == 1 for ids, _ in maths.stepped(grid))
    curve = [(k, {"r": [80.0 + 0.4 * k, 200.0 - 0.15 * k, 80.4 + 0.4 * k, 200.1 - 0.15 * k]}) for k in range(30)]
    assert all(len(ids) == 1 for ids, _ in maths.stepped(curve))


def test_a_lone_bracket_with_its_limits_after_it_is_sized_by_the_bracket():
    up = "TimesNewRoman"
    close = {**g("]", 458.9, 194.4, 12.46, up, w=4.2), "bb": [458.9, 187.2, 463.1, 199.7]}
    t, z = g("t", 463.1, 191.2, 7.26, up, True, w=2.0), g("0", 463.2, 199.6, 7.26, up, w=3.7)
    assert maths.sized([close, t, z]) == [close, t, z]                     # (an evaluation's "]₀ᵗ")
    o, c = g("(", 100.0, 120.0, 10.9, up, w=3.6), g(")", 125.0, 120.0, 10.9, up, w=3.6)
    inner = word("3x", 104.0, y=120.0, sz=8.3, f=up)
    assert maths.sized([o] + inner + [c]) == inner                         # (brackets scaled round "(3x)")


def test_limits_beside_an_integral_are_its_scripts_and_the_next_lines_limit_is_not_its():
    sym = "SymbolMT"
    op = {**g("∫", 193.1, 445.0, 18.0, sym, w=4.9), "bb": [193.1, 429.7, 198.0, 447.7]}
    beside = [{**g("π", 200.2, 427.0, 8.0, sym, w=4.4), "bb": [200.2, 420.9, 204.6, 428.9]}]
    assert maths.limits_of(op, [op] + beside, [])[-1] == ([], [])          # (π/2 across its top, at its right)
    op2 = {**g("∫", 63.6, 300.0, 18.51, sym, w=5.1), "bb": [63.6, 284.1, 68.7, 302.6]}
    zero = {**g("0", 64.1, 308.0, 7.52, w=3.9), "bb": [64.1, 302.2, 68.0, 309.7]}
    pi = {**g("π", 65.3, 318.0, 6.98, sym, w=4.2), "bb": [65.3, 312.7, 69.5, 319.7]}
    eight = {**g("8", 65.6, 328.0, 6.98, w=3.7), "bb": [65.6, 322.6, 69.3, 329.5]}
    under, bars = maths.limits_of(op2, [op2, zero, pi, eight], [(0, _bar(65.0, 69.6, 321.2))])[1]
    assert under == [zero] and bars == []                                  # (the π/8 under it is the next ∫'s)


def test_scripts_either_side_of_a_base_on_one_baseline_find_their_own_bases():
    it, up = "TimesNewRomanPS-ItalicMT", "TrebuchetMS"
    bullet, one = g("•", 324.5, 99.1, 9.7, up, w=5.1), g("1", 329.5, 94.2, 6.9, up, w=3.6)
    ar, two = word("ar", 340.5, y=99.08, sz=12.0, f=it, i=True), g("2", 352.1, 94.18, 7.31, up, w=3.8)
    (ln,) = lines.lines([bullet, one] + ar + [two])
    assert [h["c"] for h in ln] == ["•", "1", "a", "r", "2"] and [h["lv"] for h in ln] == [0, 1, 0, 0, 1]


def test_a_full_size_relation_set_low_is_on_the_baseline_and_a_vectors_arrow_is_over_its_letters():
    it, sym = "TimesNewRomanPS-ItalicMT", "SymbolMT"
    glyphs = [g("f", 222.8, 361.4, 10.39, it, True, w=2.9)] + word("obs", 226.3, y=363.98, sz=6.64, f=it, i=True) + \
        [g("=", 237.7, 364.22, 10.34, sym, w=5.8)]
    assert _latex(glyphs)[1] == [r"f_{\mathit{obs}}="]
    arrow = {**g("→", 308.2, 92.0, 14.94, "RO_MathPhys_EBase", w=14.8), "bb": [308.2, 81.8, 323.0, 96.8]}
    a, c = g("A", 308.2, 102.2, 12.0, it, True, w=7.4), g("C", 315.0, 102.2, 12.0, it, True, w=8.0)
    assert maths.over_arrows([arrow, a, c]) == [([arrow], [a, c])]
    assert maths.over_arrows([arrow] + word("we", 308.2, y=102.2, sz=12.0)) == []    # (words of the next line)


def test_the_fewest_fixed_spaces_that_fit_a_gap():
    spaces = {" ": 1 / 6, " ": 1 / 8, " ": 1 / 24}
    assert runs._spaces_for(1 / 6 + 0.001, spaces) == " "          # one sixth, not four hair spaces
    assert runs._spaces_for(0.143, spaces) == " "                   # "Ni²⁺ (aq)": a thin space
    assert runs._spaces_for(0.6, spaces) is None or len(runs._spaces_for(0.6, spaces)) <= 5


def test_a_numerators_rows_stop_at_a_line_of_working_over_it():
    row = lambda y, sz=12.0: [{"c": "x", "sz": sz, "y": y, "bb": [0, y - 9, 6, y + 3]}]
    rows = {409.0: row(409.0), 398.4: row(398.4), 381.8: row(381.8)}   # old AH 2010 Q12: "p − 2q" under "q" under "p"
    assert maths.joined_rows(rows, 409.0, lambda lo, hi: False) == {409.0}
    assert maths.joined_rows(rows, 409.0, lambda lo, hi: lo < 386.3 < hi) == {409.0}      # (a bar above q: not between)
    nested = {366.0: row(366.0), 356.7: row(356.7), 349.2: row(349.2)}  # 2024 AH Q6: "2/t · t − …" over t²
    bar = lambda lo, hi: lo < 353.6 < hi
    assert maths.joined_rows(nested, 366.0, bar) == {366.0, 356.7, 349.2}
    scripts = {100.0: row(100.0), 95.5: row(95.5, 7.0)}                 # an exponent's row, 0.38 em up
    assert maths.joined_rows(scripts, 100.0, lambda lo, hi: False) == {100.0, 95.5}
