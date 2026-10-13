"""The converter's command line (docs/converter_plan.md).

  python tools/convert.py [ids…] [--testset] [--sample] [--all] [--failed] [--stage S] [--force]
  --sample: every tenth question (the check for regressions before a full run: tools/regress.py)
  --failed: only the questions whose last saved report for that stage failed (rerun what failed, not everything)
  Progress (questions done, elapsed, about how long is left) goes to stderr and to courses/<course>/review/progress.txt:
      watch -n 5 cat courses/higher-physics/review/progress.txt
  --limit S: a run fails when one question takes longer than this (QUESTION_LIMIT s): a stuck question is a bug

Stages so far (milestone 1):
  names      build the course's glyph-name table (cached; --force rebuilds it)
  coverage   check that every glyph, drawing and picture of each question is furniture, a slot or in one piece
             (reports in courses/<course>/review/<id>.coverage.json)
  images     render each piece's original regions for review (courses/<course>/review/img/)
  layout     (milestone 2) check every text line placed by the layout model against the original
  compare    (milestone 3) draw the pieces in Chromium and compare them word by word with the original
  maths      (milestone 4) every formula's LaTeX typeset by MathJax and checked against the original's glyphs
  maths-model  formulas failing the maths check, sent to the model (costs tokens: only with the user's go-ahead)
  maths-review  the formula review list for tools/devsite/review/maths.html (originals beside their renders)
  structure  (milestone 5) options, tables, slots and parts as assembled
  reset      (milestone 7) the re-set documents' invariants (characters kept in order, no new overlaps)
  questions  the development export of the questions and the list tools/devsite/review/questions.html shows (each whole
             question beside its original)
"""
import argparse, json, os, signal, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COURSE_DIR
from converter import names, spec, checks, review, compare


QUESTION_LIMIT = 60     # s: no question takes this long (the slowest, 2023 P2 Q9's 74,000 strokes, ~15 s)


class QuestionTimeout(BaseException):
    """one question ran past the limit (a BaseException: no `except Exception` on the way swallows it)"""


class Progress:
    """one line per question done: the stage, n/total, elapsed and about how long is left (from the pace so far), to
    stderr and to review/progress.txt (the last line only, for watching a long run). Each question has `limit` seconds:
    past that the run fails, naming it (ids: the questions in the order they are done)"""
    PATH = os.path.join(COURSE_DIR, "review", "progress.txt")
    limit = QUESTION_LIMIT

    def __init__(self, stage, total, ids=None):
        self.stage, self.total, self.done, self.t0, self.ids = stage, total, 0, time.time(), ids
        signal.signal(signal.SIGALRM, self._late)
        signal.alarm(self.limit)

    def _late(self, *_):
        late = self.ids[self.done] if self.ids and self.done < len(self.ids) else "the next step"
        raise QuestionTimeout(f"{self.stage}: {late} took over {self.limit} s (the run stops: find what is slow)")

    def hold(self):
        """no limit for a step that is not one question's (a stage's last MathJax batch over every formula)"""
        signal.alarm(0)

    def __call__(self, qid=""):
        signal.alarm(self.limit if self.done + 1 < self.total else 0)
        self.done += 1
        el = time.time() - self.t0
        left = el / self.done * (self.total - self.done)
        clock = lambda s: f"{int(s // 60)}:{int(s % 60):02d}"
        line = (f"{self.stage} {self.done}/{self.total} ({100 * self.done // self.total}%) · {clock(el)} elapsed · "
                + (f"about {clock(left)} left" if self.done < self.total else "done") + f" · {qid}")
        print(line, file=sys.stderr, flush=True)
        os.makedirs(os.path.dirname(self.PATH), exist_ok=True)
        with open(self.PATH, "w") as fh:
            fh.write(time.strftime("%H:%M:%S ") + line + "\n")


def failed_ids(stage):
    """the questions whose last saved report for the stage did not pass"""
    stage = {"maths-model": "maths"}.get(stage, stage)
    import glob
    out = []
    for path in sorted(glob.glob(os.path.join(review.REVIEW_DIR, f"*.{stage}.json"))):
        r = json.load(open(path))
        ok = r.get("ok") if "ok" in r else all(o["cleared"] for ps in r.get("pieces", {}).values() for o in ps)
        if not ok:
            out.append(os.path.basename(path).split(".")[0])
    return out


def question_ids(args):
    if args.failed:
        return failed_ids(args.stage)
    if args.all:
        return spec.distinct_ids()
    if getattr(args, "sample", False):
        return spec.distinct_ids()[::10]
    if args.testset:
        return [q["id"] for q in json.load(open(os.path.join(COURSE_DIR, "testset.json")))["questions"]]
    return args.ids


def run_coverage(ids):
    bad = 0
    totals = {"lost": 0, "doubled": 0, "split": 0, "unnamed": 0, "outside": 0}
    tick = Progress("coverage", len(ids), ids)
    for qid in ids:
        r = checks.coverage(spec.spec(qid))
        review.save_report(qid, "coverage", r)
        tick(qid)
        sides = [r["paper"]] + ([r["ms"]] if "ms" in r else [])
        n = {k: sum(len(s[k]) for s in sides) for k in ("lost", "doubled", "split", "unnamed")}
        n["outside"] = len(r["outside"])
        for k in totals:
            totals[k] += n[k]
        problems = [f"{k} {v}" for k, v in n.items() if v] + ([] if r["totals"]["ok"] else [f"totals {r['totals']['printed']} vs {r['totals']['marks']}"]) \
            + ([f"no marks for {', '.join(r['missing_marks'])}"] if r["missing_marks"] else [])
        if not r["ok"]:
            bad += 1
        print(f"{'ok ' if r['ok'] else 'BAD'} {qid:28} " + ("; ".join(problems) if problems else "") +
              (f"   (split drawings: {n['split']})" if r["ok"] and n["split"] else ""))
    print(f"\n{len(ids) - bad}/{len(ids)} questions pass coverage; " + ", ".join(f"{k} {v}" for k, v in totals.items()))
    return bad


def run_layout(ids):
    bad, n_lines, n_bad = 0, 0, 0
    tick = Progress("layout", len(ids), ids)
    for qid in ids:
        r = checks.layout(spec.spec(qid))
        review.save_report(qid, "layout", r)
        tick(qid)
        n_lines += r["lines"]; n_bad += len(r["bad"])
        bad += not r["ok"]
        print(f"{'ok ' if r['ok'] else 'BAD'} {qid:28} {r['lines']} lines" + (f", {len(r['bad'])} off" if r["bad"] else ""))
        for b in r["bad"][:6]:
            print(f"      {b['side']:5} {b['piece']:6} p{b['page']} dx {b['dx']:6} dy {b['dy']:6} dw {b['dw']:6}  {b['text']}")
    print(f"\n{len(ids) - bad}/{len(ids)} questions pass the layout check; {n_lines - n_bad}/{n_lines} lines")
    return bad


def run_compare(ids):
    reports = compare.run(ids, Progress("compare", len(ids), ids))
    tot = {"objects": 0, "cleared": 0, "words": 0, "words_cleared": 0}
    for qid, rep in reports.items():
        review.save_report(qid, "compare", rep)
        objs = [o for ps in rep["pieces"].values() for o in ps]
        ws = [w for o in objs for w in o["words"]]
        n_ok, w_ok = sum(o["cleared"] for o in objs), sum(w["score"] >= compare.CLEAR for w in ws)
        tot["objects"] += len(objs); tot["cleared"] += n_ok; tot["words"] += len(ws); tot["words_cleared"] += w_ok
        figs = [o for o in objs if o.get("figure")]
        print(f"{qid:28} objects {n_ok}/{len(objs)} cleared, words {w_ok}/{len(ws)}" +
              (f", figures {sum(o['cleared'] for o in figs)}/{len(figs)}" if figs else ""))
        for o in objs:
            if not o["cleared"]:
                bad = [f"{w['text']}({w['score']})" for w in o["words"] if w["score"] < compare.CLEAR][:6]
                print(f"      {o['id']:5} {o.get('why', '')} {' '.join(bad)}")
    print(f"\nobjects cleared {tot['cleared']}/{tot['objects']}, words {tot['words_cleared']}/{tot['words']}")
    return tot["objects"] - tot["cleared"]


def run_maths(ids):
    bad, n, n_bad = 0, 0, 0
    tick = Progress("maths", len(ids), ids)
    for qid in ids:
        r = checks.maths(spec.spec(qid))
        review.save_report(qid, "maths", r)
        tick(qid)
        n += r["formulas"]; n_bad += len(r["bad"]); bad += not r["ok"]
        print(f"{'ok ' if r['ok'] else 'BAD'} {qid:28} {r['formulas']} formulas" + (f", {len(r['bad'])} failing" if r["bad"] else ""))
        for b in r["bad"][:8]:
            print(f"      {b['side']:5} {b['piece']:6} {b['tex'][:60]:60} {b['why']}")
    print(f"\n{len(ids) - bad}/{len(ids)} questions pass the maths check; {n - n_bad}/{n} formulas")
    return bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--testset", action="store_true")
    ap.add_argument("--sample", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--failed", action="store_true")
    ap.add_argument("--stage", default="coverage", choices=["names", "coverage", "images", "layout", "compare", "maths", "maths-model", "maths-review", "structure", "reset", "questions"])
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--limit", type=int, default=QUESTION_LIMIT)
    args = ap.parse_args()
    Progress.limit = args.limit
    t = time.time()
    if args.stage == "names":
        table = names.build(force=args.force)
        st = table["stats"]
        print(f"unnamed {sum(v['unnamed'] for v in st.values())}, named {sum(v['named'] for v in st.values())}, "
              f"unresolved {sum(v['unresolved'] for v in st.values())}")
        return
    ids = question_ids(args)
    if not ids:
        ap.error("give question ids, --testset, --all or --failed (nothing failed last time)")
    if args.stage == "coverage":
        bad = run_coverage(ids)
    elif args.stage == "layout":
        bad = run_layout(ids)
    elif args.stage == "compare":
        bad = run_compare(ids)
    elif args.stage == "maths":
        bad = run_maths(ids)
    elif args.stage == "structure":
        bad = 0
        tick = Progress("structure", len(ids), ids)
        for qid in ids:
            r = checks.structure(spec.spec(qid))
            review.save_report(qid, "structure", r)
            tick(qid)
            bad += not r["ok"]
            print(f"{'ok ' if r['ok'] else 'BAD'} {qid:28} " + "; ".join(r["bad"])[:200])
        print(f"\n{len(ids) - bad}/{len(ids)} questions pass the structure check")
    elif args.stage == "reset":
        bad, n_rb, n_sh = 0, 0, 0
        tick = Progress("reset", len(ids), ids)
        for qid in ids:
            r = checks.reset(spec.spec(qid))
            review.save_report(qid, "reset", r)
            tick(qid)
            bad += not r["ok"]; n_rb += r["rebroken"]; n_sh += r["shrunk"]
            print(f"{'ok ' if r['ok'] else 'BAD'} {qid:28} " + (f"{r['rebroken']} re-broken, {r['shrunk']} labels smaller " if r["rebroken"] or r["shrunk"] else "")
                  + "; ".join(r["bad"])[:200])
        print(f"\n{len(ids) - bad}/{len(ids)} questions keep the re-setting's invariants; {n_rb} paragraphs re-broken, "
              f"{n_sh} labels set smaller")
    elif args.stage == "questions":
        from converter import export
        export.dev(ids, Progress("questions", len(ids) + 1, ids))
        n = review.question_list(ids)
        print(f"{n} questions listed; open http://127.0.0.1:8770/tools/devsite/review/questions.html "
              f"(with .venv/bin/python tools/serve.py running)")
        bad = 0
    elif args.stage == "maths-review":
        items = review.maths_list(ids, Progress("maths-review", len(ids) + 1, ids))
        print(f"{len(items)} formulas listed; open http://127.0.0.1:8770/tools/devsite/review/maths.html "
              f"(with .venv/bin/python tools/serve.py running)")
        bad = 0
    elif args.stage == "maths-model":
        from converter import maths_model
        bad = maths_model.run(ids)
    elif args.stage == "images":
        n = sum(len(review.images(spec.spec(q))) for q in ids)
        print(f"{n} review images for {len(ids)} questions")
        bad = 0
    print(f"({time.time() - t:.1f} s)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
