"""The review list's marks (converter/review.py): where each reason a side is still to look at is drawn."""
from converter import review

STYLE = {"size": 11.0, "lf": 1.2, "ps": 5.65, "sup": {"size": 0.6664, "up": 0.4}, "sub": {"size": 0.6664, "down": 0.25}}


def _question():
    text = {"t": "text", "id": "o1", "x": 10.0, "y": 20.0, "w": 300.0,
            "paras": [{"runs": [{"s": "first line"}, {"br": 1}, {"s": "second line"}]}]}
    figure = {"t": "group", "id": "o2", "x": 5.0, "y": 50.0, "w": 100.0, "h": 40.0, "role": "figure", "children": []}
    return {"pieces": {"stem": {"w": 400.0, "h": 100.0, "objects": [text, figure]}}, "style": STYLE, "maths": {}}


def test_a_line_is_found_by_its_text_each_mark_on_a_line_of_its_own():
    at = review._Places(_question(), "paper")
    (second,), (first,) = at.line("stem", "second line", "-"), at.line("stem", "first line", "-")
    assert first["box"][0] == second["box"][0] == 10.0 and first["box"][3] < second["box"][1] + 1
    (whole,) = at.line("stem", "second", "-")             # (its line marked already: the text it falls in)
    assert whole["box"][1] == first["box"][1] and whole["box"][3] == second["box"][3]


def test_an_object_is_found_by_its_id_in_whichever_piece_has_it():
    assert review._Places(_question(), "paper").object(None, "o2", "far") == \
        [{"piece": "stem", "box": [5.0, 50.0, 105.0, 90.0], "title": "far"}]


def test_a_layout_lines_difference_in_words():
    assert review._off({"dx": 0.0, "dy": -0.6, "dw": 0.99}) == \
        "layout check: this line is drawn 0.6 pt higher than printed, 0.99 pt wider than printed"
