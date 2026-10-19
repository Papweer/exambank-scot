"""Serves the built website (site/build/) as a static host does: each file as it is, and the site's page at every
other address without a dot in its last part (/higher-physics/practice), which the app then draws; Cloudflare Workers
does the same (site/wrangler.jsonc). A tablet on the same network opens it at this computer's address.
    python3 site/serve.py [--port 8100] [--bind 127.0.0.1] [--dir site/build]
"""
import argparse
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "build")


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.translate_path(self.path)
        if not os.path.exists(path) and "." not in os.path.basename(urlsplit(self.path).path.rstrip("/")):
            self.path = "/index.html"                      # (a page of the app)
        return super().send_head()

    def log_request(self, code="-", size="-"):             # (quiet: only what failed)
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--port", type=int, default=8100)
    ap.add_argument("--bind", default="", help="the address to listen on (default: every one, so a tablet reaches it)")
    ap.add_argument("--dir", default=BUILD, help="the build to serve (default site/build)")
    args = ap.parse_args()
    if not os.path.exists(os.path.join(args.dir, "index.html")):
        raise SystemExit(f"No build in {args.dir}: run .venv/bin/python site/build.py")
    server = ThreadingHTTPServer((args.bind, args.port), partial(Handler, directory=args.dir))
    print(f"Serving {args.dir} at http://localhost:{args.port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
