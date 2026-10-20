"""The maths fallback's bookkeeping (converter/maths_model.py), with the batches and the pages stubbed: no call is
made."""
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
    monkeypatch.setattr(maths_model, "recheck", lambda ids: None)
    sent = []                                             # (each batch's requests: their content)
    def answers(asks):
        sent.append(list(asks.values()))
        return {cid: (next(replies), {"input_tokens": 5}) for cid in asks}
    monkeypatch.setattr(maths_model, "_answers", answers)
    return store, item["key"], sent


def test_a_not_a_formula_answer_is_kept_and_settles_the_formula(monkeypatch):
    store, key, _ = _stub(monkeypatch, ["NOT A FORMULA: a table's headings"])
    assert maths_model.run(["q"]) == 0                    # nothing left failing
    assert store[key]["not_formula"] == "a table's headings" and store[key]["tex"] == ""


def test_a_failing_answer_is_kept_as_failing(monkeypatch):
    store, key, _ = _stub(monkeypatch, ["y"] * maths_model.TRIES)
    monkeypatch.setattr(maths_model, "verify", lambda tex, f: (False, "does not compile"))
    assert maths_model.run(["q"]) == 1
    assert store[key]["ok"] is False and store[key]["why"] == "does not compile"


def test_a_second_try_is_a_batch_of_the_answers_that_failed_with_their_reason(monkeypatch):
    store, key, sent = _stub(monkeypatch, ["y", "x"])
    monkeypatch.setattr(maths_model, "verify", lambda tex, f: (tex == "x", "" if tex == "x" else "glyphs differ"))
    assert maths_model.run(["q"]) == 0
    assert len(sent) == 2 and "Your last answer, y, failed: glyphs differ" in sent[1][0][1]["text"]
    assert store[key]["tex"] == "x" and store[key]["ok"]


def test_a_batch_left_by_a_stopped_run_is_collected_not_sent_again(monkeypatch, tmp_path):
    pending = tmp_path / "batch.json"
    pending.write_text('{"batch": "old"}')
    submitted = []
    monkeypatch.setattr(maths_model, "PENDING", str(pending))
    monkeypatch.setattr(maths_model.batches, "wait", lambda batch, seconds: {"id": batch})
    monkeypatch.setattr(maths_model.batches, "results", lambda b: {"a": ("x", {})} if b["id"] == "old" else {"b": ("y", {})})
    monkeypatch.setattr(maths_model.batches, "submit", lambda reqs: submitted.append([r["custom_id"] for r in reqs]) or "new")
    got = maths_model._answers({"a": [], "b": []})
    assert got == {"a": ("x", {}), "b": ("y", {})} and submitted == [["b"]] and not pending.exists()


def test_a_run_stopped_after_its_first_try_asks_the_second_by_the_same_request(monkeypatch):
    store, key, sent = _stub(monkeypatch, ["x"])
    item = {"key": key, "qid": "q", "src": "doc", "page": 1, "box": [0, 0, 10, 10], "tex": "x", "why": "looks",
            "text": "x", "tries": 1, "last": ("y", "glyphs differ")}
    monkeypatch.setattr(maths_model, "failing", lambda ids: [item])
    monkeypatch.setattr(maths_model, "verify", lambda tex, f: (True, None))
    asked = []
    real = maths_model._answers
    monkeypatch.setattr(maths_model, "_answers", lambda asks: asked.append(list(asks)) or real(asks))
    assert maths_model.run(["q"]) == 0
    import hashlib
    assert asked[0] == [hashlib.sha1(f"{key}|1".encode()).hexdigest()[:24]]     # (the second try's name)
    assert "Your last answer, y, failed: glyphs differ" in sent[0][0][1]["text"] and store[key]["tries"] == 2
