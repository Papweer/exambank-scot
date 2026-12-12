"""The classification's data tools, on fixture JSON where they write: the answer's form a course is asked for, what merge keeps (a maintainer's fixed fields,
the labels a course leaves out) and challenging --apply sets; the course reports' bands and the item statistics as read; and the catalogue and
taxonomy as Python builds them against the site export's (pipeline/tools/export-site.ts), which keeps the same logic
in TypeScript (the classification runs before the export, so each keeps its own, and this test keeps them one)."""
import argparse, json, os, subprocess, sys
import pytest
import classify, itemstats, reports
from common import ROOT

PY = sys.executable
NODE_COURSES = ["n5-physics", "ah-biology", "higher-history"]   # (merged copies, relationships; left-out questions and parts)


def _paper(tmp_path, entries):
    d = tmp_path / "classification"
    d.mkdir(exist_ok=True)
    (d / "modern_2024_paper.json").write_text(json.dumps(entries))
    return d


def test_merge_keeps_the_fixed_fields_and_drops_what_the_course_leaves_out(tmp_path, monkeypatch):
    d = _paper(tmp_path, [{"part": 1, "q": 1, "type": "written", "marks": 3, "fixed": ["marks"], "parts": [
        {"label": "a", "marks": 1, "topic": "OLD", "fixed": ["topic"]},
        {"label": "b", "marks": 2, "routine": True, "sure": True, "why": "", "fixed": ["routine"]}]}])
    answers = {"modern_2024_p1_q1": {"on_course": True, "marks": 9},
               "modern_2024_p1_q1:a": {"topic": "NEW", "kind": "calc", "challenging": False},
               "modern_2024_p1_q1:b": {"topic": "T2", "kind": "explain", "challenging": True}}
    monkeypatch.setattr(classify, "CLASSIFICATION_DIR", str(d))
    monkeypatch.setattr(classify, "COURSE_DIR", str(tmp_path))
    monkeypatch.setattr(classify, "store", lambda: {"parts": answers, "runs": []})
    monkeypatch.setattr(classify, "catalogue", lambda: [{"id": "modern_2024_p1_q1"}])
    monkeypatch.setattr(classify, "DROPPED", {"routine", "sure", "why"})
    monkeypatch.setattr(classify, "LABELS", ["topic", "kind", "challenging"])
    classify.merge()
    e = json.loads((d / "modern_2024_paper.json").read_text())[0]
    assert (e["marks"], e["on_course"]) == (3, True)  # (marks fixed by hand: kept)
    a, b = e["parts"]
    assert (a["topic"], a["kind"], a["challenging"]) == ("OLD", "calc", False)   # (topic fixed)
    assert (b["topic"], b["challenging"], "routine" in b, "fixed" in b) == ("T2", True, False, False)   # (routine left out,
                                                                                                    #  its fixed with it)


def test_merge_lists_a_skills_topic_among_its_parts_skills(tmp_path, monkeypatch):
    d = _paper(tmp_path, [{"part": 1, "q": 1, "type": "written", "marks": 2, "parts": [
        {"label": "a", "marks": 1}, {"label": "b", "marks": 1}]}])
    (tmp_path / "review.json").write_text("{}")
    answers = {"modern_2024_p1_q1": {"on_course": "yes"},
               "modern_2024_p1_q1:a": {"topic": "SKILLS.data", "skills": []},
               "modern_2024_p1_q1:b": {"topic": "SKILLS.numeracy", "skills": ["SKILLS.data"]}}
    monkeypatch.setattr(classify, "CLASSIFICATION_DIR", str(d))
    monkeypatch.setattr(classify, "COURSE_DIR", str(tmp_path))
    monkeypatch.setattr(classify, "store", lambda: {"parts": answers, "runs": []})
    monkeypatch.setattr(classify, "catalogue", lambda: [{"id": "modern_2024_p1_q1"}])
    monkeypatch.setattr(classify, "LABELS", ["topic", "skills"])
    classify.merge()
    a, b = json.loads((d / "modern_2024_paper.json").read_text())[0]["parts"]
    assert (a["skills"], b["skills"]) == (["SKILLS.data"], ["SKILLS.numeracy", "SKILLS.data"])   # (its skill as its topic too)


def test_a_field_asked_alone_is_merged_alone_and_touches_no_earlier_label(tmp_path, monkeypatch):
    d = _paper(tmp_path, [{"part": 1, "q": 1, "type": "written", "marks": 3, "parts": [
        {"label": "a", "marks": 1, "topic": "HAND", "fixed": ["topic"]},
        {"label": "b", "marks": 2, "topic": "MODEL", "material": "context", "fixed": ["material"]},
        {"label": "c", "marks": 1, "topic": "NEVER_ASKED"}]}])
    (tmp_path / "review.json").write_text("{}")
    st = {"parts": {"modern_2024_p1_q1:a": {"topic": "MODEL"}, "modern_2024_p1_q1:b": {"topic": "MODEL"}}, "runs": [],
          "only": {"material": {"modern_2024_p1_q1:a": {"material": "helps"}, "modern_2024_p1_q1:b": {"material": "uses"},
                                "modern_2024_p1_q1:c": {"material": "uses"}}}}
    monkeypatch.setattr(classify, "CLASSIFICATION_DIR", str(d))
    monkeypatch.setattr(classify, "COURSE_DIR", str(tmp_path))
    monkeypatch.setattr(classify, "store", lambda: st)
    monkeypatch.setattr(classify, "catalogue", lambda: [{"id": "modern_2024_p1_q1"}])
    monkeypatch.setattr(classify, "LABELS", ["topic", "material"])   # (as on a course with `materials`: its earlier answers have none)
    classify.merge()
    a, b, c = json.loads((d / "modern_2024_paper.json").read_text())[0]["parts"]
    assert (a["topic"], a["material"]) == ("HAND", "helps")          # (a hand fix stays; the new field lands)
    assert (b["topic"], b["material"]) == ("MODEL", "context")        # (the field fixed by hand stays)
    assert (c["topic"], c["material"]) == ("NEVER_ASKED", "uses")    # (a part labelled by hand, no model answer, takes it)


def test_the_new_fields_are_asked_only_of_the_courses_that_have_them(monkeypatch):
    monkeypatch.setattr(classify, "vocabulary", lambda: (["T"], ["k"], []))
    assert "material" not in json.dumps(classify.schema()) and "dated" not in json.dumps(classify.schema())
    monkeypatch.setattr(classify, "MATERIALS", True)
    monkeypatch.setattr(classify, "DATES", True)
    s = classify.schema()
    assert s["properties"]["parts"]["items"]["properties"]["material"]["enum"] == ["uses", "helps", "context", "none"]
    assert {"dated", "dated_note"} <= set(s["required"])


def test_challenging_apply_sets_what_the_reports_settle_and_leaves_the_doubtful(tmp_path, monkeypatch, capsys):
    d = _paper(tmp_path, [{"part": 1, "q": 1, "type": "written", "marks": 3, "parts": [
        {"label": "a", "marks": 1, "challenging": False}, {"label": "b", "marks": 2, "challenging": False},
        {"label": "c", "marks": 1, "challenging": True}]}])
    monkeypatch.setattr(classify, "CLASSIFICATION_DIR", str(d))
    monkeypatch.setattr(classify, "COURSE_DIR", str(tmp_path))
    monkeypatch.setattr(classify, "UNLABELLED", set())
    monkeypatch.setattr(classify, "item_stats", lambda: {})
    monkeypatch.setattr(classify, "reports_say", lambda: {"modern_2024_p1_q1:a": (True, ""), "modern_2024_p1_q1:b": (True, "its years split"),
                                                          "modern_2024_p1_q1:c": (True, "")})
    classify.challenging(argparse.Namespace(set=None, keep=None, apply=True, stats=False))
    a, b, c = json.loads((d / "modern_2024_paper.json").read_text())[0]["parts"]
    assert (a["challenging"], a["fixed"]) == (True, ["challenging"])
    assert (b["challenging"], "fixed" in b) == (False, False)   # (doubtful: listed to decide, never set)
    assert "fixed" not in c                                      # (agrees: untouched)
    assert "1/3 agree" in capsys.readouterr().out


@pytest.mark.parametrize("comment, band, how", [
    ("Most candidates were able to calculate the current.", "most", "word"),
    ("Many candidates could not explain why the reading fell.", "some", "turned"),
    ("Many could sketch the graph, although only some correctly drew the line.", "some", "later"),
    ("Many candidates identified the force. However, many could not explain its effect.", "some", "later"),
    ("Candidates did well in this question.", "most", "well"),
    ("Candidates had difficulty with this question.", "a few", "hard"),
    ("This question was about forces.", None, None),
])
def test_the_course_reports_band(comment, band, how):
    assert reports.read_band(comment) == (band, how)


def test_the_item_statistics_as_printed():
    mc = "Question Key A B C D Missing Invalid 1 B 10 70.5 15 4.5 0 0 2 D 5 5 20 70 0 0".split()
    assert itemstats.multiple_choice(mc) == {1: 70.5, 2: 70.0}
    marks = "Item Max Average % Q1ai 2 1.3 65.1% Q4 3 2.1 70% Q7aiiAI 1 0.4 40%".split()
    assert itemstats.marks_data(marks) == {(1, "a.i"): 65.1, (4, "q"): 70.0, (7, "a.ii.A.I"): 40.0}


@pytest.fixture(scope="module")
def site_lists():
    out = subprocess.run(["node", os.path.join(ROOT, "tools", "tests", "site_lists.ts"), *NODE_COURSES], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def _python(course):
    code = ("import json, taxonomy; from common import catalogue; "
            "print(json.dumps({'taxonomy': taxonomy.load(), 'catalogue': [{'id': e['id'], 'also_in': len(e['also_in'])} for e in catalogue()]}))")
    out = subprocess.run([PY, "-c", code], capture_output=True, text=True, check=True, cwd=os.path.join(ROOT, "tools"),
                         env={**os.environ, "COURSE": course})
    return json.loads(out.stdout)


_LEFT_OUT = [p for p in ["site/fonts/metrics.json", *(f"courses/{c}/index" for c in NODE_COURSES)] if not os.path.exists(os.path.join(ROOT, p))]


@pytest.mark.skipif(bool(_LEFT_OUT), reason=f"needs {', '.join(_LEFT_OUT)}, which the public repository leaves out")
@pytest.mark.parametrize("course", NODE_COURSES)
def test_the_catalogue_and_taxonomy_are_the_site_exports(course, site_lists):
    py, ts = _python(course), site_lists[course]
    assert py["taxonomy"] == ts["taxonomy"]
    assert py["catalogue"] == ts["catalogue"]          # (the same questions, in the same order, the same copies merged)
