"""The converter's command line (docs/converter.md).

  python tools/convert.py [ids…] [--testset] [--sample] [--all] [--failed] [--stage S[,S…]|all] [--force]
  --stage: one stage, several (layout,maths), or all six per-question stages in one process: each question is then
           built once and each document loaded once, for every stage
  --sample: every tenth question and the heaviest (the ten with the longest peak time at the last full run,
           review/heavy.json: where slow code shows first, when a change makes caches be rebuilt): the check for
           regressions before a full run (tools/regress.py, "sweep" for every course)
  --failed: only the questions whose last saved report for that stage failed (rerun what failed, not everything)
  Progress (questions done, elapsed, about how long is left) goes to stderr and to courses/<course>/review/progress.txt:
      watch -n 5 cat courses/<course>/review/progress.txt
  --limit S: a run fails when one question takes longer than this (QUESTION_LIMIT s): a stuck question is a bug

The per-question stages, in the order a run takes them (reports in courses/<course>/review/<id>.<stage>.json; the
seconds each took in review/<id>.times.json, "_peak" the most it has taken, which tools/regress.py compares):
  layout     every text line placed by the layout model against the original
  maths      every formula's LaTeX typeset by MathJax and checked against the original's glyphs
  coverage   every glyph, drawing and picture of the question is furniture, a slot or in exactly one piece
  reset      the re-set documents' invariants (characters kept, no new overlaps)
  structure  options, tables, slots, parts and figure files as assembled
  questions  the development export (review/site/q/) and the list the review page shows (tools/devsite/review.html)
Commands, run alone:
  names         build the course's glyph-name table (cached; --force rebuilds it)
  compare       draw the pieces in Chromium and compare them word by word with the original
  maths-model   formulas failing the maths check, sent to the model as a batch (paid)
"""
import argparse, json, os, re, signal, sys, time
from collections import Counter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COURSE_DIR, testset_ids
from converter import names as names_mod, spec, checks, review, compare, export


QUESTION_LIMIT = 60     # s: no question takes this long (the slowest, 2023 P2 Q9's 74,000 strokes, ~15 s)
WORKERS = max(1, min(12, (os.cpu_count() or 4) - 2))    # processes a run spreads questions over
SHOOTERS = 10           # browser pages drawing pieces side by side for the comparison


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
    return failed_ids(args.stage) if args.failed else pick_ids(args.ids, args.sample, args.testset, args.all)


HEAVY = os.path.join(review.REVIEW_DIR, "heavy.json")     # the ten questions with the longest peak times


def pick_ids(ids, sample=False, testset=False, every=False):
    """the questions a run takes: every one, every tenth and the heaviest (sample), the test set, or those named"""
    if every:
        return spec.distinct_ids()
    if sample:
        every_id, heavy = spec.distinct_ids(), set(json.load(open(HEAVY)) if os.path.exists(HEAVY) else [])
        return [q for n, q in enumerate(every_id) if n % 10 == 0 or q in heavy]
    if testset:
        return testset_ids()
    return ids


class Build:
    """one question's work, shared by the stages of a run and made once, when first needed: its spec; its sections
    (read by the layout and maths checks before assembly, which changes them); the question assembled and re-set in
    place, its objects' characters noted first for the re-setting check"""

    def __init__(self, qid):
        self.qid, self.before = qid, None
        self._spec = self._secs = self._q = None

    @property
    def spec(self):
        if self._spec is None:
            self._spec = spec.spec(self.qid)
        return self._spec

    @property
    def sections(self):
        if self._q is not None:
            raise RuntimeError("a question's sections are read before it is assembled (assembly changes them)")
        if self._secs is None:
            from converter.sections import sections
            self._secs = sections(self.spec)
        return self._secs

    @property
    def question(self):
        if self._q is None:
            from converter import assemble
            q = assemble.question(self.qid, resetting=False, sp=self.spec, secs=self._secs)
            self.before = checks.texts(q)
            self._q = assemble.re_set(q)
        return self._q


def cause(why):
    """a failure's reason with its particulars left out (where, which object, numbers, quoted characters): what
    failures of one kind share, to fix the commonest first ("sized differently", "table: leaves its cell")"""
    w = re.sub(r"\{.*\}", "{…}", why)
    w = re.sub(r"'[^']*'|\"[^\"]*\"", "…", w)
    w = re.sub(r"\b(in )?(paper|ms)\b\s+[\w.]+", "", w)
    w = re.sub(r"\bo\d+\b|\bp\d+\b|-?\d+(\.\d+)?|\b[A-Z](-[A-Z]|[A-Z]+)\b", "", w)   # (option letters: "BCDE")
    head, _, rest = re.sub(r"\s+", " ", w).strip(" :;,.()…").partition(":")
    words = [x for x in (x.strip("(),;.") for x in rest.split()) if x and x not in ("…", "{…}")]
    return (head.strip() + (": " + " ".join(words[:4]) if len(head.split()) <= 1 and words else ""))[:60] \
        if head.strip() else " ".join(words)[:60]


def causes(reports):
    """the failures' reasons by cause, the commonest first: "sized differently 72, crop 29…" (a stage's reports with
    "bad": [{"why"}])"""
    c = Counter(cause(b["why"]) for r in reports.values() for b in r.get("bad", []) if isinstance(b, dict) and "why" in b)
    return ", ".join(f"{k} {n}" for k, n in c.most_common(8))


class Stage:
    """a check run over each question: check(build) -> report (saved as review/<id>.<name>.json), lines(qid, report)
    -> what it prints for the question, summary(reports) -> (its last line, how many failed)"""
    name = ""

    def lines(self, qid, r):
        return [f"{'ok ' if r['ok'] else 'BAD'} {qid:28} " + "; ".join(b["why"] for b in r["bad"])[:200]]


class Layout(Stage):
    name = "layout"

    def check(self, b):
        return checks.layout(b.spec, b.sections)

    def lines(self, qid, r):
        return [f"{'ok ' if r['ok'] else 'BAD'} {qid:28} {r['lines']} lines" + (f", {len(r['bad'])} off" if r["bad"] else "")] + \
            [f"      {x['side']:5} {x['piece']:6} p{x['page']} dx {x['dx']:6} dy {x['dy']:6} dw {x['dw']:6}  {x['text']}"
             for x in r["bad"][:6]]

    def summary(self, reports):
        n = sum(r["lines"] for r in reports.values())
        off = sum(len(r["bad"]) for r in reports.values())
        bad = sum(not r["ok"] for r in reports.values())
        return f"{len(reports) - bad}/{len(reports)} questions pass the layout check; {n - off}/{n} lines", bad


class Maths(Stage):
    name = "maths"

    def check(self, b):
        return checks.maths(b.spec, b.sections)

    def lines(self, qid, r):
        return [f"{'ok ' if r['ok'] else 'BAD'} {qid:28} {r['formulas']} formulas" + (f", {len(r['bad'])} failing" if r["bad"] else "")] + \
            [f"      {x['side']:5} {x['piece']:6} {x['tex'][:60]:60} {x['why']}" for x in r["bad"][:8]]

    def summary(self, reports):
        n = sum(r["formulas"] for r in reports.values())
        failing = sum(len(r["bad"]) for r in reports.values())
        bad = sum(not r["ok"] for r in reports.values())
        return f"{len(reports) - bad}/{len(reports)} questions pass the maths check; {n - failing}/{n} formulas", bad


class Coverage(Stage):
    name = "coverage"
    KINDS = ("lost", "doubled", "split", "unnamed")

    def check(self, b):
        return checks.coverage(b.spec)

    def _counts(self, r):
        sides = [r["paper"]] + ([r["ms"]] if "ms" in r else [])
        return {**{k: sum(len(s[k]) for s in sides) for k in self.KINDS}, "outside": len(r["outside"])}

    def lines(self, qid, r):
        n = self._counts(r)
        problems = [f"{k} {v}" for k, v in n.items() if v] \
            + ([] if r["totals"]["ok"] else [f"totals {r['totals']['printed']} vs {r['totals']['marks']}"]) \
            + ([f"no marks for {', '.join(r['missing_marks'])}"] if r["missing_marks"] else []) \
            + (["the scheme shows nothing"] if r.get("ms_empty") else [])
        return [f"{'ok ' if r['ok'] else 'BAD'} {qid:28} " + "; ".join(problems) +
                (f"   (split drawings: {n['split']})" if r["ok"] and n["split"] else "")]

    def summary(self, reports):
        totals = {k: sum(self._counts(r)[k] for r in reports.values()) for k in (*self.KINDS, "outside")}
        bad = sum(not r["ok"] for r in reports.values())
        return (f"{len(reports) - bad}/{len(reports)} questions pass coverage; " +
                ", ".join(f"{k} {v}" for k, v in totals.items()), bad)


class Reset(Stage):
    name = "reset"

    def check(self, b):
        q = b.question
        return checks.reset(b.spec, b.before, q)

    def lines(self, qid, r):
        done = [f"{r[k]} {what}" for k, what in (("rebroken", "re-broken"), ("shrunk", "labels smaller"),
                                                  ("fitted", "texts a little smaller")) if r[k]]
        return [f"{'ok ' if r['ok'] else 'BAD'} {qid:28} " + (", ".join(done) + " " if done else "")
                + "; ".join(b["why"] for b in r["bad"])[:200]]

    def summary(self, reports):
        bad = sum(not r["ok"] for r in reports.values())
        return (f"{len(reports) - bad}/{len(reports)} questions keep the re-setting's invariants; "
                f"{sum(r['rebroken'] for r in reports.values())} paragraphs re-broken, "
                f"{sum(r['shrunk'] for r in reports.values())} labels set smaller, "
                f"{sum(r['fitted'] for r in reports.values())} texts set a little smaller to keep their breaks", bad)


class Structure(Stage):
    name = "structure"

    def check(self, b):
        return checks.structure(b.spec, b.question)

    def summary(self, reports):
        bad = sum(not r["ok"] for r in reports.values())
        return f"{len(reports) - bad}/{len(reports)} questions pass the structure check", bad


class Questions(Stage):
    """the development export: every question collected, then one MathJax batch and the files (export.py), then the
    list the question review page shows"""
    name = "questions"

    def __init__(self):
        self.qs, self.jobs = [], {}

    def check(self, b):
        export.collect(b.question, self.qs, self.jobs, b.spec)

    def flush(self):
        """the questions collected so far written, their formulas in one MathJax batch (a worker's, at its end)"""
        export.write(self.qs, self.jobs)
        self.qs, self.jobs = [], {}

    def finish(self, ids):
        self.flush()
        return self.listed(ids)

    def listed(self, ids):
        """the list the review page shows (the questions written by the workers)"""
        n = review.question_list(ids)
        return (f"{n} questions listed; open http://127.0.0.1:8770/tools/devsite/review.html "
                f"(with .venv/bin/python tools/serve.py running)")


STAGES = (Layout, Maths, Coverage, Reset, Structure, Questions)   # the order a run takes them in: the checks that read
                                                                  # a question's sections before its assembly


def by_paper(ids):
    """the questions by paper, the papers with most questions first (a worker takes a paper at a time: its documents
    are loaded once; the longest go first, so the run ends together)"""
    papers = {}
    for qid in ids:
        papers.setdefault(qid.rsplit("_", 2)[0], []).append(qid)
    return sorted(papers.values(), key=len, reverse=True)


def pool_of(tasks):
    """the process pool a run spreads its papers over: WORKERS at most, each process ending after one paper (what
    it loaded leaves memory with it), its numerical libraries on one thread (the processes are the parallelism)"""
    import multiprocessing
    for var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ[var] = "1"
    return multiprocessing.get_context("forkserver").Pool(max(1, min(WORKERS, tasks)), maxtasksperchild=1)


def _one(stages, qid):
    """one question's stages (Build: built once for them all), its reports and times saved -> ({stage: report},
    seconds it took, its peak)"""
    b, secs, reps = Build(qid), {}, {}
    for st in stages:
        t0 = time.perf_counter()
        r = st.check(b)
        secs[st.name] = round(time.perf_counter() - t0, 2)       # (a question's shared work in the first stage
        if r is not None:                                         #  needing it: the spec in layout, assembly in reset)
            review.save_report(qid, st.name, r)
            reps[st.name] = r
    path = os.path.join(review.REVIEW_DIR, f"{qid}.times.json")
    old = json.load(open(path)) if os.path.exists(path) else {}
    now = {**old, **secs}
    total = sum(v for k, v in now.items() if not k.startswith("_"))
    now["_peak"] = round(max(old.get("_peak", 0), total), 2)    # (the most it has taken: a run that rebuilt its
    review.save_report(qid, "times", now)                        #  caches, not a cached one)
    return reps, now["_peak"]


def _chunk(args):
    """a worker's share of a run: a paper's questions (its documents loaded once), each within `limit` seconds; the
    export's questions written at the end -> [(qid, {stage: report}, peak)]"""
    names, qids, limit = args
    stages = [S() for S in STAGES if S.name in names]
    def late(*_):
        raise QuestionTimeout(f"{qid} took over {limit} s (the run stops: find what is slow)")
    signal.signal(signal.SIGALRM, late)
    out = []
    try:
        for qid in qids:
            signal.alarm(limit)
            reps, peak = _one(stages, qid)
            signal.alarm(0)
            out.append((qid, reps, peak))
    except QuestionTimeout as ex:                         # (passed on as an Exception: a pool reports only those; a
        raise RuntimeError(str(ex)) from None             # BaseException ends its worker unreported, the run waiting
                                                          # for it for ever, 2026-10-20)
    for st in stages:
        if hasattr(st, "flush"):
            st.flush()                                    # (no question's: the export's MathJax batch)
    return out


def run(names, ids):
    """the named stages over the questions, WORKERS processes side by side, each taking a paper's questions at a time
    (its documents loaded once; the largest papers first), each question built once (Build) and its reports saved;
    then each stage's lines and summary; the export's list after the last -> how many failed. A run of one paper's
    questions stays in this process"""
    names_mod.table()                                     # (outside any question's time limit)
    stages = [S() for S in STAGES if S.name in names]
    batch = any(hasattr(st, "finish") for st in stages)
    tick = Progress(",".join(st.name for st in stages), len(ids) + batch, ids)
    reports, took = {st.name: {} for st in stages}, {}
    chunks = by_paper(ids)
    if len(chunks) == 1:
        results = (r for qid in ids for r in [(qid, *_one(stages, qid))])
        pool = None
    else:
        tick.hold()                                       # (each worker holds its own questions to the limit)
        pool = pool_of(len(chunks))
        results = (r for part in pool.imap_unordered(_chunk, [(names, c, QUESTION_LIMIT) for c in chunks]) for r in part)
    try:
        for qid, reps, peak in results:
            for name, r in reps.items():
                reports[name][qid] = r
            took[qid] = peak
            tick(qid)
            if pool is not None:
                tick.hold()
    except BaseException:
        if pool is not None:                              # (the other workers stopped, not waited for)
            pool.terminate()
        raise
    finally:
        if pool is not None:
            pool.close()
            pool.join()
    if len(stages) == len(STAGES) and set(ids) == set(spec.distinct_ids()):   # (a full run: the heaviest questions,
        with open(HEAVY, "w") as fh:                                         #  by their peak, join every sample after it)
            json.dump(sorted(took, key=took.get, reverse=True)[:10], fh)
    bad, out = 0, []
    for st in stages:
        if hasattr(st, "finish"):
            tick.hold()
            out.append(st.finish(ids) if pool is None else st.listed(ids))
            tick("batch")
            continue
        for qid in ids:
            if qid in reports[st.name]:
                for line in st.lines(qid, reports[st.name][qid]):
                    print(line)
        text, n_bad = st.summary(reports[st.name])
        by = causes(reports[st.name]) if n_bad else ""
        print(f"\n{text}" + (f"\n  failing by cause: {by}" if by else "") + ("\n" if len(stages) > 1 else ""))
        bad += n_bad
    for line in out:
        print(line)
    return bad


def run_compare(ids, force=False):
    """the comparison of the questions' development export (written by --stage all or questions) with the originals,
    both sides: only the questions whose export changed since their last comparison, unless forced. The pieces are
    drawn by SHOOTERS browser pages, the questions compared by WORKERS processes"""
    have = [q for q in compare.comparable(ids) if os.path.exists(os.path.join(export.DEV_DIR, "q", f"{q}.json"))]
    todo = have if force else compare.stale(have)
    print(f"{len(todo)} of {len(have)} questions to compare (the rest compared as exported now)", file=sys.stderr)
    if todo:
        t = time.time()
        compare.render(todo, workers=SHOOTERS)            # (Chromium: no question's limit)
        print(f"drawn in {time.time() - t:.0f} s", file=sys.stderr)
    progress = Progress("compare", len(todo), todo)
    progress.hold()                                       # (each worker holds its own questions to the limit)
    with pool_of(len(by_paper(todo))) as pool:
        for part in pool.imap_unordered(compare.compare_paper, [(c, QUESTION_LIMIT) for c in by_paper(todo)]):
            for qid, rep, why in part:
                if why:
                    raise QuestionTimeout(why)
                review.save_report(qid, "compare", rep)
                progress(qid)
                progress.hold()
                said = review.look_said(rep)
                if said:
                    print(f"{qid:28} {said}")
    progress.hold()                                       # (the list below is no question's: nothing compared, no limit)
    review.question_list(have)                            # (the review page shows what is cleared)
    tot = [t for t in (review.compared(qid) for qid in have) if t]   # (every current comparison, this run's or before)
    sum_of = lambda k: (sum(t["look"][k][0] for t in tot), sum(t["look"][k][1] for t in tot))
    objs, ok = sum(t["objects"] for t in tot), sum(t["cleared"] for t in tot)
    print(f"\n{len(tot)} of {len(have)} questions compared as exported now: "
          + "; ".join(f"{name} {a}/{b} differ" for name, (a, b) in ((k, sum_of(k)) for k in compare.KINDS))
          + f"; words: objects cleared {ok}/{objs} (paper sides in the house font)")
    return sum(sum_of(k)[0] for k in compare.KINDS) + objs - ok


COMMANDS = ("names", "compare", "maths-model")    # stages of their own (not per-question checks)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--testset", action="store_true")
    ap.add_argument("--sample", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--failed", action="store_true")
    ap.add_argument("--stage", default="coverage", help="a stage, a comma-separated list of them, or all (" +
                    ", ".join(S.name for S in STAGES) + "); or one of " + ", ".join(COMMANDS))
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--limit", type=int, default=QUESTION_LIMIT)
    args = ap.parse_args()
    Progress.limit = args.limit
    names_ = [S.name for S in STAGES] if args.stage == "all" else args.stage.split(",")
    unknown = [n for n in names_ if n not in [S.name for S in STAGES] and not (n in COMMANDS and len(names_) == 1)]
    if unknown:
        ap.error(f"unknown stage {', '.join(unknown)} (a command runs alone)")
    t = time.time()
    if args.stage == "names":
        table = names_mod.build(force=args.force)
        st = table["stats"]
        print(f"unnamed {sum(v['unnamed'] for v in st.values())}, named {sum(v['named'] for v in st.values())}, "
              f"unresolved {sum(v['unresolved'] for v in st.values())}")
        return
    if args.failed and len(names_) > 1:
        ap.error("--failed takes one stage")
    ids = question_ids(args)
    if not ids:
        ap.error("give question ids, --testset, --sample, --all or --failed (nothing failed last time)")
    if args.stage == "compare":
        bad = run_compare(ids, args.force)
    elif args.stage == "maths-model":
        from converter import maths_model
        bad = maths_model.run(ids)
    else:
        bad = run(names_, ids)
    print(f"({time.time() - t:.1f} s)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
