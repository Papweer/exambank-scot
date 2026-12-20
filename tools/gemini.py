"""Calls to the Gemini API (docs/courses/decision.md). Free runs use GEMINI_API_KEY in .env; paid runs (--paid) use
GEMINI_API_KEY_PAID. Neither key is ever printed."""
import json, re, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://generativelanguage.googleapis.com/v1beta"


def key(paid=False):
    name = "GEMINI_API_KEY_PAID" if paid else "GEMINI_API_KEY"
    for line in (ROOT / ".env").read_text().splitlines():
        if line.startswith(f"{name}="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit(f"{name} is not in .env")


def post(path, body, tries=6, paid=False):
    """the response to a POST, waiting out a rate limit (429) or a server error as the error says"""
    headers = {"x-goog-api-key": key(paid=paid), "Content-Type": "application/json"}
    for i in range(tries):
        req = urllib.request.Request(f"{BASE}/{path}", json.dumps(body).encode(), headers)
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            text = e.read().decode(errors="replace")
            if "per day" in text:
                raise SystemExit(f"the daily limit is reached: {text[:300]}")
            if e.code in (429, 500, 503) and i < tries - 1:
                hint = re.search(r"retry in (\d+(?:\.\d+)?)s", text)
                wait = float(hint.group(1)) + 3 if hint else 30 * (i + 1)
                print(f"  {e.code}, waiting {wait:.0f}s", flush=True)
                time.sleep(wait)
                continue
            raise SystemExit(f"{e.code}: {text[:2000]}")
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if i == tries - 1:
                raise
            print(f"  network error, waiting {30 * (i + 1)}s: {e}", flush=True)
            time.sleep(30 * (i + 1))
