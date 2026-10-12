"""The development server (localhost only): the site, the development pages and the course data they read.

  .venv/bin/python tools/serve.py [--port 8770]     then http://127.0.0.1:8770/tools/devsite/pieces.html?ids=…

Serves, read-only, site/, tools/devsite/ and courses/ from the repository (nothing else). Approvals and the
maintainer editor's saves (docs/converter_plan.md, "Review pages and the development server") come with milestone 8.
Never part of the public site.
"""
import argparse, functools, os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALLOWED = ("/site/", "/tools/devsite/", "/courses/")


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.split("?")[0].startswith(ALLOWED):
            self.send_error(404)
            return
        super().do_GET()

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
