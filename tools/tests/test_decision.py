"""Gemini Decision 2's asks, answers, escalation and apply rules (tools/decision.py), with no request sent."""
from argparse import Namespace
import json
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


def test_a_batch_names_each_question_by_its_paper(physics, monkeypatch):
    monkeypatch.setattr(decision, "_decision_text", lambda entry, q, seen=None: q["source"]["label"])
    name = decision._load_q(QID)["source"]["label"]
    _, qs, _ = decision.questions(physics, QID, {}, "q7_")
    assert all(f"{name}, part (" in q["instructions"] for q in qs.values())
    text = decision._wrap_batch(physics, [(QID, "q1_", qs), (QID, "q2_", {})])["input"]
    assert f'such as "{name}"' in text and "ITEM" not in text


def test_a_course_with_no_relationships_is_asked_none(physics, monkeypatch):
    prompt = physics.replace("\nRELATIONSHIPS\n", "\nNOTHING\n")
    _, qs, _ = decision.questions(prompt, QID, {})
    assert not any(k.endswith("_rel") for k in qs)


def test_a_question_with_too_many_asks_is_split_by_its_parts(physics, monkeypatch):
    monkeypatch.setattr(decision, "MOST_ASKED", 40)
    check = [("a", None, True), ("b", None, True)]
    assert decision._split(physics, QID, check) == [check[:1], check[1:]]


def test_a_question_under_one_unit_is_offered_only_its_topics(physics, monkeypatch):
    monkeypatch.setattr(classify, "context_unit", lambda e: ("Electricity", "ELEC"))
    _, qs, _ = decision.questions(physics, QID, {})
    assert {t.split(".")[0] for t in qs["p0_topic"]["criteria"]} - {"OFF"} == {"ELEC", "SKILLS"}
    more, keys = decision.secondary_questions(physics, QID, [("a", "ELEC.emf", False)])
    assert {t.split(".")[0] for _, _, t in keys.values()} - {"OFF"} == {"ELEC"} and "ELEC.emf" not in {k[2] for k in keys.values()}
    assert all("main topic `ELEC.emf`" in q["instructions"] for q in more.values())


def test_a_unit_with_one_topic_gives_it_without_asking(physics, monkeypatch):
    monkeypatch.setattr(decision, "_topics", lambda prompt, entry: {"SRCDEM.sources": "Democracy source question"})
    labels, qs, keys = decision.questions(physics, QID, {})
    assert "p0_topic" not in qs and all(len(q["criteria"]) > 1 for q in qs.values() if q["type"] == "choice")
    a = decision.answer(labels, keys, _first_answers(labels, qs, {"a": 0.02, "b": 0.02}))["parts"][0]
    assert (a["topic"], a["topics"], a["topic_probs"]) == ("SRCDEM.sources", ["SRCDEM.sources"], {"SRCDEM.sources": 1.0})
    assert decision._needs_pass2(a) is None


def test_an_alternative_is_not_asked_whether_it_depends_on_the_other(physics, monkeypatch):
    labels = ["A.i", "A.ii", "B.i", "B.ii"]
    entry = {"id": QID, "parts": [{"label": l, "parent": None, "marks": 2} for l in labels]}
    monkeypatch.setattr(decision, "_by_id", lambda: {QID: entry})
    monkeypatch.setattr(classify, "units", lambda e: [(l, 2) for l in labels])
    _, _, keys = decision.questions(physics, QID, {})
    assert [(l, o) for l, f, o in keys.values() if f == "depends_on"] == [("A.ii", "A.i"), ("B.ii", "B.i")]


def test_material_is_asked_only_of_a_question_that_has_some(physics, monkeypatch):
    monkeypatch.setattr(classify, "MATERIALS", True)
    for pieces, asked in (({"stem": {}}, False), ({"stem": {}, "source:case": {}}, True)):
        monkeypatch.setattr(decision, "_load_q", lambda qid: {"pieces": pieces})
        _, qs, _ = decision.questions(physics, QID, {})
        assert ("p0_material" in qs) == asked


def test_a_code_with_no_formula_of_its_own_shows_the_printed_one(monkeypatch):
    listed = "Notes on `sine-rule`, kept.\n\nTriangles: `sine-rule`, `A=πr²`, `cosine-rule` (either form), `moments`"
    monkeypatch.setattr(classify, "section", lambda text, heading: listed)
    monkeypatch.setattr(decision_prompt.taxonomy, "relationships", lambda: {
        "sine-rule": {"tex": "a/b"}, "A=πr²": {"tex": "c"}, "cosine-rule": {"tex": "d"}, "moments": {"text": "Moments balance"}})
    assert decision_prompt._relationships().endswith(
        "Notes on `sine-rule`, kept.\n\nTriangles: `sine-rule` ($a/b$), `A=πr²`, `cosine-rule` (either form), `moments` (Moments balance)")


def test_a_tick_box_question_has_its_options_lettered():
    text = lambda y, s: {"t": "text", "x": 55, "y": y, "paras": [{"runs": [{"s": s}]}]}
    box = lambda y: {"t": "group", "role": "figure", "x": 20.6, "y": y, "w": 24, "h": 24, "children": []}
    tick = lambda key, y: {"key": key, "at": [21.6, y + 1, 22, 22], "box": [21.6, y + 1, 90, 22]}
    piece = {"ticks": [tick("A", 25), tick("B", 56)], "objects": [text(0, "Which?"), box(25), text(31, "ISO"), box(56), text(61, "EV")]}
    assert classify.tick_lines(piece) == ["Which?", "A ISO", "B EV"]


def test_a_label_list_in_another_order_is_no_change():
    assert decision_eval.same_label(["V=IR", "P=IV"], ["P=IV", "V=IR"]) and not decision_eval.same_label(["V=IR"], [])
    assert decision_eval.same_label("recall", "recall") and not decision_eval.same_label(None, "recall")


def _setup_challenging_fixture(tmp_path, monkeypatch):
    cdir = tmp_path / "classification"
    ddir = cdir / "decision"
    ddir.mkdir(parents=True)
    paper = [{
        "part": 1, "q": 1, "on_course": "yes",
        "parts": [
            {"label": "a", "marks": 1, "topic": "ODU.motion", "kind": "recall", "challenging": True,
             "fixed": ["challenging", "topic"]},
            {"label": "b", "marks": 2, "topic": "ODU.forces", "kind": "calculation", "challenging": False},
            {"label": "c", "marks": 2, "topic": "ODU.motion", "kind": "calculation"},
        ],
    }]
    (cdir / "modern_2024_paper.json").write_text(json.dumps(paper))
    runs = {
        "parts": {
            f"{QID}:a": {"topic": "ODU.motion", "challenging": True, "challenging_why": "earlier"},
            f"{QID}:b": {"topic": "ODU.forces", "challenging": False, "challenging_p": 0.12},
        },
        "runs": [],
    }
    (cdir / "runs.json").write_text(json.dumps(runs))
    answers = {
        QID: {
            "prompt": "abc",
            "answer": {
                "on_course": "yes",
                "parts": [
                    {"label": "a", "topic": "ODU.forces", "topic_probs": {"ODU.forces": 0.95},
                     "topics": ["ODU.forces"], "kind": "recall", "kind_probs": {"recall": 0.99},
                     "depends_on": [], "challenging": False, "challenging_p": 0.04},
                    {"label": "b", "topic": "ODU.forces", "topic_probs": {"ODU.forces": 0.98},
                     "topics": ["ODU.forces"], "kind": "explain", "kind_probs": {"explain": 0.96},
                     "depends_on": [], "challenging": True, "challenging_p": 0.92},
                    {"label": "c", "topic": "ODU.motion", "topic_probs": {"ODU.motion": 0.99},
                     "topics": ["ODU.motion"], "kind": "calculation", "kind_probs": {"calculation": 0.99},
                     "depends_on": [], "challenging": False, "challenging_p": 0.35},
                ],
            },
        },
    }
    (ddir / "v1.json").write_text(json.dumps(answers))
    monkeypatch.setattr(decision_eval, "CLASSIFICATION_DIR", str(cdir))
    monkeypatch.setattr(decision_eval, "OUT", str(ddir))
    monkeypatch.setattr(decision_eval, "catalogue", lambda: [{"id": QID}])
    monkeypatch.setattr(classify, "UNLABELLED", set())
    return cdir, ddir


def test_apply_keeps_existing_challenging_and_labels_new_parts(tmp_path, monkeypatch, capsys):
    cdir, _ = _setup_challenging_fixture(tmp_path, monkeypatch)

    decision_eval.diff_and_apply("v1", "gemini-decision-2", write=False, thr=0.30)
    dry = capsys.readouterr().out
    assert "challenging=1" in dry and "kind=1" in dry
    assert "kept by fixed: topic=1" in dry and "challenging" not in dry.split("kept by fixed:")[1]

    decision_eval.diff_and_apply("v1", "gemini-decision-2", write=True, thr=0.30)
    parts = {p["label"]: p for p in json.loads((cdir / "modern_2024_paper.json").read_text())[0]["parts"]}
    assert parts["a"]["challenging"] is True and parts["a"]["topic"] == "ODU.motion"
    assert parts["b"]["challenging"] is False and parts["b"]["kind"] == "explain"
    assert parts["c"]["challenging"] is True

    runs_parts = json.loads((cdir / "runs.json").read_text())["parts"]
    assert runs_parts[f"{QID}:a"]["challenging"] is True and "challenging_p" not in runs_parts[f"{QID}:a"]
    assert runs_parts[f"{QID}:b"]["challenging"] is False and runs_parts[f"{QID}:b"]["challenging_p"] == 0.12
    assert runs_parts[f"{QID}:c"]["challenging"] is True and runs_parts[f"{QID}:c"]["challenging_p"] == 0.35


def test_a_choice_wins_over_decision_and_over_fixed(tmp_path, monkeypatch):
    cdir, ddir = _setup_challenging_fixture(tmp_path, monkeypatch)
    choices = ddir / "v1-choices.json"
    choices.write_text(json.dumps({f"{QID}:a": {"topic": "OFF.old"}, f"{QID}:b": {"kind": "calculation"},
                                   f"{QID}:c": {"kind": "calculation"}}))
    decision_eval.diff_and_apply("v1", "gemini-decision-2", write=True)
    entry = json.loads((cdir / "modern_2024_paper.json").read_text())[0]
    parts = {p["label"]: p for p in entry["parts"]}
    assert parts["a"]["topic"] == "OFF.old" and entry["on_course"] == "partial"
    assert parts["b"]["kind"] == "calculation" and parts["b"]["fixed"] == ["kind"]
    assert "fixed" not in parts["c"]
    assert json.loads((cdir / "runs.json").read_text())["parts"][f"{QID}:b"]["kind"] == "explain"

    choices.write_text(json.dumps({f"{QID}:z": {"kind": "recall"}}))
    with pytest.raises(SystemExit):
        decision_eval.diff_and_apply("v1", "gemini-decision-2")


def test_escalate_ignores_challenging_conflicts(tmp_path, monkeypatch):
    _, ddir = _setup_challenging_fixture(tmp_path, monkeypatch)
    out = ddir / "v1-escalate.json"
    decision_eval.escalate(Namespace(name="v1", out=str(out)))
    items = json.loads(out.read_text())
    assert [(c["part"], c["field"]) for c in items["fixed_conflict"]] == [(f"{QID}:a", "topic")]


def test_the_section_is_named_only_where_the_instructions_go_by_it(physics, monkeypatch):
    entry = {"id": QID, "part": 1, "q": 1, "source": {"paper": "modern_2024_paper"}}
    monkeypatch.setattr(decision, "_by_id", lambda: {QID: entry})
    monkeypatch.setattr(decision, "_load_q", lambda qid: {})
    monkeypatch.setattr(decision, "_decision_text", lambda *a: "Higher 2024 Q1:written, 4 marks\n\nQUESTION")
    monkeypatch.setattr(decision, "load_paper_index", lambda key: {"questions": [{"part": 1, "q": 1, "section": 2}]})
    monkeypatch.setattr(decision, "series", lambda paper: {"sections": ["development", "social"]})
    real = decision.taxonomy.load()
    monkeypatch.setattr(decision.taxonomy, "load", lambda: {**real, "units": {"DEVELOP": "Human development", "SOCIAL": "Social influences"}})
    assert "Section:" not in decision._wrap_batch(physics, [(QID, "", {})])["input"]
    text = decision._wrap_batch(physics + "\nThe `Section` line names its section.\n", [(QID, "", {})])["input"]
    assert "4 marks\nSection: Social influences (SOCIAL)\n\nQUESTION" in text
