"""Sampling, evaluation, escalation and applying for Gemini Decision 2 (docs/courses/decision.md)."""
from collections import Counter
from datetime import datetime, timezone
import glob, json, os, random, re, sys

from common import (COURSE, CLASSIFICATION_DIR, CONFIG,
                    load_json, save_json, catalogue, load_question, question_id)
import classify

OUT = os.path.join(CLASSIFICATION_DIR, "decision")
SAMPLE = os.path.join(OUT, "sample.json")
REPORTED = tuple(p + "_" for p in CONFIG.get("reports_by_part", []))
TEXT_TOPIC_CONFIDENCE = 0.50
CHALLENGING_THRESHOLD = float(CONFIG.get("challenging_threshold", 0.5))


def load_current_map():
    """{qid: classification entry} across all *_paper.json files, loaded once"""
    out = {}
    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper = os.path.basename(path)[:-len(".json")]
        for e in json.load(open(path)):
            out[question_id(paper, e["part"], e["q"])] = e
    return out


def derive_on_course(topics_and_marks):
    """Derive on_course from [(topic, marks), ...] matching tools/check.py: 'no' when every topic is OFF.*,
    'partial' when any marked part (marks > 0) is OFF.*, otherwise 'yes'."""
    got = [(t, m) for t, m in topics_and_marks if t]
    if not got:
        return "yes"
    if all(t.startswith("OFF.") for t, _ in got):
        return "no"
    return "partial" if any(t.startswith("OFF.") for t, m in got if m > 0) else "yes"


def conf(p):
    return max(p, 1 - p)


def challenging_threshold(args=None):
    val = getattr(args, "challenging_threshold", None)
    return CHALLENGING_THRESHOLD if val is None else float(val)


def challenging_at(part, thr=0.5):
    return part["challenging_p"] >= thr if "challenging_p" in part else part.get("challenging")


def same_label(a, b):
    """equal labels: a list's order doesn't count"""
    return set(a) == set(b) if isinstance(a, list) and isinstance(b, list) else a == b


def _field_prob(part_ans, field, val, now=None):
    if field == "challenging":
        return part_ans["challenging_p"] if val else 1 - part_ans["challenging_p"]
    if isinstance(val, list):                            # (the least sure of the codes it adds or drops)
        probs = part_ans.get("topics_probs" if field in ("skills", "secondary_topics") else field + "_probs", {})
        return min((conf(probs.get(c, 0)) for c in set(val) ^ set(now or [])), default=0)
    return part_ans.get(field + "_probs", {}).get(part_ans.get(field), 0)


# ---------- sampling ----------

def evidence():
    """{part key: challenging} where the statistics or the reports settle it"""
    return {k: hard for k, (hard, doubt) in classify.reports_say().items() if "heading" not in doubt}


def sample(args):
    cur_map, ev = load_current_map(), evidence()
    cur = {e["id"]: c for e in catalogue()
           if (c := cur_map.get(e["id"])) and c.get("parts") and all(p.get("topic") for p in c["parts"])}
    have = load_json(SAMPLE, {"first": [], "fresh": []})
    taken = set(have["first"]) | set(have["fresh"])
    if not args.fresh and have["first"]:
        sys.exit(f"{SAMPLE} has a first sample: add to it (add), or take fresh questions (--fresh N)")
    pick, ids = random.Random(args.seed), []
    if cur and REPORTED:
        for paper in REPORTED:
            qs = sorted(q for q, e in cur.items() if q.startswith(paper) and q not in taken
                        and any(f"{q}:{p['label']}" in ev for p in e["parts"]))
            for part in sorted({re.search(r"_p\d+_", q).group() for q in qs}):
                these = [q for q in qs if part in q]
                ids += pick.sample(these, min(args.fresh or args.per_paper, len(these)))
        if not args.fresh:
            old = sorted(q for q in cur if not q.startswith(REPORTED))
            off = [q for q in old if cur[q].get("on_course") in ("no", "partial")]
            on = [q for q in old if cur[q].get("on_course") == "yes"]
            ids += pick.sample(off, min(args.old_off, len(off))) + pick.sample(on, min(args.old_on, len(on)))
    else:                                               # (unclassified course or one with no part-by-part reports)
        by_paper = {}
        for qid in sorted(e["id"] for e in catalogue() if e["id"] not in taken):
            by_paper.setdefault(qid.rsplit("_q", 1)[0], []).append(qid)
        for qs in by_paper.values():
            ids += pick.sample(qs, min(args.fresh or args.per_paper, len(qs)))
    have["fresh" if args.fresh else "first"] += sorted(ids)
    save_json(SAMPLE, have)
    print(f"{len(ids)} questions into {SAMPLE}")


def add(args):
    known = {e["id"] for e in catalogue()}
    if bad := [q for q in args.ids if q not in known]:
        sys.exit(f"not a kept question: {' '.join(bad)}")
    have = load_json(SAMPLE, {"first": [], "fresh": []})
    have["first"] = sorted(set(have["first"]) | set(args.ids))
    save_json(SAMPLE, have)


# ---------- post-processing & mapping ----------

def resolve_answers(got):
    """For Modern Languages, give every part of a reading text one topic by summing per-part topic_probs across the
    text (Paper 1 questions sharing a source:case at Higher/AH; each question on its own at N5 and on Paper 2/3
    writing). Returns (resolved_got, text_stats). Non-language courses are returned unchanged."""
    if CONFIG.get("family") != "languages":
        return got, {}
    by_id, groups = {x["id"]: x for x in catalogue()}, {}
    for qid in sorted(got):
        e = by_id.get(qid)
        sc = load_question(qid).get("pieces", {}).get("source:case") if e and e["part"] == 1 else None
        gkey = (e["source"]["paper"], 1, "\n".join(classify.lines(sc.get("objects", [])))) if sc else (qid,)
        groups.setdefault(gkey, []).append(qid)
    resolved, text_stats = {}, {}
    for qids in groups.values():
        totals = Counter()
        for qid in qids:
            for p in got[qid]["answer"]["parts"]:
                for t, v in p.get("topic_probs", {}).items():
                    totals[t] += v
        if not totals:
            for qid in qids:
                resolved[qid] = got[qid]
            continue
        grand = sum(totals.values())
        ranked = sorted(totals.items(), key=lambda kv: (-kv[1], kv[0]))
        winner, win_sum = ranked[0]
        text_probs = {t: round(v / grand, 2) for t, v in ranked[:3]} if grand else {}
        text_stats[qids[0]] = (qids, winner, win_sum / grand if grand else 0.0, text_probs)
        for qid in qids:
            rec, ans = got[qid], got[qid]["answer"]
            new_parts = [{**p, **({"topic": winner, "topic_probs": text_probs,
                                   "topics": [winner] + [t for t in p.get("topics", [])[1:] if t != winner]}
                                  if "topic_probs" in p else {})}
                         for p in ans["parts"]]
            resolved[qid] = {**rec, "answer": {**ans, "parts": new_parts,
                                                "on_course": derive_on_course([(p.get("topic"), 1) for p in new_parts])}}
    return resolved, text_stats


def _load_resolved(name):
    raw_got = load_json(os.path.join(OUT, f"{name}.json"), {})
    if not raw_got:
        sys.exit(f"no answers in {name}.json")
    return resolve_answers(raw_got)


def proposed_part(q, thr=0.5):
    """Map a Decision 2 part answer to canonical *_paper.json / runs.json fields."""
    main, topics = q.get("topic"), q.get("topics", [])
    skills = [t for t in topics if t.startswith("SKILLS.")]
    if main and main.startswith("SKILLS.") and main not in skills:
        skills = [main] + skills
    secondary = [] if (main and main.startswith("OFF.")) else [
        t for t in dict.fromkeys(topics) if t != main and not t.startswith(("SKILLS.", "OFF."))
    ]
    out = {}
    if main:
        out.update({"topic": main, "secondary_topics": secondary, "skills": skills})
    for f in ("kind", "relationships", "depends_on"):
        if f in q:
            out[f] = q[f]
    if ("challenging" in q or "challenging_p" in q) and "challenging" not in classify.UNLABELLED:
        out["challenging"] = challenging_at(q, thr)
    if classify.MATERIALS and "material" in q:
        out["material"] = None if q["material"] == "none" else q["material"]
    return out


def _effective_on_course(entry, theirs, chosen=None):
    """on_course derived from resulting part main topics, respecting chosen topics, then fixed ones."""
    def topic(p):
        if picked := (chosen or {}).get(p["label"], {}).get("topic"):
            return picked
        return p.get("topic") if "topic" in p.get("fixed", []) else theirs.get(p["label"], {}).get("topic", p.get("topic"))
    return derive_on_course([(topic(p), p["marks"]) for p in entry["parts"]])


def _load_choices(name, got):
    """{part key: {field: value}} from <name>-choices.json, whose every part the run must have"""
    choices = load_json(os.path.join(OUT, f"{name}-choices.json"), {})
    known = {f"{qid}:{p['label']}" for qid, rec in got.items() for p in rec["answer"]["parts"]}
    if bad := sorted(set(choices) - known):
        sys.exit(f"{name}-choices.json names parts the run doesn't have: {' '.join(bad)}")
    return choices


# ---------- reporting & comparison ----------

def _confusion(rows, thr=0.5):
    tp = sum(1 for pc, hard, *_ in rows if pc >= thr and hard)
    fp = sum(1 for pc, hard, *_ in rows if pc >= thr and not hard)
    fn = sum(1 for pc, hard, *_ in rows if pc < thr and hard)
    return tp, fp, fn, len(rows) - tp - fp - fn


def _challenging_metrics(rows, thr=0.5):
    tp, fp, fn, tn = _confusion(rows, thr)
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    rec = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
    tot = len(rows)
    return f"{tp + tn}/{tot} (TP={tp} FP={fp} FN={fn} TN={tn}, P={prec:.2f} R={rec:.2f} F1={f1:.2f}, always-no={tn + fp}/{tot})"


def _best_challenging_threshold(rows):
    def score(thr):
        tp, fp, fn, _ = _confusion(rows, thr)
        return (round(2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0.0, 6), -abs(thr - 0.5))
    best = max((round(t / 100, 2) for t in range(10, 91, 5)), key=score)
    return best, _challenging_metrics(rows, best)


def _score_question(qid, e, a, ev, raw, fresh, thr, agree, wrong, rows, multi, leaks, ch, rels):
    theirs, diffs = {p["label"]: p for p in a["parts"]}, []
    if e.get("on_course"):
        agree["on_course", a["on_course"] == e["on_course"]] += 1
        if a["on_course"] != e["on_course"]:
            diffs.append(f"- on_course: now `{e['on_course']}`, decision `{a['on_course']}`")
            if e["on_course"] in ("no", "partial") and a["on_course"] == "yes":
                leaks.append(qid)
    for p in e["parts"]:
        if p["label"] not in theirs:
            continue
        q, key = theirs[p["label"]], f"{qid}:{p['label']}"
        for f in ("topic", "kind", "material"):
            if f not in q:
                continue
            cur_val = (p.get("material") or "none") if f == "material" else p.get(f)
            if not cur_val or (f == "material" and not p.get("material") and q["material"] == "none"):
                continue
            agree[f, q[f] == cur_val] += 1
            if q[f] != cur_val:
                wrong.append((f, q[f + "_probs"][q[f]]))
                probs = ", ".join(f"{k} {v:.2f}" for k, v in q[f + "_probs"].items())
                diffs.append(f"- {p['label']} {f}: now `{cur_val}`, decision `{q[f]}` ({probs})")
        now = {p.get("topic"), *p.get("secondary_topics", []), *p.get("skills", [])} - {None}
        mine = set(q.get("topics", []))
        if now and mine:
            agree["topics", now == mine] += 1
            for c in sorted(now ^ mine):
                v = q.get("topics_probs", {}).get(c, q.get("topic_probs", {}).get(c, 0))
                wrong.append(("topics", conf(v)))
                diffs.append(f"- {p['label']} topics: `{c}` now {'in' if c in now else 'out'}, decision {v:.2f}")
        if len(mine) > 1:
            multi.append((key, {t: q.get("topics_probs", {}).get(t, q.get("topic_probs", {}).get(t, 0)) for t in q["topics"]}))
        for f in ("relationships", "depends_on"):
            if not p.get("topic") or f not in q:
                continue
            now, mine, probs = set(p.get(f, [])), set(q[f]), q.get(f + "_probs", {})
            agree[f, now == mine] += 1
            if f == "relationships":
                rels.update(both=len(now & mine), added=len(mine - now), dropped=len(now - mine))
            for c in sorted(now ^ mine):
                v = probs.get(c, 0)
                wrong.append((f, conf(v)))
                diffs.append(f"- {p['label']} {f}: `{c}` now {'in' if c in now else 'out'}, decision {v:.2f}")
        if "given_p" in q:
            agree["given", q["given_p"] >= 0.5] += 1
            if q["given_p"] < 0.85:
                diffs.append(f"- {p['label']} given {q['given_p']:.2f}: {p['given']}")
        elif q.get("depends_on") and not p.get("given"):
            diffs.append(f"- {p['label']} depends on {q['depends_on']} but has no given")
        if "challenging" in q and key in ev:
            hard, group = ev[key], "fresh" if qid in fresh else "first sample"
            for who, v in (("Decision 2", challenging_at(q, thr)), ("current labels", p.get("challenging")),
                           ("earlier model", raw.get(key, {}).get("challenging"))):
                ch.setdefault(who, Counter())[v == hard] += 1
                ch.setdefault(f"{who}, {group}", Counter())[v == hard] += 1
            rows.append((q["challenging_p"], hard, key, qid in fresh, p.get("kind")))
    return diffs


def _print_challenging(rows, ch, thr):
    fresh_rows, first_rows = [r for r in rows if r[3]], [r for r in rows if not r[3]]
    if not fresh_rows:
        print("WARNING: no fresh holdout questions in this run — challenging scores may overfit the prompt")
    print(f"challenging against the reports and statistics{f' (threshold {thr:.2f})' if thr != 0.5 else ''}:")
    print(f"  Decision 2 (all):        {_challenging_metrics(rows, thr)}")
    if first_rows and fresh_rows:
        print(f"  Decision 2 (first):      {_challenging_metrics(first_rows, thr)}")
        print(f"  Decision 2 (fresh):      {_challenging_metrics(fresh_rows, thr)}")
    cal_rows, cal_label = (fresh_rows, "fresh") if fresh_rows else (rows, "all")
    if thr != 0.5:
        print(f"  Decision 2 ({cal_label} @0.50): {_challenging_metrics(cal_rows, 0.5)}")
    best_thr, best_summary = _best_challenging_threshold(cal_rows)
    print(f"  best F1 ({cal_label} @{best_thr:.2f}):   {best_summary}")
    for who in ("current labels", "earlier model"):
        if who in ch:
            print(f"  {who:24} {ch[who][True]}/{ch[who][True] + ch[who][False]}")
    print(f"Decision 2's challenging calibration ({cal_label}, actually challenging / total):")
    for lo, hi in ((0.0, 0.1), (0.1, 0.3), (0.3, 0.5), (0.5, 0.7), (0.7, 0.9), (0.9, 1.01)):
        if band := [r for r in cal_rows if lo <= r[0] < hi]:
            hits = sum(1 for r in band if r[1])
            print(f"  {lo:.1f}–{min(hi, 1):.1f}: {hits:3}/{len(band):<3} ({100 * hits / len(band):4.1f}%)")
    print("Decision 2's challenging by its confidence:")
    for lo, hi in ((0.9, 1.01), (0.8, 0.9), (0.7, 0.8), (0.5, 0.7)):
        band = [r for r in rows if lo <= conf(r[0]) < hi]
        print(f"  {lo:.1f}–{min(hi, 1):.1f}: {sum((r[0] >= 0.5) == r[1] for r in band)}/{len(band)} right")


def _print_token_usage(got):
    p1 = {json.dumps(r["usage"], sort_keys=True): (r["usage"]["total_input_tokens"], r.get("of", 1))
          for r in got.values() if r.get("usage")}
    p2 = {json.dumps(r["pass2_usage"], sort_keys=True): r["pass2_usage"]["total_input_tokens"]
          for r in got.values() if r.get("pass2_usage")}
    if p1:
        p2_tok = sum(p2.values())
        total = sum(t for t, _ in p1.values()) + p2_tok
        print(f"input tokens a question: {total / sum(n for _, n in p1.values()):.0f}"
              + (f" (Pass 2: {p2_tok} tokens)" if p2_tok else ""))


def report(args):
    got, _ = _load_resolved(args.name)
    thr, cur_map = challenging_threshold(args), load_current_map()
    fresh = set(load_json(SAMPLE, {}).get("fresh", []))
    ev, raw = evidence(), load_json(os.path.join(CLASSIFICATION_DIR, "runs.json"), {"parts": {}})["parts"]
    agree, wrong, rows, multi, leaks, ch, rels = Counter(), [], [], [], [], {}, Counter()
    lines = [f"# {CONFIG['name']}, Decision 2, {args.name}", ""]
    for qid, rec in sorted(got.items()):
        if e := cur_map.get(qid):
            if diffs := _score_question(qid, e, rec["answer"], ev, raw, fresh, thr, agree, wrong, rows, multi, leaks, ch, rels):
                lines += [f"**{qid}**", *diffs, ""]
    if rows:
        lines += ["## Challenging against the reports and statistics", "",
                  "| Decision 2 | Evidence | Part | Kind |", "|---|---|---|---|",
                  *(f"| {pc:.2f}{'' if (pc >= thr) == hard else ' ✗'} | {'yes' if hard else 'no'} | "
                    f"{key}{' (fresh)' if new else ''} | {kind} |"
                    for pc, hard, key, new, kind in sorted(rows, key=lambda r: -abs(r[0] - r[1])))]
    if multi:
        lines += ["", "## Parts with two or more topics", "",
                  *(f"- {k}: " + ", ".join(f"`{t}` {v:.2f}" for t, v in ts.items()) for k, ts in multi)]
    out = os.path.join(OUT, f"{args.name}.md")
    open(out, "w").write("\n".join(lines) + "\n")

    print(f"{len(got)} questions. Agreement with the current labels:")
    for f in ("on_course", "topic", "topics", "kind", "relationships", "material", "depends_on", "given"):
        if agree[f, True] + agree[f, False]:
            print(f"  {f:14} {agree[f, True]}/{agree[f, True] + agree[f, False]}")
    if rels:
        print(f"relationships, one by one: {rels['both']} in both, {rels['added']} only Decision 2's, {rels['dropped']} only the current labels'")
    if leaks:
        print(f"WARNING: {len(leaks)} off-course leak(s) (now off/partial -> decision yes): {', '.join(leaks)}")
    print(f"parts with two or more topics: {len(multi)}")
    if rows:
        _print_challenging(rows, ch, thr)
    print("differences from the current labels (at 0.85 or more):")
    for f in ("topic", "topics", "kind", "relationships", "material", "depends_on"):
        if cs := [c for g, c in wrong if g == f]:
            print(f"  {f:14} {len(cs):3} ({sum(c >= 0.85 for c in cs)})")
    _print_token_usage(got)
    if args.against:
        against(got, _load_resolved(args.against)[0], args.against, ev)
    print(out)


def against(got, base, name, ev):
    """the answers part by part against another run's"""
    same, moved, flips, by_place = Counter(), [], [], {}
    fields = ("topic", "kind", "topics", "relationships", "material", "challenging")
    for qid, rec in got.items():
        if qid not in base:
            continue
        theirs = {p["label"]: p for p in base[qid]["answer"]["parts"]}
        third = min(2, rec.get("position", 0) * 3 // rec.get("of", 1))
        for p in rec["answer"]["parts"]:
            if p["label"] not in theirs:
                continue
            o, ok = theirs[p["label"]], True
            for f in fields:
                if f in p and f in o:
                    eq = same_label(p[f], o[f])
                    same[f, eq] += 1
                    ok &= eq
            if "challenging_p" in p and "challenging_p" in o:
                moved.append(abs(p["challenging_p"] - o["challenging_p"]))
                if p["challenging"] != o["challenging"] and min(conf(p["challenging_p"]), conf(o["challenging_p"])) >= 0.85:
                    flips.append(f"{qid}:{p['label']} {o['challenging_p']:.2f} → {p['challenging_p']:.2f}")
            place = by_place.setdefault(("first", "middle", "last")[third], Counter())
            place["parts"] += 1
            place["agree"] += ok
            if (key := f"{qid}:{p['label']}") in ev and "challenging" in p:
                place["evidence"] += 1
                place["right"] += p["challenging"] == ev[key]
                place["right before"] += o.get("challenging") == ev[key]
    print(f"against {name}, part by part:")
    for f in fields:
        if same[f, True] + same[f, False]:
            print(f"  {f:12} {same[f, True]}/{same[f, True] + same[f, False]} the same")
    if moved:
        print(f"  challenging moved {sum(moved) / len(moved):.3f} on average, {sum(m >= 0.2 for m in moved)} parts by 0.2 or more")
    print(f"  confident challenging flips (0.85 or more both times): {len(flips)}", *flips, sep="\n    ")
    print("  by place in the request (every field the same; challenging right against the evidence, now and before):")
    for k in ("first", "middle", "last"):
        if k in by_place:
            c = by_place[k]
            print(f"    {k:6} third: {c['agree']}/{c['parts']} the same; {c['right']}/{c['evidence']} right, before {c['right before']}/{c['evidence']}")


# ---------- escalation & applying ----------

def escalate(args):
    """Stage 3 escalation manifest: items needing text generation or human review"""
    got, text_stats = _load_resolved(args.name)
    cur_map = load_current_map()
    items = {"needs_given": [], "fixed_conflict": [], "low_confidence": []}
    for qid, rec in sorted(got.items()):
        cur = cur_map.get(qid) or {}
        cur_parts = {p["label"]: p for p in cur.get("parts", [])}
        a = rec["answer"]
        theirs = {p["label"]: p for p in a["parts"]}
        target_oc = _effective_on_course(cur, theirs) if cur.get("parts") else a.get("on_course")
        if "on_course" in cur.get("fixed", []) and target_oc != cur.get("on_course"):
            items["fixed_conflict"].append({"id": qid, "field": "on_course",
                                            "fixed": cur.get("on_course"), "decision": target_oc})
        if qid in text_stats:
            qids, winner, share, text_probs = text_stats[qid]
            if share < TEXT_TOPIC_CONFIDENCE:
                breakdown = ", ".join(f"{t} {v:.2f}" for t, v in text_probs.items())
                items["low_confidence"].append({
                    "text": qids[0] if len(qids) == 1 else f"{qids[0]}..{qids[-1]}",
                    "questions": qids, "reasons": [f"text topic {winner} ({share:.2f}; {breakdown})"],
                })
        for p in a["parts"]:
            key, cp = f"{qid}:{p['label']}", cur_parts.get(p["label"], {})
            if p.get("depends_on") and (not cp.get("given") or set(p["depends_on"]) != set(cp.get("depends_on", []))):
                items["needs_given"].append({"part": key, "depends_on": p["depends_on"], "reason": "missing or changed dependency"})
            elif "given_p" in p and p["given_p"] < 0.70:
                items["needs_given"].append({"part": key, "depends_on": p.get("depends_on", []),
                                             "given_p": p["given_p"], "given": cp.get("given"), "reason": "low given confidence"})
            proposed = proposed_part(p)
            for f in ("topic", "kind", "relationships", "material"):
                if f in cp.get("fixed", []) and f in proposed and not same_label(proposed[f], cp.get(f)):
                    if (prob := _field_prob(p, f, proposed[f], cp.get(f))) >= 0.90:
                        items["fixed_conflict"].append({"part": key, "field": f, "fixed": cp.get(f),
                                                        "decision": proposed[f], "p": prob})
            reasons = []
            if not text_stats and "topic_probs" in p and p["topic_probs"].get(p["topic"], 1) < 0.70:
                reasons.append(f"topic {p['topic']} ({p['topic_probs'].get(p['topic'])})")
            if "material_probs" in p and p["material_probs"].get(p["material"], 1) < 0.70:
                reasons.append(f"material {p['material']} ({p['material_probs'].get(p['material'])})")
            if off_doubt := {t: v for t, v in p.get("topics_probs", {}).items() if t.startswith("OFF.") and 0.30 <= v <= 0.70}:
                reasons.append(f"off doubt {off_doubt}")
            if reasons:
                items["low_confidence"].append({"part": key, "reasons": reasons})
    out_path = args.out or os.path.join(OUT, f"{args.name}-escalate.json")
    save_json(out_path, items)
    print(f"{COURSE} {args.name} escalation ({len(got)} questions):")
    for k, vals in items.items():
        print(f"  {k:18} {len(vals)}")
    print(out_path)


def diff_and_apply(name, model, write=False, thr=0.5):
    got, _ = _load_resolved(name)
    choices = _load_choices(name, got)
    kept = {e["id"] for e in catalogue()}
    changes, blocked, leaks, conflicts, other_topics_count = Counter(), Counter(), [], [], 0
    runs_path = os.path.join(CLASSIFICATION_DIR, "runs.json")
    st = load_json(runs_path, {"parts": {}, "runs": []}) if write else None

    for path in sorted(glob.glob(os.path.join(CLASSIFICATION_DIR, "*_paper.json"))):
        paper, entries, dirty = os.path.basename(path)[:-len(".json")], json.load(open(path)), False
        for e in entries:
            qid = question_id(paper, e["part"], e["q"])
            if qid not in kept or qid not in got:
                continue
            a, q_fixed = got[qid]["answer"], set(e.get("fixed", []))
            theirs = {p["label"]: p for p in a["parts"]}
            chosen = {p["label"]: choices.get(f"{qid}:{p['label']}", {}) for p in e["parts"]}
            for p in e["parts"]:
                if p["label"] not in theirs:
                    continue
                q, picked = theirs[p["label"]], chosen[p["label"]]
                p_fixed = set(p.get("fixed", [])) - set(picked)
                raw_prop = proposed_part(q, thr)
                prop = {**raw_prop, **picked}
                if p.get("challenging") is not None:
                    prop.pop("challenging", None)
                eff_topic = p.get("topic") if "topic" in p_fixed else prop.get("topic", p.get("topic"))
                if "secondary_topics" in prop:
                    prop["secondary_topics"] = [] if (eff_topic and eff_topic.startswith("OFF.")) else [
                        t for t in prop["secondary_topics"] if t != eff_topic]
                other_topics_count += bool(prop.get("secondary_topics"))
                for f, val in prop.items():
                    cur_val = (p.get(f) or []) if f == "secondary_topics" else p.get(f)
                    if same_label(val, cur_val):
                        continue
                    if f in p_fixed:
                        blocked[f] += 1
                        if (prob := _field_prob(q, f, val, cur_val)) >= 0.90:
                            conflicts.append(f"{qid}:{p['label']} {f}: fixed `{cur_val}`, decision `{val}` ({prob:.2f})")
                    else:
                        changes[f] += 1
                        if write:
                            if (f == "material" and val is None) or (f == "secondary_topics" and not val):
                                p.pop(f, None)
                            else:
                                p[f] = val
                            dirty = True
                if write:
                    by_hand = [f for f, val in picked.items() if not same_label(val, raw_prop.get(f))]
                    if set(by_hand) - set(p.get("fixed", [])):
                        p["fixed"], dirty = sorted({*p.get("fixed", []), *by_hand}), True
                    for k, default in (("skills", []), ("relationships", []), ("given", "")):
                        p.setdefault(k, default)
                    if not p.get("depends_on"):
                        p["given"] = ""
                    key = f"{qid}:{p['label']}"
                    prev = st["parts"].get(key, {})
                    stored = {**prev, **q, **raw_prop}
                    if prev.get("challenging") is not None:
                        stored["challenging"] = prev["challenging"]
                        if "challenging_p" in prev:
                            stored["challenging_p"] = prev["challenging_p"]
                        else:
                            stored.pop("challenging_p", None)
                    for k in ("material", "secondary_topics"):
                        if k in raw_prop and not raw_prop[k]:
                            stored.pop(k, None)
                    st["parts"][key] = stored
            target_oc = _effective_on_course(e, theirs, chosen)
            if target_oc != e.get("on_course"):
                if "on_course" in q_fixed:
                    blocked["on_course"] += 1
                    conflicts.append(f"{qid} on_course: fixed `{e.get('on_course')}`, decision `{target_oc}`")
                else:
                    changes["on_course"] += 1
                    if e.get("on_course") in ("no", "partial") and target_oc == "yes":
                        leaks.append(qid)
                    if write:
                        e["on_course"], dirty = target_oc, True
                        e.setdefault("course_note", "")
            if write:
                model_oc = derive_on_course([(theirs.get(p["label"], {}).get("topic"), p["marks"]) for p in e["parts"]])
                st["parts"][qid] = {**st["parts"].get(qid, {}), "on_course": model_oc}
        if write and dirty:
            save_json(path, entries)

    if write:
        st["runs"].append({
            "batch": f"decision-{name}", "when": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "model": model, "prompt": next(iter(got.values())).get("prompt"), "questions": sorted(got),
            "answers": {qid: rec["answer"] for qid, rec in sorted(got.items())},
            **({"challenging_threshold": thr} if thr != 0.5 else {}),
        })
        save_json(runs_path, st)

    mode = "APPLIED" if write else "DRY RUN"
    print(f"{COURSE} {name} [{mode}{f', challenging>={thr:.2f}' if thr != 0.5 else ''}]: "
          f"{len(kept & set(got))}/{len(kept)} kept questions covered ({len(kept - set(got))} missing)")
    print("  changes:", ", ".join(f"{k}={v}" for k, v in sorted(changes.items())) if changes else "none")
    if blocked:
        print("  kept by fixed:", ", ".join(f"{k}={v}" for k, v in sorted(blocked.items())))
    if other_topics_count:
        print(f"  parts with secondary topics: {other_topics_count}")
    if leaks:
        print(f"  WARNING off-course leaks ({len(leaks)}): {', '.join(leaks[:10])}")
    if conflicts:
        print(f"  high-confidence conflicts with fixed ({len(conflicts)}):")
        for c in conflicts[:15]:
            print(f"    {c}")
    if not write:
        print("Run `decision.py apply NAME --write` to write non-fixed changes into runs.json and *_paper.json.")
