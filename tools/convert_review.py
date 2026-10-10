"""Phase 4, step 4: the review server.

  python tools/convert_review.py            then open http://localhost:8790/site/review.html

Serves the repository (the site, the drafts, the rendered originals, the figure crops) and records approvals:
  GET  /api/banks                   the bank names of tools/convert_banks.json
  GET  /api/items?bank=dev          [{id, status, note, flags, checks}]
  GET  /api/item/<id>               {draft, model, alts: {<other model>: answer}, checks, judge, review}
  POST /api/review                  {id, status: approved|rejected|open, note}  -> tools/convert/review.json
"""
import json, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, load_json, save_json
from convert_common import CONVERT_DIR, bank_ids, banks, load_draft, load_model

REVIEW_PATH = os.path.join(CONVERT_DIR, "review.json")
PORT = int(os.environ.get("REVIEW_PORT", 8790))


def review_state():
    return load_json(REVIEW_PATH, {})


def item_summary(qid):
    d, m = load_draft(qid), load_model(qid)
    checks = load_json(os.path.join(CONVERT_DIR, "checks", qid + ".json"))
    judge = load_json(os.path.join(CONVERT_DIR, "judge", qid + ".json"))
    rv = review_state().get(qid, {})
    flags = 0
    if d:
        flags = sum(len(p.get("flags", [])) for p in d["pieces"].values()) + sum(len(r.get("flags", [])) for r in d["ms"].values())
    ch = (m or {}).get("changed", {})
    return {"id": qid, "draft": bool(d), "model": bool(m), "flags": flags, "changed": len(ch.get("pieces", [])) + len(ch.get("ms", [])),
            "model_name": (m or {}).get("model"),
            "checks": checks and {"ok": checks.get("ok"), "failed": checks.get("failed", [])},
            "judge": judge and judge.get("verdict"),
            "status": rv.get("status", "open"), "note": rv.get("note", "")}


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
        if u.path == "/api/banks":
            return self.send_json(list(banks()))
        if u.path == "/api/items":
            bank = parse_qs(u.query).get("bank", ["dev"])[0]
            return self.send_json([item_summary(q) for q in bank_ids(bank)])
        if u.path.startswith("/api/item/"):
            qid = u.path[len("/api/item/"):]
            alts = {d[len("model-"):]: load_json(os.path.join(CONVERT_DIR, d, qid + ".json")) for d in sorted(os.listdir(CONVERT_DIR)) if d.startswith("model-")}
            return self.send_json({"draft": load_draft(qid), "model": load_model(qid), "alts": {k: v for k, v in alts.items() if v},
                                   "checks": load_json(os.path.join(CONVERT_DIR, "checks", qid + ".json")),
                                   "judge": load_json(os.path.join(CONVERT_DIR, "judge", qid + ".json")),
                                   "review": review_state().get(qid, {})})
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
            state = review_state()
            state[data["id"]] = {"status": data.get("status", "open"), "note": data.get("note", "")}
            save_json(REVIEW_PATH, state)
            return self.send_json({"ok": True})
        self.send_error(404)


if __name__ == "__main__":
    print(f"review: http://localhost:{PORT}/site/review.html")
    ThreadingHTTPServer(("", PORT), Handler).serve_forever()
