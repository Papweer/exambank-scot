"""The development server (localhost only): the review page, the comparison's page, the rendering core they draw with
and the course data they read. Never part of the public site.

  .venv/bin/python tools/serve.py [--port 8770]     then http://127.0.0.1:8770/tools/devsite/review.html

Serves, read-only, site/, tools/devsite/ and courses/ from the repository (nothing else), and takes the review page's
verdicts: POST /api/review/<course> (JSON) {"key": "<id>:<side>" (paper, ms or labels), "status": "ok" | "wrong" | "",
"note"}, recorded in courses/<course>/review.json under "question" (the maintainer's verdicts, kept with the code).
GET /api/original/<course>/<id>/<paper|ms>[?mark=<page>:<x0>,<y0>,<x1>,<y1>] renders the question's original, a
place outlined (converter/review.py; header X-Mark-Y: the outline's top in px), for any course; GET /api/courses lists
the courses with a review list ([{id, name}]: the page's course menu).
"""
import argparse, functools, json, os, re, sys, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
SERVED = tuple(os.path.join(os.path.realpath(ROOT), d) + os.sep for d in ("site", os.path.join("tools", "devsite"), "courses"))
LOCK = threading.Lock()


class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        m = re.fullmatch(r"/api/review/([a-z0-9-]+)", self.path)
        if not m or not os.path.isdir(os.path.join(ROOT, "courses", m.group(1))):
            self.send_error(404)
            return
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            self.send_error(415)                              # (another site's page cannot send JSON here without asking first)
            return
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            kind, key, status = "question", str(body["key"]), str(body.get("status", ""))
            if status not in ("ok", "wrong", "") or not re.fullmatch(r"[a-z0-9_-]+:(paper|ms|labels)", key):
                raise ValueError("bad verdict")
        except (ValueError, KeyError, TypeError) as ex:
            self.send_error(400, str(ex))
            return
        path = os.path.join(ROOT, "courses", m.group(1), "review.json")
        with LOCK:
            data = json.load(open(path)) if os.path.exists(path) else {}
            entries = data.setdefault(kind, {})
            if status:
                entries[key] = {"status": status, "note": str(body.get("note", ""))[:500],
                                "when": time.strftime("%Y-%m-%d %H:%M")}
            else:
                entries.pop(key, None)
            with open(path, "w") as fh:
                json.dump(data, fh, ensure_ascii=False, indent=1, sort_keys=True)
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        m = re.fullmatch(r"/api/original/([a-z0-9-]+)/([a-z0-9_]+)/(paper|ms)", path)
        if m:
            self.original(m, self.path.partition("?")[2])
            return
        if path == "/api/courses":
            self.courses()
            return
        if not os.path.realpath(self.translate_path(path)).startswith(SERVED):   # (as the path resolves: no "..")
            self.send_error(404)
            return
        super().do_GET()

    def courses(self):
        out = []
        for c in sorted(os.listdir(os.path.join(ROOT, "courses"))):
            conf = os.path.join(ROOT, "courses", c, "course.json")
            if os.path.exists(conf) and os.path.exists(os.path.join(ROOT, "courses", c, "review", "site", "questions.json")):
                out.append({"id": c, "name": json.load(open(conf))["name"]})
        body = json.dumps(out).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def original(self, m, query):
        from converter.review import question_png
        if not os.path.isdir(os.path.join(ROOT, "courses", m.group(1), "papers")):
            self.send_error(404)
            return
        mark = None
        q = re.fullmatch(r"mark=(\d+):([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)", query or "")
        if q:
            mark = (int(q.group(1)), [float(q.group(k)) for k in range(2, 6)])
        try:
            got = question_png(m.group(2), m.group(3), mark, course=m.group(1))
        except (KeyError, FileNotFoundError, ValueError):
            got = None
        if got is None:
            self.send_error(404)
            return
        body, mark_y = got
        self.send_response(200)
        self.send_header("Content-Type", "image/png")
        if mark_y is not None:
            self.send_header("X-Mark-Y", str(round(mark_y)))           # where the outlined formula is, to scroll to
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


def serve(port):
    server = ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=ROOT))
    server.serve_forever()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8770)
    serve(ap.parse_args().port)
