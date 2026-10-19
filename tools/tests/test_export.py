"""The development export's text overrides (converter/export.py): words a printed paper lost, put back by hand."""
from converter import export

ROW = {"row": {"marks": "3", "cols": [], "body": {"w": 425.0, "h": 60.0, "rules": [[192.0, 0.0, 60.0], [232.0, 0.0, 30.0]], "objects": [
    {"t": "text", "id": "o1", "x": 4.2, "y": 0.0, "w": 184.0, "paras": [{"runs": [{"s": "Award this mark"}, {"lb": 1}, {"s": "also if the candidate merely restates"}]}]}]}}}
FIX = {"q1": [{"piece": "ms.q", "after": "merely restates", "runs": [{"lb": 1}, {"s": "the physics given in the question"}], "why": "-"}]}


def _runs(q):
    return q["ms"]["q"]["row"]["body"]["objects"][0]["paras"][0]["runs"]


def test_the_words_go_in_after_the_run_they_follow_once_however_often_it_runs():
    q = {"id": "q1", "pieces": {}, "ms": {"q": ROW}}
    q = export.fixed(export._public(q), FIX)
    assert _runs(q)[-3:] == [{"s": "also if the candidate merely restates"}, {"lb": 1}, {"s": "the physics given in the question"}]
    assert q["ms"]["q"]["row"]["body"]["h"] == 60.0 + 1.2 * 11.0   # (a line more: the row a line taller, a rule to its foot
    assert q["ms"]["q"]["row"]["body"]["rules"] == [[192.0, 0.0, 73.2], [232.0, 0.0, 30.0]]   #  still to its foot)
    again = export.fixed(q, FIX)
    assert _runs(again) == _runs(q) and again["ms"]["q"]["row"]["body"]["h"] == 60.0 + 1.2 * 11.0
    assert len(ROW["row"]["body"]["objects"][0]["paras"][0]["runs"]) == 3   # (the assembled question's own left as it was)


def test_an_override_whose_words_are_gone_is_said_not_applied(capsys):
    q = {"id": "q1", "pieces": {}, "ms": {"q": ROW}}
    out = export.fixed(export._public(q), {"q1": [{**FIX["q1"][0], "after": "states the obvious"}]})
    assert len(_runs(out)) == 3 and "found 0 times" in capsys.readouterr().out
