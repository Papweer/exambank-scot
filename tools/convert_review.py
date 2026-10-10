"""The review server for the conversion (docs/draft_redesign.md).

  python tools/convert_review.py            then open http://localhost:8790/site/review.html

Serves the repository and the review API:
  GET  /api/banks                   the banks of tools/convert_banks.json
  GET  /api/items?bank=truth_dev    [{id, status, note, truth: its status, score: the draft's text score}]
  GET  /api/item/<id>               {draft, truth, score (per piece and row), review, held}
  GET  /api/crop?src=&page=&box=    a PNG of a box of a page of a source PDF (truth figures are boxes, not files)
  POST /api/review                  {id, status: approved|rejected|open, note} -> tools/convert/review.json; an
                                    approval marks the truth file "confirmed" (rejection sets it back to "checked")
  POST /api/truth                   {id, kind: piece|ms, name, value} -> replaces that piece's blocks (value: a block
                                    list) or that row (value: {answer, mark, guidance}) in the truth file
"""
import json, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
from common import ROOT, load_json, save_json, load_pdf
from convert_common import CONVERT_DIR, bank_ids, banks, load_draft, item_spec
import convert_score

REVIEW_PATH = os.path.join(CONVERT_DIR, "review.json")
TRUTH_DIR = os.path.join(CONVERT_DIR, "truth")
PORT = int(os.environ.get("REVIEW_PORT", 8790))
CROP_ZOOM = 3


def review_state():
    return load_json(REVIEW_PATH, {})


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


def item_summary(qid):
    t = load_truth(qid)
    rv = review_state().get(qid, {})
    return {"id": qid, "status": rv.get("status", "open"), "note": rv.get("note", ""), "truth": (t or {}).get("status")}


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
            return self.send_json([item_summary(x) for x in bank_ids(q.get("bank", ["truth_dev"])[0])])
        if u.path.startswith("/api/item/"):
            # everything the truth review needs comes from the question index, the truth file and the PDFs: nothing
            # from the drafts, which are rewritten while the review goes on
            qid = u.path[len("/api/item/"):]
            spec = item_spec(qid)
            item = {"id": qid, "type": spec["type"], "answer": spec["answer"], "paper": spec["paper"], "ms_paper": spec["ms_paper"],
                    "order": list(spec["pieces"]), "pieces": spec["pieces"], "ms": spec["ms"]}
            return self.send_json({"item": item, "truth": load_truth(qid), "review": review_state().get(qid, {})})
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
                t["pieces"].setdefault(name, {})["blocks"] = value
            else:
                if not isinstance(value, dict) or not {"answer", "guidance"} <= set(value):
                    return self.send_json({"ok": False, "error": "a row is {answer, mark, guidance}"}, 400)
                t["ms"][name] = {"answer": value["answer"], "mark": value.get("mark"), "guidance": value["guidance"]}
            t.setdefault("edits", []).append(f"{kind} {name}")
            save_json(os.path.join(TRUTH_DIR, qid + ".json"), t)
            return self.send_json({"ok": True})
        self.send_error(404)


if __name__ == "__main__":
    print(f"review: http://localhost:{PORT}/site/review.html")
    ThreadingHTTPServer(("", PORT), Handler).serve_forever()
