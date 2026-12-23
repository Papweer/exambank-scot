"""Gemini Decision 2's asks and answers for relationships (tools/decision.py), with no request sent."""
import pytest
import classify, decision, decision_eval, decision_prompt

QID = "modern_2024_p1_q1"


@pytest.fixture
def physics(monkeypatch):
    monkeypatch.setattr(decision, "_by_id", lambda: {QID: {"id": QID}})
    monkeypatch.setattr(classify, "units", lambda e: [("a", 1), ("b", 3)])
    monkeypatch.setattr(classify, "context_unit", lambda e: (None, None))
    return decision_prompt.assemble_prompt()


def _first_answers(labels, qs, rel):
    out = {}
    for k, q in qs.items():
        if q["type"] == "choice":
            first = next(iter(q["criteria"]))
            out[k] = {"choice": first, "probabilities": {first: 0.99}}
        else:
            out[k] = {"noul": rel[labels[int(k[1])]] if k.endswith("_rel") else 0.01}
    return out


def test_relationships_are_asked_one_by_one_only_of_a_part_that_uses_any(physics):
    codes = decision_prompt.relationship_codes(physics)
    assert "V=IR" in codes and len(codes) == len(set(codes)) and "[]" not in codes
    labels, qs, keys = decision.questions(physics, QID, {})
    ans = decision.answer(labels, keys, _first_answers(labels, qs, {"a": 0.02, "b": 0.97}))
    a, b = ans["parts"]
    assert (a["relationships"], "relationships" in b) == ([], False)
    assert [decision._needs_pass2(p) for p in (a, b)] == [None, ("b", None, True)]

    more, keys = decision.secondary_questions(physics, QID, [("b", None, True)])
    assert sorted(code for _, _, code in keys.values()) == sorted(codes)
    decision.merge_pass2(ans, keys, {k: {"noul": 0.9 if keys[k][2] in ("V=IR", "P=IV") else 0.1} for k in more})
    assert set(b["relationships"]) == {"V=IR", "P=IV"} and decision._needs_pass2(b) is None
    assert b["topics"] == [b["topic"]]                         # (its topics were not in doubt: left as they were)
    assert set(decision_eval.proposed_part(b)["relationships"]) == {"V=IR", "P=IV"}


def test_a_course_with_no_relationships_is_asked_none(physics, monkeypatch):
    prompt = physics.replace("\nRELATIONSHIPS\n", "\nNOTHING\n")
    _, qs, _ = decision.questions(prompt, QID, {})
    assert not any(k.endswith("_rel") for k in qs)


def test_a_question_with_too_many_asks_is_split_by_its_parts(physics, monkeypatch):
    monkeypatch.setattr(decision, "MOST_ASKED", 40)
    check = [("a", None, True), ("b", None, True)]
    assert decision._split(physics, QID, check) == [check[:1], check[1:]]


def test_a_label_list_in_another_order_is_no_change():
    assert decision_eval.same_label(["V=IR", "P=IV"], ["P=IV", "V=IR"]) and not decision_eval.same_label(["V=IR"], [])
    assert decision_eval.same_label("recall", "recall") and not decision_eval.same_label(None, "recall")
