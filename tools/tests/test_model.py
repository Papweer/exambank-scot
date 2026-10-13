"""The maths fallback's bookkeeping (converter/maths_model.py), with the model and the pages stubbed: no call is made."""
from converter import maths_model


class _Pix:
    def tobytes(self, fmt):
        return b""


def _stub(monkeypatch, answers):
    store, item = {}, {"key": "doc:1:0,0,10,10", "qid": "q", "src": "doc", "page": 1, "box": [0, 0, 10, 10],
                       "tex": "x", "why": "glyphs left out", "text": "x"}
    replies = iter(answers)
    monkeypatch.setattr(maths_model, "_store", lambda: store)
    monkeypatch.setattr(maths_model, "_save", lambda s: None)
    monkeypatch.setattr(maths_model, "failing", lambda ids: [item])
    monkeypatch.setattr(maths_model, "_image", lambda *a, **k: _Pix())
    monkeypatch.setattr(maths_model, "_marks_of_pix", lambda pix: 1)
    monkeypatch.setattr(maths_model, "_call", lambda content: (next(replies), {"input_tokens": 5}))
    return store, item["key"]


def test_a_not_a_formula_answer_is_kept_and_settles_the_formula(monkeypatch):
    store, key = _stub(monkeypatch, ["NOT A FORMULA: a table's headings"])
    assert maths_model.run(["q"]) == 0                    # nothing left failing
    assert store[key]["not_formula"] == "a table's headings" and store[key]["tex"] == ""


def test_a_failing_answer_is_kept_as_failing(monkeypatch):
    store, key = _stub(monkeypatch, ["y"] * maths_model.TRIES)
    monkeypatch.setattr(maths_model, "verify", lambda tex, f, marks: (False, "does not compile"))
    assert maths_model.run(["q"]) == 1
    assert store[key]["ok"] is False and store[key]["why"] == "does not compile"
