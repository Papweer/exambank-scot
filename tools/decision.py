"""Gemini Decision 2's labels for a course's questions (docs/courses/decision.md).

Prompt assembly lives in decision_prompt.py; sampling, reporting, escalation and applying live in decision_eval.py.
Answers, samples and reports live in courses/<course>/classification/decision/.

  COURSE=<course> .venv/bin/python tools/decision.py prompt [--out FILE] [--no-topic]
  … decision.py sample [--per-paper N] [--old-off N] [--old-on N] [--seed S]
  … decision.py sample --fresh N [--seed S]
  … decision.py add ID…
  … decision.py show ID… [--prompt F] [--no-topic]
  … decision.py run NAME [--all] [--unlabelled] [--batch N] [--prompt F] [--only ID…] [--paid] [--per-minute T] [--no-pass2] [--no-topic]
  … decision.py report NAME [--against OTHER] [--challenging-threshold T]
  … decision.py escalate NAME [--out FILE]
  … decision.py diff NAME [--challenging-threshold T]
  … decision.py apply NAME [--write] [--challenging-threshold T]
"""
from collections import Counter
from functools import lru_cache
import argparse, json, os, re, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COURSE, CONFIG, alternatives, load_json, save_json, catalogue, load_paper_index, load_question, series
import classify, gemini, taxonomy
from decision_prompt import assemble_prompt, lacks_challenging, vocabulary, relationship_codes, prompt_hash
from decision_eval import (OUT, SAMPLE, load_current_map, derive_on_course, challenging_threshold,
                           sample, add, report, escalate, diff_and_apply)

MODEL = "gemini-decision-2"
MOST_ASKED = 1000           # questions in one request: the API refuses more
FREE_MAX_TOKENS = 44000     # estimated input token cap per free-tier request (under 50k/min limit)
CHARS_PER_TOKEN = 3.6       # conservative character-to-token ratio covering prose, code and LaTeX
TOKENS_PER_ASK = 30         # per-ask API overhead on top of input and question JSON text
EXTRA_GATE = 0.10           # secondary-topic gate threshold triggering Pass 2
RELATIONSHIP_GATE = 0.10    # the same for a part's relationships
DEPENDS_ON_GATE = 0.3           # (a real link often scores 0.3 to 0.5, a false one seldom does)
LANGUAGES_EXTRA_GATE = 0.20 # languages Pass 2 gate (skips TOPIC_SPLIT_GATE)
TOPIC_SPLIT_GATE = 0.85     # main-topic probability below which Pass 2 also checks secondary topics
SCHEMA_VERSION = 4

MATERIAL_NAMES = {
    "yes": "The material helps with the marks",
    "no": "The material only sets the scene",
}

LEAD = ("\nEach question you're asked names the question and the part it's about. \"… need `CODE`?\" asks whether "
        "the part needs that topic, as TOPICS defines. The options of \"Which is the main topic\" are from TOPIC LIST, and "
        "those of \"Which kind of task\" are KIND OF TASK's.\n")
LEAD_NO_TOPIC = ("\nEach question you're asked names the question and the part it's about. "
                 "The options of \"Which kind of task\" are KIND OF TASK's.\n")
LEAD_RELATIONSHIPS = "\"Does … use `CODE`?\" asks whether the part uses that relationship, as RELATIONSHIPS defines.\n"


@lru_cache(maxsize=1)
def _by_id():
    return {x["id"]: x for x in catalogue()}


@lru_cache(maxsize=None)
def _load_q(qid):
    return load_question(qid)


# ---------- building requests (Pass 1 & Pass 2) ----------

def _where(label, tag):
    whole = f"item {tag[1:-1]}" if tag else "the question"
    return whole if label == "q" else f"{whole + ', ' if tag else ''}part {classify.printed(label)}"


def _topics(prompt, entry):
    """{topic: name} for a question: every topic, or its unit's with SKILLS.* and OFF.* where context_unit() sets one"""
    names, (_, unit) = vocabulary(prompt)[0], classify.context_unit(entry)
    if not unit or not any(t.startswith(f"{unit}.") for t in names):
        return names
    return {t: n for t, n in names.items() if t.split(".")[0] in (unit, "SKILLS", "OFF")}


def _has_material(entry):
    return bool(entry.get("supp")) or any(k.startswith("source:") for k in _load_q(entry["id"])["pieces"])


def questions(prompt, qid, cur, tag=""):
    """Pass 1 asks for one exam question."""
    entry = _by_id()[qid]
    names, kind_names = _topics(prompt, entry), vocabulary(prompt)[1]
    skills = [t for t in names if t.startswith("SKILLS.")]
    non_skills = [t for t in names if not t.startswith("SKILLS.")]
    labels = [label for label, _ in classify.units(entry)]
    either_or, material = alternatives(entry.get("parts")), classify.MATERIALS and _has_material(entry)
    now = {p["label"]: p for p in cur.get("parts", [])}
    qs, keys = {}, {}
    for n, label in enumerate(labels):
        p, where = f"{tag}p{n}", _where(label, tag)
        if len(names) == 1:
            keys[f"{p}_topic"] = (label, "topic", next(iter(names)))
        elif names:
            qs[f"{p}_topic"] = {"type": "choice", "criteria": names, "instructions": f"Which is the main topic of {where}?"}
        for i, t in enumerate(skills):
            keys[f"{p}_s{i}"] = (label, "skills", t)
            qs[f"{p}_s{i}"] = {"type": "noul", "instructions": f"Does {where} need `{t}`?"}
        if len(non_skills) > 1:
            qs[f"{p}_extra"] = {"type": "noul", "instructions":
                f"Does {where} also need a second topic from TOPIC LIST besides its main topic and skills, as TOPICS defines?"}
        if relationship_codes(prompt):
            qs[f"{p}_rel"] = {"type": "noul", "instructions": f"Does {where} use any relationship, as RELATIONSHIPS defines?"}
        qs[f"{p}_kind"] = {"type": "choice", "criteria": kind_names, "instructions": f"Which kind of task does {where} set?"}
        for i, other in enumerate(labels[:n]):
            if either_or and other[0] != label[0]:
                continue
            keys[f"{p}_d{i}"] = (label, "depends_on", other)
            qs[f"{p}_d{i}"] = {"type": "noul", "instructions":
                               f"Does {where} depend on part {classify.printed(other)}, as DEPENDS ON defines?"}
        if given := now.get(label, {}).get("given"):
            needs = " and ".join(classify.printed(o) for o in now[label].get("depends_on", []))
            qs[f"{p}_given"] = {"type": "noul", "instructions":
                f"A paper that left out part {needs} would print this given in its place: \"{given}\" Does it state, "
                f"correctly and completely, every result {where} needs, as DEPENDS ON defines the given?"}
        if material:
            qs[f"{p}_material"] = {"type": "choice", "criteria": MATERIAL_NAMES,
                                   "instructions": f"Does the question's material help with the marks of {where}, as MATERIAL defines?"}
        if lacks_challenging(now.get(label, {})):
            qs[f"{p}_challenging"] = {"type": "noul", "instructions": f"Is {where} challenging, as CHALLENGING defines?"}
    return labels, qs, keys


def secondary_questions(prompt, qid, parts_to_check, tag=""):
    """Pass 2 asks for [(label, main topic or None, ask relationships)]: every non-skill topic other than the main topic,
    and every relationship"""
    non_skills = [t for t in _topics(prompt, _by_id()[qid]) if not t.startswith("SKILLS.")]
    qs, keys = {}, {}
    for n, (label, main_topic, rels) in enumerate(parts_to_check):
        p, where = f"{tag}p{n}", _where(label, tag)
        for i, t in enumerate(t for t in non_skills if main_topic and t != main_topic):
            keys[f"{p}_x{i}"] = (label, "topics", t)
            qs[f"{p}_x{i}"] = {"type": "noul", "instructions": f"Besides its main topic `{main_topic}`, does {where} also need `{t}`?"}
        for i, c in enumerate(relationship_codes(prompt) if rels else []):
            keys[f"{p}_r{i}"] = (label, "relationships", c)
            qs[f"{p}_r{i}"] = {"type": "noul", "instructions": f"Does {where} use `{c}`?"}
    return qs, keys


def answer(labels, keys, a, tag=""):
    """Convert Pass 1 Decision 2 answers to part labels and probabilities."""
    parts = []
    for n, label in enumerate(labels):
        p, part = f"{tag}p{n}", {"label": label}
        if f"{p}_topic" in keys:
            part["topic"] = keys[f"{p}_topic"][2]
            part["topic_probs"] = {part["topic"]: 1.0}
        for f in ("topic", "kind", "material"):
            if f"{p}_{f}" in a:
                part[f] = a[f"{p}_{f}"]["choice"]
                probs = sorted(a[f"{p}_{f}"]["probabilities"].items(), key=lambda x: -x[1])
                part[f + "_probs"] = {c: round(v, 2) for c, v in probs[:3]}
        skill_probs = {c: round(a[k]["noul"], 2) for k, (l, ff, c) in keys.items() if l == label and ff == "skills"}
        dep_probs = {c: round(a[k]["noul"], 2) for k, (l, ff, c) in keys.items() if l == label and ff == "depends_on"}
        part["depends_on"] = [c for c, v in sorted(dep_probs.items(), key=lambda x: -x[1]) if v >= DEPENDS_ON_GATE]
        part["depends_on_probs"] = {c: v for c, v in dep_probs.items() if v >= 0.05}
        main = part.get("topic")
        picked_skills = [c for c, v in sorted(skill_probs.items(), key=lambda x: -x[1]) if v >= 0.5 and c != main]
        part["topics"] = ([main] if main else []) + picked_skills
        part["topics_probs"] = {c: v for c, v in skill_probs.items() if v >= 0.05}
        for f, key_name in (("extra", "extra_p"), ("rel", "relationships_p"), ("challenging", "challenging_p"), ("given", "given_p")):
            if f"{p}_{f}" in a:
                part[key_name] = round(a[f"{p}_{f}"]["noul"], 2)
        if "challenging_p" in part:
            part["challenging"] = part["challenging_p"] >= 0.5
        if part.get("relationships_p", 1) < RELATIONSHIP_GATE:
            part["relationships"] = []
        parts.append(part)
    out = {"parts": parts, "on_course": derive_on_course([(p.get("topic"), 1) for p in parts])}
    return out


def merge_pass2(ans, keys, a):
    """add Pass 2's answers to a question's Pass 1 answer"""
    by_label, grouped = {p["label"]: p for p in ans["parts"]}, {}
    for k, (label, field, code) in keys.items():
        grouped.setdefault((label, field), {})[code] = round(a[k]["noul"], 2)
    for (label, field), probs in grouped.items():
        part = by_label[label]
        if field == "relationships":
            part["relationships"] = [c for c, v in probs.items() if v >= 0.5]
            part["relationships_probs"] = {c: v for c, v in probs.items() if v >= 0.05}
            continue
        main = part.get("topic")
        part["topics_probs"].update({t: v for t, v in probs.items() if v >= 0.05})
        extras = [t for t, v in sorted(part["topics_probs"].items(), key=lambda x: -x[1]) if v >= 0.5 and t != main]
        part["topics"], part["extra_checked"] = ([main] if main else []) + extras, True


def _decision_text(entry, q, seen_sources=None, q_num=1):
    """classify.question_text trimmed for Decision 2: drop principle:* grids and a case study its supplementary sheet
    also holds, collapse [diagram] lines, and deduplicate identical SOURCE and SUPPLEMENTARY SHEETS blocks in a batch."""
    pieces, dedup_notes = dict(q.get("pieces", {})), []
    if entry.get("supp"):
        pieces.pop("source:case", None)
    if seen_sources is not None:
        if entry.get("supp"):
            sig = ("supp", entry["source"]["paper"], tuple(entry["supp"]))
            if sig in seen_sources:
                entry = {**entry, "supp": []}
                dedup_notes.append(f"SUPPLEMENTARY SHEETS (same as ITEM {seen_sources[sig]} above)")
            else:
                seen_sources[sig] = q_num
        for key in sorted(k for k in pieces if k.startswith("source:")):
            sig = (key, "\n".join(classify.lines(pieces[key].get("objects", []))))
            if sig in seen_sources:
                pieces.pop(key)
                dedup_notes.append(f"SOURCE {key.split(':', 1)[1]} (same as ITEM {seen_sources[sig]} above)")
            else:
                seen_sources[sig] = q_num
    ms = {k: v for k, v in q.get("ms", {}).items() if not k.startswith("principle:")}
    had_principle = len(ms) < len(q.get("ms", {}))
    has_other_ms = any(" ".join(classify.lines(v.get("objects", []))) for v in ms.values())
    text = classify.question_text(entry, {**q, "pieces": pieces, "ms": ms})
    if dedup_notes:
        text = text.replace("\nQUESTION\n", "\nQUESTION\n" + "\n".join(dedup_notes) + "\n\n", 1)
    if had_principle and not has_other_ms:
        text = text.replace("\nMARKING INSTRUCTIONS\n", "\nMARKING INSTRUCTIONS\n[Marked against general marking principles / band grid.]\n", 1)
    return re.sub(r"(?:\n\[diagram\]){2,}", "\n[diagram]", text)


def _section_line(entry):
    """the question's section by its unit's name and code, for a course whose TOPICS go by the `Section` line: its series
    names its sections after its units (Higher Care's "values", the third, is VALUES)"""
    paper = entry["source"]["paper"]
    of = load_paper_index(paper.removesuffix("_paper"))["questions"]
    section = next(x["section"] for x in of if (x["part"], x["q"]) == (entry["part"], entry["q"]))
    name = series(paper)["sections"][section - 1].upper()
    return next(f"Section: {title} ({code})" for code, title in taxonomy.load()["units"].items() if name.startswith(code))


def _wrap_batch(prompt, items):
    """items: [(qid, tag, these_qs)] -> request body"""
    texts, qs, seen_sources, by_id = [], {}, {}, _by_id()
    for j, (qid, tag, these) in enumerate(items, 1):
        text = _decision_text(by_id[qid], _load_q(qid), seen_sources if len(items) > 1 else None, j)
        if "`Section` line" in prompt:
            text = text.replace("\n", f"\n{_section_line(by_id[qid])}\n", 1)
        texts.append(f"ITEM {j} OF {len(items)}\n\n{text}" if tag else text)
        qs.update(these)
    base_lead = (LEAD if "\nTOPIC LIST\n" in prompt else LEAD_NO_TOPIC) + (LEAD_RELATIONSHIPS if relationship_codes(prompt) else "")
    lead = base_lead if len(items) == 1 else base_lead + (
        f"There are {len(items)} questions below, each under its own heading \"ITEM n OF {len(items)}\". An item's number "
        f"isn't the number its paper gives the question. "
        f"Judge each question on its own. Where a question notes that a SOURCE or SUPPLEMENTARY SHEETS block is the "
        f"same as an earlier item's, that material applies to it too.\n"
    )
    return {"model": MODEL, "input": prompt + lead + "\n" + "\n\n".join(texts), "questions": qs}


def request(prompt, qids, cur_map=None):
    """Pass 1 request for one or more questions"""
    asks, items = [], []
    for j, qid in enumerate(qids, 1):
        tag = f"q{j}_" if len(qids) > 1 else ""
        cur = (cur_map.get(qid) if cur_map is not None else classify.current(qid)) or {}
        labels, these, keys = questions(prompt, qid, cur, tag)
        items.append((qid, tag, these))
        asks.append((qid, tag, labels, keys))
    return asks, _wrap_batch(prompt, items)


def secondary_request(prompt, targets):
    """Pass 2 request for [(qid, [(label, main topic or None, ask relationships), ...])]"""
    asks, items = [], []
    for j, (qid, parts_to_check) in enumerate(targets, 1):
        tag = f"q{j}_" if len(targets) > 1 else ""
        these, keys = secondary_questions(prompt, qid, parts_to_check, tag)
        items.append((qid, tag, these))
        asks.append((qid, keys))
    return asks, _wrap_batch(prompt, items)


def _pack_batches(items, max_q, max_tokens=None, base_chars=0):
    """pack [(item, n_asks, qid, ask_chars)] into batches under max_q, MOST_ASKED and optional max_tokens"""
    by_id, batches, cur_seen, cur_chars = _by_id() if max_tokens else {}, [], {}, base_chars
    for item, n, qid, ask_chars in items:
        if n > MOST_ASKED:
            sys.exit(f"single question needs {n} asks (limit {MOST_ASKED}): {item}")
        probe_seen = dict(cur_seen) if max_tokens else {}
        add_chars = (ask_chars + len(_decision_text(by_id[qid], _load_q(qid), probe_seen, len(batches[-1][0]) + 1 if batches else 1))) if max_tokens else 0
        fits_q = bool(batches) and len(batches[-1][0]) < max_q and batches[-1][1] + n <= MOST_ASKED
        est = (cur_chars + add_chars) / CHARS_PER_TOKEN + TOKENS_PER_ASK * ((batches[-1][1] if batches else 0) + n)
        if fits_q and (not max_tokens or est <= max_tokens):
            batches[-1] = (batches[-1][0] + [item], batches[-1][1] + n)
            cur_seen, cur_chars = probe_seen, cur_chars + add_chars
        else:
            batches.append(([item], n))
            if max_tokens:
                cur_seen = {}
                cur_chars = base_chars + ask_chars + len(_decision_text(by_id[qid], _load_q(qid), cur_seen, 1))
    return batches


def _needs_topics(part):
    if part.get("extra_checked") or not part.get("topic"):
        return False
    if CONFIG.get("family") == "languages":
        return part.get("extra_p", 0) >= LANGUAGES_EXTRA_GATE
    return part.get("extra_p", 0) >= EXTRA_GATE or part.get("topic_probs", {}).get(part["topic"], 1.0) < TOPIC_SPLIT_GATE


def _needs_pass2(part):
    """what secondary_questions() asks of the part, or None"""
    topics, rels = _needs_topics(part), "relationships_p" in part and "relationships" not in part
    return (part["label"], part["topic"] if topics else None, rels) if topics or rels else None


def _split(prompt, qid, check):
    """a question's parts to check, in lists that each fit one request"""
    out = []
    for item in check:
        if out and len(secondary_questions(prompt, qid, [*out[-1], item])[0]) <= MOST_ASKED:
            out[-1].append(item)
        else:
            out.append([item])
    return out


def _post_paced(body, paid, per_minute, next_ready):
    if next_ready > time.time():
        time.sleep(next_ready - time.time())
    start = time.time()
    r = gemini.post("decisions", body, paid=paid)
    used = (r.get("usage") or {}).get("total_input_tokens", per_minute)
    return r, used, time.time() - start, start + used / per_minute * 60 + 0.2


# ---------- CLI commands ----------

def show(args):
    prompt = assemble_prompt(args.prompt, no_topic=args.no_topic)
    _, body = request(prompt, args.ids, load_current_map())
    qs = body["questions"]
    counts = dict(Counter(re.sub(r"^(q\d+_)?(p\d+_)?", "", k).rstrip("0123456789") for k in qs))
    print(f"{' '.join(args.ids)}: {len(qs)} questions, {len(body['input'])} characters of input, "
          f"{sum(len(json.dumps(q, ensure_ascii=False)) for q in qs.values())} of questions", counts)
    shown = list(dict.fromkeys(
        list(qs)[:4] + [k for k in qs if k.endswith(("_extra", "_rel", "_kind", "_material", "_given", "_challenging"))][:6]
    ))
    for k in shown:
        print(" ", k, json.dumps(qs[k], ensure_ascii=False)[:400])


def prompt_cmd(args):
    text = assemble_prompt(args.prompt, no_topic=args.no_topic)
    if args.out:
        open(args.out, "w").write(text)
        print(f"wrote {len(text)} characters to {args.out}")
    else:
        sys.stdout.write(text)


def run(args):
    prompt = assemble_prompt(args.prompt, no_topic=args.no_topic)
    vocabulary(prompt)
    cur_map = load_current_map()
    path = os.path.join(OUT, f"{args.name}.json")
    asked = {"prompt": prompt_hash(prompt), "batch": args.batch, "schema": SCHEMA_VERSION}
    per_minute = args.per_minute or (1000000 if args.paid else 50000)
    got = load_json(path, {})
    if other := {json.dumps({k: r.get(k) for k in asked}) for r in got.values()} - {json.dumps(asked)}:
        sys.exit(f"{path} was asked another way ({' '.join(sorted(other))}): give this run a new name")
    pool = [e["id"] for e in catalogue()] if args.all else sum(load_json(SAMPLE, {"first": [], "fresh": []}).values(), [])
    if args.unlabelled:
        pool = [q for q in pool if not ((c := cur_map.get(q)) and "on_course" in c and c.get("parts")
                                        and all(p.get("topic") and p.get("kind") for p in c["parts"]))]
    todo = [q for q in pool if q not in got and (not args.only or q in args.only)]
    max_tokens = None if args.paid else FREE_MAX_TOKENS
    p1_items = [(qid, len(these), qid, len(json.dumps(these, ensure_ascii=False)) if max_tokens else 0)
                for qid in todo for these in [questions(prompt, qid, cur_map.get(qid) or {}, "q1_")[1]]]
    batches = _pack_batches(p1_items, args.batch, max_tokens=max_tokens, base_chars=len(prompt) + 500)
    tier, next_ready = ("PAID" if args.paid else "free"), 0.0
    print(f"{COURSE} {args.name} (Pass 1, {tier}): {len(todo)} to ask in {len(batches)} requests, {len(got)} done", flush=True)
    for qids, _ in batches:
        asks, body = request(prompt, qids, cur_map)
        r, used, elapsed, next_ready = _post_paced(body, args.paid, per_minute, next_ready)
        for position, (qid, tag, labels, keys) in enumerate(asks):
            got[qid] = {"answer": answer(labels, keys, r["answers"], tag), "usage": r.get("usage"),
                        "seconds": round(elapsed, 1), **asked, "position": position, "of": len(qids)}
        save_json(path, got)
        print(f"  {' '.join(qids) if len(qids) < 3 else f'{qids[0]} … {qids[-1]}'}: {elapsed:.0f}s, {used} tokens", flush=True)

    if args.no_pass2:
        return
    targets = []
    for qid in (pool if not args.only else [q for q in pool if q in args.only]):
        for check in _split(prompt, qid, [c for p in got[qid]["answer"]["parts"] if (c := _needs_pass2(p))]) if qid in got else []:
            if these := secondary_questions(prompt, qid, check, "q1_")[0]:
                targets.append(((qid, check), len(these), qid, len(json.dumps(these, ensure_ascii=False)) if max_tokens else 0))
    if not targets:
        return
    p2_batches = _pack_batches(targets, args.batch, max_tokens=max_tokens, base_chars=len(prompt) + 500)
    print(f"{COURSE} {args.name} (Pass 2, {tier}): {sum(len(c) for (_, c), _, _, _ in targets)} parts across "
          f"{len({qid for (qid, _), _, _, _ in targets})} questions in {len(p2_batches)} requests", flush=True)
    for batch_targets, _ in p2_batches:
        asks, body = secondary_request(prompt, batch_targets)
        r, used, elapsed, next_ready = _post_paced(body, args.paid, per_minute, next_ready)
        for qid, keys in asks:
            merge_pass2(got[qid]["answer"], keys, r["answers"])
            got[qid]["pass2_usage"], got[qid]["pass2_of"] = r.get("usage"), len(batch_targets)
        save_json(path, got)
        print(f"  pass2 {len(batch_targets)} qs: {elapsed:.0f}s, {used} tokens", flush=True)


def main():
    if not COURSE:
        sys.exit("set COURSE=<course>")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("prompt")
    s.add_argument("--prompt", help="a prompt file in place of the assembled prompt")
    s.add_argument("--out", help="write the assembled prompt to a file")
    s.add_argument("--no-topic", action="store_true", help="omit TOPICS and TOPIC LIST")
    s = sub.add_parser("sample")
    s.add_argument("--per-paper", type=int, default=4)
    s.add_argument("--old-off", type=int, default=8)
    s.add_argument("--old-on", type=int, default=7)
    s.add_argument("--fresh", type=int, default=0)
    s.add_argument("--seed", type=int, default=2)
    sub.add_parser("add").add_argument("ids", nargs="+")
    for name in ("show", "run"):
        s = sub.add_parser(name)
        s.add_argument("name" if name == "run" else "ids", nargs=None if name == "run" else "+")
        s.add_argument("--prompt", help="a prompt file in place of the assembled prompt")
        s.add_argument("--no-topic", action="store_true", help="skip topic, skill and secondary-topic asks (topics set by rule)")
    s.add_argument("--all", action="store_true", help="run across every kept question in the course")
    s.add_argument("--unlabelled", action="store_true", help="only questions missing on_course, topic or kind")
    s.add_argument("--batch", type=int, default=20, help="questions to a request")
    s.add_argument("--only", nargs="*")
    s.add_argument("--paid", action="store_true", help="use GEMINI_API_KEY_PAID (requires approval)")
    s.add_argument("--per-minute", type=int, default=None, help="input tokens a minute (default 50000 free, 1000000 paid)")
    s.add_argument("--no-pass2", action="store_true", help="skip Pass 2 secondary-topic lookup")
    for name in ("report", "escalate", "diff", "apply"):
        s = sub.add_parser(name)
        s.add_argument("name")
        if name != "escalate":
            s.add_argument("--challenging-threshold", type=float, default=None, help="override challenging_p cutoff (default course.json or 0.5)")
        if name == "report":
            s.add_argument("--against", help="another run, compared part by part")
        elif name == "escalate":
            s.add_argument("--out", help="path to write escalation JSON")
        elif name == "apply":
            s.add_argument("--write", action="store_true", help="write changes to runs.json and *_paper.json")
    args = ap.parse_args()
    {
        "prompt": prompt_cmd, "sample": sample, "add": add, "show": show, "run": run,
        "report": report, "escalate": escalate,
        "diff": lambda a: diff_and_apply(a.name, MODEL, write=False, thr=challenging_threshold(a)),
        "apply": lambda a: diff_and_apply(a.name, MODEL, write=a.write, thr=challenging_threshold(a)),
    }[args.cmd](args)


if __name__ == "__main__":
    main()
