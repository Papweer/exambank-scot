"""The review server for the conversion (docs/draft_redesign.md).

  python tools/convert_review.py            then open http://localhost:8790/site/review.html

Serves the repository and the review API:
  GET  /api/banks                   the banks of tools/convert_banks.json
  GET  /api/items?bank=truth_dev    [{id, status, note, truth: its status}]; &mode=model: only the questions whose
                                    model answer differs from the truth, with how many pieces and rows differ
  GET  /api/item/<id>               {draft, truth, score (per piece and row), review, held}
  GET  /api/crop?src=&page=&box=    a PNG of a box of a page of a source PDF (truth figures are boxes, not files)
  POST /api/review                  {id, status: approved|rejected|open, note} -> tools/convert/review.json; an
                                    approval marks the truth file "confirmed" (rejection sets it back to "checked")
  POST /api/truth                   {id, kind: piece|ms, name, value} -> replaces that piece's blocks (value: a block
                                    list) or that row (value: {answer, mark, guidance}) in the truth file
"""
import json, os, re, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import ROOT, load_json, save_json, load_pdf
from convert_common import CONVERT_DIR, bank_ids, banks, load_draft, item_spec, plain_row_letters, standard_roots
import convert_score

REVIEW_PATH = os.path.join(CONVERT_DIR, "review.json")
MODEL_REVIEW_PATH = os.path.join(CONVERT_DIR, "review-model.json")      # verdicts on the model's answers
TRUTH_DIR = os.path.join(CONVERT_DIR, "truth")
PORT = int(os.environ.get("REVIEW_PORT", 8790))
CROP_ZOOM = 3


def review_state(mode="truth"):
    return load_json(MODEL_REVIEW_PATH if mode == "model" else REVIEW_PATH, {})


def review_of(qid, mode="truth"):
    """the verdict on a question. A verdict on a model answer holds for that answer only (its hash): after a new model
    run the question is open again, with the old verdict kept as "previous" for the reviewer to see"""
    rv = review_state(mode).get(qid, {})
    if mode == "model" and rv:
        m = load_model_answer(qid) or {}
        if rv.get("hash") != m.get("hash"):
            return {"status": "open", "note": "", "previous": rv}
    return rv


def load_model_answer(qid):
    return load_json(os.path.join(CONVERT_DIR, "model", qid + ".json"))


def differs(truth, answer):
    """the pieces and rows where the model's answer differs from the truth, by the scorer's measures (text, spaces,
    styles, block kinds, breaks, maths, figures, alignment; the mark) -> {"pieces": [...], "ms": [...]}"""
    out = {"pieces": [], "ms": []}
    if not truth or not answer:
        return out
    ts, ms_ = convert_score.streams(truth), convert_score.streams(answer)
    for key, st in ts.items():
        c = convert_score.compare(st, ms_.get(key) or convert_score.Stream())
        bad = c["text_err"] or c["style_ok"] < c["aligned"] or c["kind_ok"] < c["aligned"] or c["br_fp"] or c["br_fn"] \
            or c["sp_fp"] or c["sp_fn"] or c["math_ok"] < c["math_n"] - 1e-6 or c["fig_tp"] < c["fig_t"] or c["fig_d"] > c["fig_t"] \
            or c["al_ok"] < c["al_n"]
        if key[0] == "ms" and (truth["ms"].get(key[1]) or {}).get("mark") != ((answer.get("ms") or {}).get(key[1]) or {}).get("mark"):
            bad = True
        if bad:
            out["pieces" if key[0] == "piece" else "ms"].append(key[1])
    return out


def load_truth(qid):
    return load_json(os.path.join(TRUTH_DIR, qid + ".json"))


def scores(truth, draft):
    """the draft against the truth: overall and per piece / row -> {"all": {...}, "pieces": {name: {...}}, "ms": {...}}"""
    if not truth or not draft:
        return None
    ts, ds = convert_score.streams(truth), convert_score.streams(draft)
    out, tot = {"pieces": {}, "ms": {}}, None
    import collections
    tot = collections.Counter()
    for key, st in ts.items():
        c = convert_score.compare(st, ds.get(key) or convert_score.Stream())
        tot += c
        out["pieces" if key[0] == "piece" else "ms"][key[1]] = convert_score.summary(c)
    out["all"] = convert_score.summary(convert_score.score_item(truth, draft))
    return out


def load_judge(qid):
    """the judge's verdict on the model answer, with stale set when it judged an earlier answer"""
    j = load_json(os.path.join(CONVERT_DIR, "judge", qid + ".json"))
    if not j:
        return None
    m = load_model_answer(qid) or {}
    return {**j, "stale": j.get("answer_hash") != m.get("hash")}


def judge_count(j):
    """the problems the judge lists (its review items, things the format cannot show, aside)"""
    if not j or j.get("stale"):
        return 0
    return sum(1 for v in (j.get("pieces") or {}).values() for d in ((v or {}).get("differences") or [])
               if not re.match(r"\s*`?review", d))


def item_summary(qid, mode="truth"):
    t = load_truth(qid)
    rv = review_of(qid, mode)
    out = {"id": qid, "status": rv.get("status", "open"), "note": rv.get("note", ""), "truth": (t or {}).get("status")}
    if mode == "model":
        m = load_model_answer(qid)
        out["model"] = bool(m)
        d = differs(t, m)
        out["differs"] = len(d["pieces"]) + len(d["ms"])
        out["judge"] = judge_count(load_judge(qid))
    return out


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass

    def send_json(self, data, code=200):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path == "/api/banks":
            return self.send_json(list(banks()))
        if u.path == "/api/items":
            mode = q.get("mode", ["truth"])[0]
            items = [item_summary(x, mode) for x in bank_ids(q.get("bank", ["truth_dev"])[0])]
            if mode == "model":                     # only the questions whose answer differs from the truth, or the judge flags
                items = [it for it in items if it.get("model") and (it["differs"] or it["judge"])]
            return self.send_json(items)
        if u.path.startswith("/api/item/"):
            # everything the truth review needs comes from the question index, the truth file and the PDFs: nothing
            # from the drafts, which are rewritten while the review goes on
            qid = u.path[len("/api/item/"):]
            spec = item_spec(qid)
            item = {"id": qid, "type": spec["type"], "answer": spec["answer"], "paper": spec["paper"], "ms_paper": spec["ms_paper"],
                    "order": list(spec["pieces"]), "pieces": spec["pieces"], "ms": spec["ms"]}
            mode = q.get("mode", ["truth"])[0]
            t, m = load_truth(qid), load_model_answer(qid) if mode == "model" else None
            dr = load_draft(qid) if mode == "model" else None    # the draft, to show instead of the model's answer
            return self.send_json({"item": item, "truth": t, "model": m, "differs": differs(t, m) if m else None,
                                   "judge": load_judge(qid) if mode == "model" else None,
                                   "draft": dr, "differs_draft": differs(t, dr) if dr else None,
                                   "review": review_of(qid, mode)})
        if u.path == "/api/crop":
            src, page = q["src"][0], int(q["page"][0])
            box = pymupdf.Rect([float(v) for v in q["box"][0].split(",")])
            pix = load_pdf(src)[page].get_pixmap(matrix=pymupdf.Matrix(CROP_ZOOM, CROP_ZOOM), clip=box)
            data = pix.tobytes("png")
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if u.path.endswith(".svgz"):
            path = os.path.join(ROOT, u.path.lstrip("/"))
            if not os.path.exists(path):
                self.send_error(404); return
            data = open(path, "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml")      # gzipped bytes: svg.js inflates them itself
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        return super().do_GET()

    def do_POST(self):
        u = urlparse(self.path)
        n = int(self.headers.get("Content-Length", 0))
        data = json.loads(self.rfile.read(n) or b"{}")
        if u.path == "/api/review":
            qid, status = data["id"], data.get("status", "open")
            if data.get("mode") == "model":                    # a verdict on the model's answer: the truth is untouched
                state = review_state("model")
                state[qid] = {"status": status, "note": data.get("note", ""), "hash": (load_model_answer(qid) or {}).get("hash")}
                save_json(MODEL_REVIEW_PATH, state)
                return self.send_json({"ok": True})
            state = review_state()
            state[qid] = {"status": status, "note": data.get("note", "")}
            save_json(REVIEW_PATH, state)
            t = load_truth(qid)
            if t:                                              # the user's verdict on the truth file
                t["status"] = "confirmed" if status == "approved" else "checked"
                save_json(os.path.join(TRUTH_DIR, qid + ".json"), t)
            return self.send_json({"ok": True})
        if u.path == "/api/truth":
            qid, kind, name, value = data["id"], data["kind"], data["name"], data["value"]
            t = load_truth(qid)
            if not t:
                return self.send_json({"ok": False, "error": "no truth file"}, 404)
            if kind == "piece":
                if not isinstance(value, list):
                    return self.send_json({"ok": False, "error": "a piece is a list of blocks"}, 400)
                t["pieces"].setdefault(name, {})["blocks"] = standard_roots(plain_row_letters(value))
            else:
                if not isinstance(value, dict) or not {"answer", "guidance"} <= set(value):
                    return self.send_json({"ok": False, "error": "a row is {answer, mark, guidance}"}, 400)
                t["ms"][name] = {"answer": standard_roots(plain_row_letters(value["answer"])), "mark": value.get("mark"),
                                 "guidance": standard_roots(plain_row_letters(value["guidance"]))}
            t.setdefault("edits", []).append(f"{kind} {name}")
            save_json(os.path.join(TRUTH_DIR, qid + ".json"), t)
            return self.send_json({"ok": True})
        self.send_error(404)


if __name__ == "__main__":
    print(f"review: http://localhost:{PORT}/site/review.html")
    ThreadingHTTPServer(("", PORT), Handler).serve_forever()
