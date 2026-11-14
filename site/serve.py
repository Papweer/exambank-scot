"""Serves the built website (site/build/) as Cloudflare Workers does (site/wrangler.jsonc): each file as it is, the
site's page at every other address (/higher-physics/practice, which the app then draws; a missing data file too, as
Workers' single-page mode answers), and the build's _headers with each (its Content-Security-Policy,
noindex and caching), so what runs here runs there. A tablet on the same network opens it at this computer's address.
    python3 site/serve.py [--port 8100] [--bind 127.0.0.1] [--dir site/build]
"""
import argparse
import os
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "build")


def headers_for(directory, path):
    """The build's _headers that match a path (Cloudflare's: a line naming a path, * any run of characters, then its
    headers indented under it; every rule that matches adds its own; a rule naming a host, the workers.dev copy's,
    matches no path here), read afresh: a build rewrites it."""
    out, match = [], False
    try:
        lines = open(os.path.join(directory, "_headers"), encoding="utf-8").read().splitlines()
    except OSError:
        return out
    for line in lines:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not line[0].isspace():
            match = re.fullmatch(re.escape(line.strip()).replace(r"\*", ".*"), path) is not None
        elif match and ":" in line:
            name, value = line.strip().split(":", 1)
            out.append((name.strip(), value.strip()))
    return out


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        self.asked = urlsplit(self.path).path
        if not os.path.exists(self.translate_path(self.path)):   # (an address with a page of its own, x.html, as Workers serves
            page = urlsplit(self.path).path.rstrip("/") + ".html"  #  it: build.py's write_pages; any other address: the page, 200)
            self.path = page if page != ".html" and os.path.isfile(self.translate_path(page)) else "/index.html"
        return super().send_head()

    def end_headers(self):
        for name, value in headers_for(self.directory, getattr(self, "asked", urlsplit(self.path).path)):
            self.send_header(name, value)
        super().end_headers()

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
