"""Phase 4, step 2: the model pass (and step 3's judge).

  python tools/convert_model.py bundle dev          write tools/convert/items/<id>.json (draft + text layer + image paths)
  python tools/convert_model.py run dev             send every bundle without a cached answer to the API, one call each
  python tools/convert_model.py batch-submit dev    the same through the Message Batches API (half price, asynchronous,
                                                    400 requests a batch);
  python tools/convert_model.py batch-collect       store the answers of every submitted batch that has finished
  python tools/convert_model.py judge dev           the judge: original PNGs against the renders in tools/convert/render/
                                                    (--changed: only the pieces and rows the model changed)
  python tools/convert_model.py ingest <id> <file>  store a hand-run answer (the same JSON the API would return)
  python tools/convert_model.py judge-ingest <id> <file>   store a hand-run judge verdict

One item = one question with all its pieces and marking rows (a part's marking row is the part's context, so they
travel together). Answers are cached in tools/convert/model/<id>.json keyed by a hash of the bundle, so a re-run only
redoes items whose draft or prompt changed. A piece or row the model answers "ok" is taken from the draft. Without an
API key, `run` prints the bundles that need answers; a session of Claude Code can then produce them with the same
prompt and store them with `ingest`.

The key comes from ANTHROPIC_API_KEY or from .env in the project root (a `NAME=VALUE` line, or the bare key); the
model from CONVERT_MODEL (default claude-opus-5-5). Every stored answer records the tokens it cost ("usage").
"""
import argparse, base64, collections, functools, hashlib, json, os, re, ssl, sys, time, urllib.request
print = functools.partial(print, flush=True)                 # progress shows in a redirected log as it happens
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, TOOLS_DIR, load_json, save_json
from convert_common import CONVERT_DIR, bank_ids, block_text, load_draft, out_path, walk, standard_marks, standard_bullets, tab_to_stops, plain_row_letters, standard_roots

PROMPT = open(os.path.join(TOOLS_DIR, "convert_prompt.md")).read()
API = "https://api.anthropic.com/v1"


def load_env():
    """ANTHROPIC_API_KEY from .env when the environment lacks it; the key itself is never printed"""
    path = os.path.join(ROOT, ".env")
    if os.environ.get("ANTHROPIC_API_KEY") or not os.path.exists(path):
        return
    for line in open(path):
        line = line.strip()
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip("'\""))
        elif line.startswith("sk-ant-"):
            os.environ.setdefault("ANTHROPIC_API_KEY", line)


load_env()
# the judge's instructions and its checklist of common problems (one file for the API judge and the judge agents)
JUDGE_PROMPT = open(os.path.join(TOOLS_DIR, "convert_judge_prompt.md")).read()
DEFAULT_MODEL = "claude-opus-5-5"
MODEL = os.environ.get("CONVERT_MODEL", DEFAULT_MODEL)
# the answers go to tools/convert/model/ (what the site and the checks use) for the default model, else beside it
# in model-<name>/; CONVERT_STORE=model sends another model's answers to the main store (each answer records its model)
MODEL_DIR = os.environ.get("CONVERT_STORE") or ("model" if MODEL == DEFAULT_MODEL else "model-" + MODEL)
BATCH_SIZE = 400                                                           # requests per batch (the images add up)


def model_path(qid):
    return os.path.join(CONVERT_DIR, MODEL_DIR, qid + ".json")


def strip_for_model(piece):
    return {"blocks": piece["blocks"], "flags": piece["flags"], "layer": piece["layer"]}


def bundle(qid):
    d = load_draft(qid)
    if d is None:
        raise SystemExit(f"{qid}: no draft (run convert_draft.py first)")
    b = {"id": qid, "type": d["type"], "answer": d["answer"], "order": d["order"], "parents": d["parents"],
         "pieces": {n: {**strip_for_model(p), "png": p["png"], "heading": p.get("heading", False)} for n, p in d["pieces"].items()},
         "ms": {n: {"answer": r["answer"], "mark": r["mark"], "guidance": r["guidance"], "colw": r.get("colw"), "flags": r["flags"], "layer": r["layer"], "png": r["png"]}
                for n, r in d["ms"].items()}}
    b["hash"] = hashlib.sha256((PROMPT + json.dumps(b, sort_keys=True)).encode()).hexdigest()[:16]
    save_json(out_path("items", qid + ".json"), b)
    return b


def user_message(b):
    """the API content list: text (bundle without png paths) and the images"""
    content = []
    text = {"id": b["id"], "type": b["type"], "mcq_answer": b["answer"], "order": b["order"], "parents": b["parents"],
            "pieces": {n: {k: v for k, v in p.items() if k != "png"} for n, p in b["pieces"].items()},
            "ms": {n: {k: v for k, v in r.items() if k != "png"} for n, r in b["ms"].items()}}
    content.append({"type": "text", "text": "DRAFT AND TEXT LAYER:\n" + json.dumps(text, ensure_ascii=False, indent=0)})
    for n, p in b["pieces"].items():
        for i, png in enumerate(p["png"]):
            content.append({"type": "text", "text": f"Image: piece '{n}', region {i}"})
            content.append(image_block(os.path.join(CONVERT_DIR, png)))
    for n, r in b["ms"].items():
        for i, png in enumerate(r["png"]):
            content.append({"type": "text", "text": f"Image: marking row '{n}', region {i}"})
            content.append(image_block(os.path.join(CONVERT_DIR, png)))
    content.append({"type": "text", "text": "Return the corrected JSON now."})
    return content


def image_block(path):
    return {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": base64.b64encode(open(path, "rb").read()).decode()}}


def api(path, body=None, method=None, raw=False):
    """one request to the API (the key from the environment); 429 / 5xx retried"""
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise SystemExit("no ANTHROPIC_API_KEY (environment or .env)")
    url = path if path.startswith("http") else API + path
    req = urllib.request.Request(url, method=method or ("POST" if body is not None else "GET"), headers={
        "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, json.dumps(body).encode() if body is not None else None, timeout=600) as r:
                return r.read().decode() if raw else json.load(r)
        except urllib.error.HTTPError as ex:
            if ex.code in (429, 529, 500, 502, 503) and attempt < 3:
                time.sleep(10 * (attempt + 1)); continue
            raise SystemExit(f"API error {ex.code}: {ex.read().decode()[:300]}")
        except (urllib.error.URLError, ssl.SSLError, ConnectionError, TimeoutError) as ex:   # the connection, not the API
            if attempt < 3:
                time.sleep(10 * (attempt + 1)); continue
            raise SystemExit(f"API connection failed: {ex}")


def params(system, content, max_tokens=24000):
    """the request body of one call; the system prompt is cached across calls"""
    return {"model": MODEL, "max_tokens": max_tokens, "thinking": {"type": "disabled"},     # a transcription: the budget is for the JSON
            "system": [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
            "messages": [{"role": "user", "content": content}]}


def usage_of(message):
    u = message.get("usage", {})
    return {k: u.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")}


def call_api(system, content, max_tokens=24000):
    """-> (text, usage), or None without a key"""
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return None
    data = api("/messages", params(system, content, max_tokens))
    if data.get("stop_reason") == "max_tokens":
        print(f"  (reply cut at {max_tokens} tokens)")
    return "".join(c.get("text", "") for c in data["content"]), usage_of(data)


def fmt_usage(u):
    return f"in {u['input_tokens'] + u['cache_creation_input_tokens'] + u['cache_read_input_tokens']} (cached {u['cache_read_input_tokens']}) out {u['output_tokens']}"


def add_usage(total, u):
    for k, v in u.items():
        total[k] = total.get(k, 0) + v
    return total


def parse_json(text):
    """the JSON object in a reply: inside a code fence, or after a sentence of commentary, or bare"""
    text = text.strip()
    m = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.S)
    if m:
        return json.loads(m.group(1))
    start = text.find("{")
    if start < 0:
        raise json.JSONDecodeError("no JSON object", text, 0)
    return json.loads(text[start:text.rfind("}") + 1])


def run(ids, force=False):
    todo = []
    for qid in ids:
        b = bundle(qid)
        cached = load_json(model_path(qid))
        if cached and cached.get("hash") == b["hash"] and not force:
            print(f"{qid}: cached")
            continue
        todo.append(b)
    if not todo:
        return
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print(f"no ANTHROPIC_API_KEY: {len(todo)} bundle(s) need answers; produce them with tools/convert_prompt.md and store with `ingest`:")
        for b in todo:
            print(f"  tools/convert/items/{b['id']}.json")
        return
    total = {}
    def one(b):
        t = time.time()
        text, usage = call_api(PROMPT, user_message(b))
        try:
            answer = parse_json(text)
            store(b["id"], answer, b["hash"], usage)
        except (json.JSONDecodeError, KeyError, TypeError, AttributeError) as ex:          # the reply is not the schema
            save_json(out_path(MODEL_DIR, b["id"] + ".raw.txt"), {"text": text})
            print(f"{b['id']}: bad reply ({type(ex).__name__}: {str(ex)[:60]}), saved raw, {fmt_usage(usage)}")
            return usage
        print(f"{b['id']}: done in {time.time() - t:.0f}s, {fmt_usage(usage)}")
        return usage
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=int(os.environ.get("CONVERT_WORKERS", 4))) as ex:   # a few calls at once
        for usage in ex.map(one, todo):
            add_usage(total, usage)
    print(f"total for {len(todo)}: {fmt_usage(total)}")


BATCH_DIR = os.path.join(CONVERT_DIR, "batches")


def batch_submit(ids, force=False):
    """one Message Batches request for every bundle without a current answer; the batch id is kept in
    tools/convert/batches/<batch id>.json with the hashes, for batch_collect"""
    reqs, hashes = [], {}
    for qid in ids:
        b = bundle(qid)
        cached = load_json(model_path(qid))
        if cached and cached.get("hash") == b["hash"] and not force:
            continue
        reqs.append({"custom_id": qid, "params": params(PROMPT, user_message(b))})
        hashes[qid] = b["hash"]
    if not reqs:
        print("nothing to send"); return
    for i in range(0, len(reqs), BATCH_SIZE):
        chunk = reqs[i:i + BATCH_SIZE]
        data = api("/messages/batches", {"requests": chunk})
        save_json(os.path.join(BATCH_DIR, data["id"] + ".json"), {"id": data["id"], "model": MODEL, "store": MODEL_DIR,
                                                                  "hashes": {r["custom_id"]: hashes[r["custom_id"]] for r in chunk}, "status": data["processing_status"]})
        print(f"batch {data['id']}: {len(chunk)} requests submitted ({data['processing_status']})")


def batch_collect():
    """store the answers of every batch that has finished; a batch stays listed until it has"""
    for fn in sorted(os.listdir(BATCH_DIR)) if os.path.isdir(BATCH_DIR) else []:
        rec = load_json(os.path.join(BATCH_DIR, fn))
        if rec.get("status") == "ended":
            continue
        data = api(f"/messages/batches/{rec['id']}")
        counts = data.get("request_counts", {})
        print(f"batch {rec['id']}: {data['processing_status']} {counts}")
        if data["processing_status"] != "ended":
            continue
        total = {}
        for line in api(data["results_url"], raw=True).splitlines():
            r = json.loads(line)
            qid, res = r["custom_id"], r["result"]
            if res["type"] != "succeeded":
                print(f"  {qid}: {res['type']} {json.dumps(res.get('error', ''))[:120]}"); continue
            msg = res["message"]
            text, usage = "".join(c.get("text", "") for c in msg["content"]), usage_of(msg)
            add_usage(total, usage)
            try:
                answer = parse_json(text)
                store(qid, answer, rec["hashes"].get(qid), usage)
            except (json.JSONDecodeError, KeyError, TypeError, AttributeError) as ex:
                save_json(out_path(MODEL_DIR, qid + ".raw.txt"), {"text": text}); print(f"  {qid}: bad reply ({type(ex).__name__}), saved raw"); continue
            print(f"  {qid}: stored, {fmt_usage(usage)}")
        rec["status"] = "ended"
        save_json(os.path.join(BATCH_DIR, fn), rec)
        print(f"  total: {fmt_usage(total)}")


def sync_styles(draft_p, model_p):
    """italic and bold come from the fonts, so the draft knows them: a model paragraph with the same text takes the
    draft's italic/bold per character (keeping its own sup/sub/underline and tex runs)"""
    if any("tex" in r for r in model_p.get("runs", [])):
        return
    dchars = [(c, r.get("i"), r.get("b")) for r in draft_p["runs"] for c in r.get("s", "")]
    mchars = [c for r in model_p["runs"] for c in r.get("s", "")]
    norm = lambda cs: "".join(c for c in cs if not c.isspace())
    if norm(c for c, _, _ in dchars) != norm(mchars):
        return
    styles = [(i, b) for c, i, b in dchars if not c.isspace()]
    new_runs, n = [], 0
    for r in model_p["runs"]:
        for c in r.get("s", ""):
            nr = {k: v for k, v in r.items() if k not in ("s", "i", "b")}
            nr["s"] = c
            if not c.isspace():
                i, b = styles[n]; n += 1
                if i: nr["i"] = 1
                if b: nr["b"] = 1
            else:                                    # a space is styled only between two characters of that style
                before, after = styles[n - 1] if n else (None, None), styles[n] if n < len(styles) else (None, None)
                if before[0] and after[0]: nr["i"] = 1
                if before[1] and after[1]: nr["b"] = 1
            new_runs.append(nr)
    merged = []
    for r in new_runs:
        if merged and all(merged[-1].get(k) == r.get(k) for k in ("i", "b", "u", "sup", "sub")):
            merged[-1]["s"] += r["s"]
        else:
            merged.append(r)
    model_p["runs"] = merged


def sync_layout(qid, answer):
    """layout is the draft's domain: a model block takes the align / indent of the draft block it starts like, and
    loses any it made up"""
    d = load_draft(qid)
    if not d:
        return answer
    def key(b):
        if b.get("t") == "p":
            return "p:" + "".join(r.get("s", "") for r in b.get("runs", []))[:24].strip().lower()
        if b.get("t") == "math":
            return "m:" + re.sub(r"[^0-9a-z=]", "", (b.get("tex") or "").lower())[:16]
        return None
    def sync(draft_blocks, model_blocks):
        layout = lambda b: {kk: b[kk] for kk in ("align", "indent", "gap", "tab", "stops") if kk in b}
        # the draft's layouts by text key, in order: the n-th model block with a text takes the n-th draft block's
        # layout (a row's three "(1)" lines, two "Accept:" paragraphs)
        table, dtext = collections.defaultdict(list), collections.defaultdict(list)
        for b in walk(draft_blocks):
            k = key(b)
            if k:
                table[k].append(layout(b))
            if b.get("t") == "p" and all("s" in r for r in b.get("runs", [])):
                dtext[k].append(b)
        # a paragraph the model made out of a draft maths line (or the reverse) is matched by its letters and digits
        lkey = lambda b: "l:" + "".join(c for c in block_text([b]) if c.isalnum()).lower()[:16]
        letters = collections.defaultdict(list)
        for b in walk(draft_blocks):
            if b.get("t") in ("p", "math"):
                letters[lkey(b)].append(layout(b))
        take = lambda d, k: d[k].pop(0) if d.get(k) else None
        norm = lambda b: "".join(c for c in block_text([b]) if c.isalnum()).lower()
        dnorm = {norm(b): layout(b) for b in walk(draft_blocks) if b.get("t") == "p"}
        dmath = [b for b in walk(draft_blocks) if b.get("t") == "math"]
        mmath = [b for b in walk(model_blocks) if b.get("t") == "math"]
        # table cells take the draft cell's alignment by position
        dtables = [b for b in walk(draft_blocks) if b.get("t") == "table"]
        mtables = [b for b in walk(model_blocks) if b.get("t") == "table"]
        cell_align = {}
        if len(dtables) == len(mtables):
            for dt, mt in zip(dtables, mtables):
                if len(dt.get("rows", [])) != len(mt.get("rows", [])):
                    continue
                # the open corner of a "which row" table is the draft's call (from the rules round the cell)
                if dt["rows"] and mt["rows"] and dt["rows"][0] and mt["rows"][0] and dt["rows"][0][0] is None and not mt["rows"][0][0]:
                    mt["rows"][0][0] = None
                for ri, (drow, mrow) in enumerate(zip(dt["rows"], mt["rows"])):
                    if len(drow) != len(mrow):
                        continue
                    for ci, (dc, mc) in enumerate(zip(drow, mrow)):
                        al = next((x.get("align") for x in dc or [] if x.get("align")), None)
                        for x in mc or []:
                            if x.get("t") in ("p", "math"):
                                cell_align[id(x)] = al
        for b in walk(model_blocks):
            k = key(b)
            if k is None:
                continue
            twin = take(dtext, k) if b.get("t") == "p" else None
            if b.get("keep"):                       # the model corrected the layout against the image: left alone
                if twin is not None:
                    sync_styles(twin, b)
                take(table, k)
                continue
            b.pop("align", None); b.pop("indent", None); b.pop("gap", None)
            if "\t" not in "".join(r.get("s", "") for r in b.get("runs", [])):
                b.pop("tab", None); b.pop("stops", None)
            if twin is not None:
                sync_styles(twin, b)
            lay = take(table, k)
            if id(b) in cell_align:
                if cell_align[id(b)]:
                    b["align"] = cell_align[id(b)]
            elif lay is not None:
                b.update(lay)
            elif letters.get(lkey(b)) and len(lkey(b)) > 6:
                b.update(take(letters, lkey(b)))
            elif b.get("t") == "p" and len(norm(b)) >= 8 and any(norm(b) in t for t in dnorm):
                # a line the model split off a draft paragraph keeps that paragraph's indent and alignment
                lay = next(l for t, l in dnorm.items() if norm(b) in t)
                b.update({kk: v for kk, v in lay.items() if kk != "gap"})
            elif b.get("t") == "math" and len(dmath) == len(mmath):      # the model rewrote the LaTeX: match by order
                b.update(layout(dmath[mmath.index(b)]))
    def sync_boxes(draft_blocks, model_blocks):
        """figures, tables, options, lists and braces take the gap of the draft's block of their kind, in order"""
        for kind in ("fig", "table", "opts", "list", "brace"):
            dk = [b for b in (draft_blocks or []) if isinstance(b, dict) and b.get("t") == kind]
            mk = [b for b in (model_blocks or []) if isinstance(b, dict) and b.get("t") == kind]
            for i, b in enumerate(mk):
                if b.get("keep"):
                    continue
                b.pop("gap", None)
                if i < len(dk) and dk[i].get("gap"):
                    b["gap"] = dk[i]["gap"]
    for name, p in answer.get("pieces", {}).items():
        if name in d["pieces"]:
            sync_boxes(d["pieces"][name]["blocks"], p.get("blocks"))
    for name, r in answer.get("ms", {}).items():
        if name in d["ms"] and isinstance(r, dict):
            sync_boxes(d["ms"][name]["answer"], r.get("answer")); sync_boxes(d["ms"][name]["guidance"], r.get("guidance"))
    for name, p in answer.get("pieces", {}).items():
        if name in d["pieces"]:
            sync(d["pieces"][name]["blocks"], p.get("blocks"))
    for name, r in answer.get("ms", {}).items():
        if name in d["ms"]:
            sync(d["ms"][name]["answer"], r.get("answer")); sync(d["ms"][name]["guidance"], r.get("guidance"))
    return answer


def drop_stale_figs(qid, answer):
    """figures are the draft's: a figure the draft no longer makes (a brace that became a brace block, a scrap of rule)
    is dropped from the stored answer"""
    d = load_draft(qid)
    if not d:
        return answer
    files = lambda blocks: {b["file"] for b in walk(blocks) if b.get("t") == "fig"}
    def prune(blocks, have):
        out = []
        for b in blocks or []:
            if b.get("t") == "fig" and b["file"] not in have:
                print(f"{qid}: dropped figure {b['file']} (not in the draft)"); continue
            out.append(b)
        return out
    for name, p in answer.get("pieces", {}).items():
        if name in d["pieces"]:
            p["blocks"] = prune(p.get("blocks"), files(d["pieces"][name]["blocks"]))
    for name, r in answer.get("ms", {}).items():
        if name in d["ms"]:
            have = files(d["ms"][name]["answer"]) | files(d["ms"][name]["guidance"])
            r["answer"], r["guidance"] = prune(r.get("answer"), have), prune(r.get("guidance"), have)
    return answer


def expand_ok(qid, answer):
    """a piece or marking row the model answered "ok" is the draft's"""
    d = load_draft(qid)
    if not d:
        return answer
    is_ok = lambda v: v == "ok" or (isinstance(v, dict) and v.get("blocks") == "ok") or (isinstance(v, list) and v == ["ok"])
    # a piece or row the answer leaves out is taken as "ok" (the model was told to list them all, and sometimes does not)
    for kind in ("pieces", "ms"):
        got = answer.setdefault(kind, {})
        for name in d[kind]:
            got.setdefault(name, "ok")
    for name, p in list(answer.get("pieces", {}).items()):
        if is_ok(p) and name in d["pieces"]:
            answer["pieces"][name] = {**(p if isinstance(p, dict) else {}), "blocks": d["pieces"][name]["blocks"]}
        elif isinstance(p, dict) and isinstance(p.get("blocks"), list):
            p["blocks"] = tidy_blocks(p["blocks"])
    for name, r in list(answer.get("ms", {}).items()):
        if is_ok(r) and name in d["ms"]:
            answer["ms"][name] = {k: d["ms"][name][k] for k in ("answer", "mark", "guidance", "colw") if k in d["ms"][name]}
        elif isinstance(r, dict):
            for k in ("answer", "guidance"):
                if r.get(k) == "ok":
                    r[k] = d["ms"][name][k] if name in d["ms"] else []
                elif isinstance(r.get(k), list):
                    r[k] = tidy_blocks(r[k])
    return answer


def tidy_blocks(blocks):
    """a model's block list with the shapes the schema does not allow mended: a stray string among the blocks
    goes, a table cell given as one block becomes a list, a cell given as text becomes a paragraph"""
    out = []
    for b in blocks:
        if not isinstance(b, dict):
            continue
        if b.get("t") == "table":
            rows = []
            for row in b.get("rows", []):
                if not isinstance(row, list):
                    continue
                rows.append([None if c is None else tidy_blocks(c) if isinstance(c, list) else tidy_blocks([c]) if isinstance(c, dict)
                             else [{"t": "p", "runs": [{"s": str(c)}]}] for c in row])
            b["rows"] = rows
        elif b.get("t") in ("opts", "list"):
            b["items"] = [[l, tidy_blocks(bl if isinstance(bl, list) else [bl])] for l, bl in b.get("items", []) if isinstance(l, str)]
        elif b.get("t") == "brace":
            for k in ("lines", "label"):
                b[k] = tidy_blocks(b.get(k) if isinstance(b.get(k), list) else [])
        out.append(b)
    return out


def changed_by_model(qid, answer):
    """the pieces and marking rows whose content the model changed (compared with the draft after the layout sync),
    so the review knows where to look: {"pieces": [...], "ms": [...]}"""
    d = load_draft(qid)
    if not d:
        return {"pieces": [], "ms": []}
    def canon(blocks):                           # whitespace moved between runs is no change: styles per character
        out = []
        for b in walk(blocks):
            if b.get("t") == "p":
                out.append([(c, r.get("b"), r.get("i"), r.get("u"), r.get("sup"), r.get("sub")) for r in b.get("runs", []) if "s" in r for c in r["s"] if not c.isspace()]
                           + [re.sub(r"\s+", " ", "".join(r.get("s", "") for r in b.get("runs", []))).strip()]
                           + [r["tex"] for r in b.get("runs", []) if "tex" in r] + [b.get(k) for k in ("align", "indent", "gap")])
            else:
                out.append({k: v for k, v in b.items() if k not in ("rows", "items", "lines", "label", "raw", "page", "box")})
        return out
    strip = lambda blocks: json.dumps(canon(blocks), sort_keys=True, ensure_ascii=False) if isinstance(blocks, list) else json.dumps(blocks)
    pieces = [n for n, p in answer.get("pieces", {}).items() if n in d["pieces"] and strip(p.get("blocks")) != strip(d["pieces"][n]["blocks"])]
    ms = [n for n, r in answer.get("ms", {}).items() if n in d["ms"] and any(strip(r.get(k)) != strip(d["ms"][n].get(k)) for k in ("answer", "mark", "guidance"))]
    return {"pieces": pieces, "ms": ms}


def store(qid, answer, h=None, usage=None, model=None):
    if h is None:
        h = load_json(os.path.join(CONVERT_DIR, "items", qid + ".json"), {}).get("hash")
    answer = sync_layout(qid, drop_stale_figs(qid, expand_ok(qid, answer)))
    for r in (answer.get("ms") or {}).values():           # marks bold and bracketed, as the draft and the truth
        if isinstance(r, dict):
            for col in ("answer", "guidance"):
                if isinstance(r.get(col), list):
                    r[col] = standard_roots(plain_row_letters(tab_to_stops(standard_bullets(standard_marks(r[col])))))
    for p in (answer.get("pieces") or {}).values():
        if isinstance(p, dict) and isinstance(p.get("blocks"), list):
            p["blocks"] = standard_roots(plain_row_letters(tab_to_stops(standard_bullets(p["blocks"]))))
    answer = {"hash": h, "model": model or MODEL, **({"usage": usage} if usage else {}), "changed": changed_by_model(qid, answer), **answer}
    save_json(out_path(MODEL_DIR, qid + ".json"), answer)


def judge(ids, changed_only=False, workers=4):
    """the judge over the renders in tools/convert/render/<id>/: every piece and row, or with changed_only just those
    the model changed; the calls run in parallel"""
    from concurrent.futures import ThreadPoolExecutor
    jobs = []                                   # (qid, key, original pngs, render png)
    for qid in ids:
        d = load_draft(qid)
        rdir = os.path.join(CONVERT_DIR, "render", qid)
        if not os.path.isdir(rdir):
            print(f"{qid}: no renders (node tools/js/render_items.mjs {qid})"); continue
        ch = (load_json(model_path(qid)) or {}).get("changed", {"pieces": [], "ms": []}) if changed_only else None
        for name, p in d["pieces"].items():
            png = os.path.join(rdir, f"{name}.png")
            if p.get("heading") or not p["png"] or not os.path.exists(png) or (ch is not None and name not in ch["pieces"]):
                continue
            jobs.append((qid, name, p["png"], png))
        for name, r in d["ms"].items():
            png = os.path.join(rdir, f"marking-{name}.png")
            if not r["png"] or not os.path.exists(png) or (ch is not None and name not in ch["ms"]):
                continue
            jobs.append((qid, "ms:" + name, r["png"], png))
    print(f"{len(jobs)} pieces and rows to judge")
    with ThreadPoolExecutor(workers) as pool:
        verdicts = list(pool.map(lambda j: judge_one(j[2], j[3]), jobs))
    by_q = {}
    for (qid, key, _, _), v in zip(jobs, verdicts):
        by_q.setdefault(qid, {})[key] = v
    total = {}
    for qid, results in by_q.items():
        verdict = "error" if any(v and v.get("verdict") == "error" for v in results.values()) else \
            "identical" if all(v and v.get("verdict") == "identical" for v in results.values()) else "differs"
        differences = [f"{k}: {x}" for k, v in results.items() for x in (v or {}).get("differences", [])]
        for v in results.values():
            add_usage(total, (v or {}).get("usage", {}))
        save_json(out_path("judge", qid + ".json"), {"verdict": verdict, "model": MODEL, "changed_only": changed_only, "differences": differences, "pieces": results,
                                                     "answer_hash": (load_json(model_path(qid)) or {}).get("hash")})   # the answer judged
        print(f"{qid}: {verdict}" + (f" ({len(differences)})" if differences else ""))
    print(f"judge total: {fmt_usage(total)}" if total else "nothing judged")


def judge_one(orig_pngs, render_png):
    content = [{"type": "text", "text": "ORIGINAL:"}]
    for png in orig_pngs:
        content.append(image_block(os.path.join(CONVERT_DIR, png)))
    content += [{"type": "text", "text": "CONVERSION:"}, image_block(render_png), {"type": "text", "text": "JSON verdict:"}]
    try:
        got = call_api(JUDGE_PROMPT, content, max_tokens=2000)
    except (SystemExit, Exception) as ex:          # one failed call must not lose the run: recorded, judged again later
        return {"verdict": "error", "differences": [f"judge call failed: {ex}"[:300]], "usage": {}}
    if got is None:
        return None
    text, usage = got
    try:
        return {**parse_json(text), "usage": usage}
    except json.JSONDecodeError:
        return {"verdict": "differs", "differences": ["judge answer was not JSON: " + text[:200]], "usage": usage}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["bundle", "run", "batch-submit", "batch-collect", "judge", "ingest", "judge-ingest", "sync", "agent-prompt", "ingest-dir", "judge-ingest-dir"])
    ap.add_argument("target", nargs="?", help="dev | old | test | all | full | a question id")
    ap.add_argument("file", nargs="?", help="ingest: the answer JSON file; agent-prompt / *-dir: the directory the agents write to")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--judge", action="store_true", help="agent-prompt: the judge's prompt instead of the model pass's")
    ap.add_argument("--changed", action="store_true", help="judge: only the pieces and rows the model changed")
    a = ap.parse_args()
    if a.cmd == "agent-prompt":                # the prompt for one agent per question (see docs/conversion_run.md)
        root = os.path.dirname(TOOLS_DIR)
        tpl = open(os.path.join(TOOLS_DIR, "convert_agent_judge.md" if a.judge else "convert_agent_model.md")).read()
        for q in bank_ids(a.target):
            print(f"### {q}\n" + tpl.replace("{root}", root).replace("{id}", q).replace("{out}", a.file or "/tmp/convert_agents") + "\n")
        raise SystemExit
    if a.cmd in ("ingest-dir", "judge-ingest-dir"):   # store every answer the agents wrote into a directory
        for q in bank_ids(a.target):
            path = os.path.join(a.file, q + ".json")
            if not os.path.exists(path):
                print(f"{q}: no file"); continue
            v = parse_json(open(path).read())
            if a.cmd == "ingest-dir":
                store(q, v); print(f"{q}: stored")
            else:
                save_json(out_path("judge", q + ".json"), v); print(f"{q}: judge {v.get('verdict')}")
        raise SystemExit
    if a.cmd == "bundle":
        for q in bank_ids(a.target):
            b = bundle(q); print(f"{q}: {len(b['pieces'])} pieces, {len(b['ms'])} rows, hash {b['hash']}")
    elif a.cmd == "run":
        run(bank_ids(a.target), a.force)
    elif a.cmd == "batch-submit":
        batch_submit(bank_ids(a.target), a.force)
    elif a.cmd == "batch-collect":
        batch_collect()
    elif a.cmd == "judge":
        if not os.environ.get("ANTHROPIC_API_KEY"):
            raise SystemExit("judge needs ANTHROPIC_API_KEY (or run the judge prompt by hand and save tools/convert/judge/<id>.json)")
        judge(bank_ids(a.target), a.changed)
    elif a.cmd == "ingest":
        store(a.target, parse_json(open(a.file).read()))
        print(f"{a.target}: stored")
    elif a.cmd == "sync":                      # re-apply the draft's layout to stored answers (of CONVERT_MODEL's store)
        for q in bank_ids(a.target):
            m = load_json(model_path(q))
            if m:
                store(q, {k: v for k, v in m.items() if k not in ("hash", "model", "usage", "changed")}, m.get("hash"), m.get("usage"), m.get("model")); print(f"{q}: synced")
    elif a.cmd == "judge-ingest":
        v = parse_json(open(a.file).read())
        save_json(out_path("judge", a.target + ".json"), v)
        print(f"{a.target}: judge {v.get('verdict')}")
