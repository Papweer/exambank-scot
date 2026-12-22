"""Serves the built website (site/build/) as Cloudflare Workers does (site/wrangler.jsonc): each file as it is, the
site's page at every other address (/higher-physics/practice, which the app then draws; a missing data file too, as
Workers' single-page mode answers), and the build's _headers with each (its Content-Security-Policy,
noindex and caching), so what runs here runs there. A tablet on the same network opens it at this computer's address.
    python3 site/serve.py [--port 8100] [--bind 127.0.0.1] [--dir site/build] [--with-parent]
"""
import argparse
import os
import re
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "build")


def headers_for(directory, path):
    """The build's _headers that match a path (Cloudflare's: a line naming a path, * any run of characters (one a rule:
    Cloudflare ignores a rule with two, so this does too), :name one part of it, then its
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
            rule = line.strip()
            match = rule.count("*") < 2 and re.fullmatch(re.sub(r":\w+", "[^/]+", re.escape(rule).replace(r"\*", ".*")), path) is not None
        elif match and ":" in line:
            name, value = line.strip().split(":", 1)
            out.append((name.strip(), value.strip()))
    return out


def redirect_for(directory, path):
    """Where the build's _redirects sends a path (Cloudflare's: a line of the old path, the new and the status; a :name
    in the old path one part of it, put where the new names it), read afresh -> (status, location) or None"""
    try:
        lines = open(os.path.join(directory, "_redirects"), encoding="utf-8").read().splitlines()
    except OSError:
        return None
    for line in lines:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        old, new, *code = line.split()
        if m := re.fullmatch(re.sub(r":(\w+)", r"(?P<\1>[^/]+)", old), path):
            return int(code[0]) if code else 302, re.sub(r":(\w+)", lambda k: m.group(k.group(1)), new)
    return None


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        self.asked = urlsplit(self.path).path
        if moved := redirect_for(self.directory, self.asked):
            self.send_response(moved[0])
            self.send_header("Location", moved[1])
            self.end_headers()
            return None
        page = self.asked.rstrip("/") + ".html"            # (an address with a page of its own, x.html, as Workers serves it:
        if page != ".html" and os.path.isfile(self.translate_path(page)):   #  build.py's write_pages, even beside a folder x/;
            self.path = page                               #  any other address without a file: the page, 200)
        elif not os.path.exists(self.translate_path(self.path)):
            self.path = "/index.html"
        return super().send_head()

    def end_headers(self):
        for name, value in headers_for(self.directory, getattr(self, "asked", urlsplit(self.path).path)):
            self.send_header(name, value)
        super().end_headers()

    def log_request(self, code="-", size="-"):             # (quiet: only what failed)
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)


def stop_with_parent():
    sys.stdin.buffer.read()
    os._exit(0)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--port", type=int, default=8100)
    ap.add_argument("--bind", default="", help="the address to listen on (default: every one, so a tablet reaches it)")
    ap.add_argument("--dir", default=BUILD, help="the build to serve (default site/build)")
    ap.add_argument("--with-parent", action="store_true", help="stop when standard input closes, as when the program that started this ends")
    args = ap.parse_args()
    if not os.path.exists(os.path.join(args.dir, "index.html")):
        raise SystemExit(f"No build in {args.dir}: run .venv/bin/python site/build.py")
    server = ThreadingHTTPServer((args.bind, args.port), partial(Handler, directory=args.dir))
    if args.with_parent:
        threading.Thread(target=stop_with_parent, daemon=True).start()
    print(f"Serving {args.dir} at http://localhost:{args.port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
