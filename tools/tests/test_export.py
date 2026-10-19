"""The development export's text overrides (converter/export.py): words a printed paper lost, put back by hand."""
from converter import export

TEXT = {"t": "text", "id": "o1", "x": 4.2, "y": 2.0, "w": 184.0,
        "paras": [{"runs": [{"s": "Award this mark"}, {"lb": 1}, {"s": "also if the candidate merely restates"}]}]}
MS = {"marks": "3", "w": 425.0, "h": 70.0, "objects": [
    {"t": "table", "id": "o2", "x": 0.0, "y": 0.0, "w": 425.0, "cols": [192.0, 40.0, 193.0], "rows": [60.0],
     "cells": [{"r": 0, "c": 0, "children": [TEXT]}]},
    {"t": "text", "id": "o3", "x": 4.2, "y": 62.0, "w": 400.0, "paras": [{"runs": [{"s": "Notes:"}]}]},
    {"t": "shape", "id": "o4", "k": "line", "x": 425.0, "y": 0.0, "w": 0.0, "h": 70.0, "stroke": 0.5}]}
FIX = {"q1": [{"piece": "ms.q", "after": "merely restates", "runs": [{"lb": 1}, {"s": "the physics given in the question"}], "why": "-"}]}


def _runs(q):
    return q["ms"]["q"]["objects"][0]["cells"][0]["children"][0]["paras"][0]["runs"]


def test_the_words_go_in_after_the_run_they_follow_once_however_often_it_runs():
    q = {"id": "q1", "pieces": {}, "ms": {"q": MS}}
    q = export.fixed(export._public(q), FIX)
    assert _runs(q)[-3:] == [{"s": "also if the candidate merely restates"}, {"lb": 1}, {"s": "the physics given in the question"}]
    ms, line = q["ms"]["q"], 1.2 * 11.0                    # (a line more: its cell's row a line taller, what is under
    assert ms["h"] == 70.0 + line and ms["objects"][0]["rows"] == [60.0 + line]   # it moved down, a rule across it run on)
    assert ms["objects"][1]["y"] == round(62.0 + line, 2) and ms["objects"][2]["h"] == round(70.0 + line, 2)
    again = export.fixed(q, FIX)
    assert _runs(again) == _runs(q) and again["ms"]["q"]["h"] == 70.0 + line
    assert len(TEXT["paras"][0]["runs"]) == 3              # (the assembled question's own left as it was)


def test_an_override_whose_words_are_gone_is_said_not_applied(capsys):
    q = {"id": "q1", "pieces": {}, "ms": {"q": MS}}
    out = export.fixed(export._public(q), {"q1": [{**FIX["q1"][0], "after": "states the obvious"}]})
    assert len(_runs(out)) == 3 and "found 0 times" in capsys.readouterr().out
