"""The Message Batches API: every paid model request goes through it, at half the price, however long a batch takes
(the maintainer, 2026-10-18); the classification (tools/classify.py) uses it. The key is ANTHROPIC_API_KEY in .env,
never printed.

  http(url, body=None, raw=False)   one API request (GET, or POST with a JSON body), retried while the API is busy
  submit(requests) -> batch id       a batch of [{"custom_id", "params": a Messages request}]
  wait(batch_id, seconds) -> batch   the batch once it has ended, or None when it has not within the time
  results(batch) -> {custom_id: (text, usage) or None}   each request's reply (None: it failed, its error printed)
"""
import calendar, json, os, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.anthropic.com/v1/messages"


def key():
    with open(os.path.join(ROOT, ".env")) as fh:
        for line in fh:
            if line.startswith("ANTHROPIC_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise RuntimeError("no ANTHROPIC_API_KEY in .env")


def http(url, body=None, raw=False, again=True):
    req = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(),
                                 method="GET" if body is None else "POST",
                                 headers={"x-api-key": key(), "anthropic-version": "2023-06-01", "content-type": "application/json"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                data = r.read()
            return data if raw else json.loads(data)
        except urllib.error.HTTPError as ex:
            if ex.code in (429, 500, 502, 503, 529) and attempt < 4:
                time.sleep(10 * (attempt + 1)); continue
            raise RuntimeError(f"API error {ex.code}: {ex.read()[:400]!r}")
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            if again and attempt < 4:
                time.sleep(10 * (attempt + 1)); continue
            raise


def submit(requests):
    """the batch's id; never sent twice: a create whose reply was lost may have been taken, so after a network error the
    batches made in the last ten minutes with as many requests are named, and nothing is sent again"""
    try:
        return http(API + "/batches", {"requests": requests}, again=False)["id"]
    except (urllib.error.URLError, ConnectionError, TimeoutError) as ex:
        since = time.time() - 600
        recent = [b for b in http(API + "/batches?limit=20")["data"] if sum(b["request_counts"].values()) == len(requests)
                  and calendar.timegm(time.strptime(b["created_at"][:19], "%Y-%m-%dT%H:%M:%S")) >= since]
        raise RuntimeError(f"the batch's create got no reply ({ex}); not sent again. "
                           + (f"Batches made since with {len(requests)} requests: {', '.join(b['id'] for b in recent)} "
                              "(collect: python tools/classify.py collect <id>)" if recent else "No batch of that size was made in the last ten minutes."))


def wait(batch_id, seconds, keep=None, every=45 * 60, keep_now=False):
    """the batch once it has ended, None after `seconds`; keep(), if given, is called every `every` seconds meanwhile
    (classify.py keeps its instructions' cache warm so: a batch's counts say nothing until it ends, and the queue can
    hold it past the cache's hour), and at once with keep_now (a wait taken up again later: collect)"""
    t0 = time.time()
    last = t0 - (every if keep_now else 0)
    while True:
        b = http(f"{API}/batches/{batch_id}")
        if b["processing_status"] == "ended":
            return b
        if time.time() - t0 > seconds:
            return None
        if keep is not None and time.time() - last >= every:
            keep()
            last = time.time()
        time.sleep(30)


def results(batch):
    out = {}
    for line in http(batch["results_url"], raw=True).decode().splitlines():
        r = json.loads(line)
        res = r["result"]
        if res["type"] != "succeeded":
            print(f"  {r['custom_id']}: {res['type']} {json.dumps(res.get('error', ''))[:200]}")
            out[r["custom_id"]] = None
            continue
        msg = res["message"]
        out[r["custom_id"]] = ("".join(c.get("text", "") for c in msg["content"] if c["type"] == "text"),
                               {k: v for k, v in msg.get("usage", {}).items() if isinstance(v, int)})
    return out
