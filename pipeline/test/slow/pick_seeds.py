#!/usr/bin/env python3
# The seeded-fault suite's fixture (seeds.slow.ts; , plan-converter-fixes.md Batch 1), picked again when the
# exports move under a seed (the test then refuses it): pick_seeds.py OUT COURSE...  (it reads the courses' exports and
# review lists, writing nothing of theirs; run it where they are, on the run machine; then SEEDS_RECORD=1 the test)
# each seed one fault in one question export, on a side clean today, as edits to its JSON: text (nth occurrence of find
# replaced), set (from -> to), drop (objects by id); classes: house-in-place, other-reset (printed in another face, drawn in
# the house face), scheme, serif, script (a digit in a sub- or superscript run), formula, marks (paper), cut (scheme),
# bold (a bold run drawn regular), picture (a figure with a grey fill losing a dark outline drawn over a white box, beside
# the grey: edits to the figure's file, "file"); kinds added later are picked after the first ones, which keep their
# questions
import json, os, random, re, sqlite3, sys, collections
OUT, COURSES = sys.argv[1], sys.argv[2:]; S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "courses"); PER = 2
def walk(objs, at):
    for i, o in enumerate(objs or []):
        yield o, at + [i]
        yield from walk(o.get("children"), at + [i, "children"])
        for j, c in enumerate(o.get("cells") or []): yield from walk(c.get("children"), at + [i, "cells", j, "children"])
def runs(o, at):
    for i, p in enumerate(o.get("paras") or []):
        for j, r in enumerate(p["runs"]): yield r, at + ["paras", i, "runs", j]
PATH = re.compile(r"data-c=\"([0-9A-F]+)\" d=\"([^\"]*)\"")
lum = lambda h: round(0.3 * int(h[1:3], 16) + 0.59 * int(h[3:5], 16) + 0.11 * int(h[5:7], 16)) if h and len(h) == 7 else None
DIG = [f"{0x30+i:X}" for i in range(10)]
import xml.etree.ElementTree as ET
def powers(svg):
    """the document-order indices of the paths in a superscript (an msup group's second child)"""
    try: root = ET.fromstring(svg)
    except ET.ParseError: return []
    paths = [e for e in root.iter() if e.tag.endswith("path") and e.get("data-c") is not None]
    at = {e: i for i, e in enumerate(paths)}; out = set()
    for g in root.iter():
        if g.get("data-mml-node") == "msup" and len(g) > 1:
            out |= {at[e] for e in g[1].iter() if e in at}
    return sorted(out)
seeds, controls = [], {}
for course in COURSES:
    R = random.Random(f"{course}-1"); P = f"{S}/{course}/pipeline"; Q = P + "/export/q"
    db = sqlite3.connect(f"file:{P}/reports.sqlite?mode=ro", uri=True); todo = {q: json.loads(b)["todo"] for q, b in db.execute("select qid, body from todo")}
    ids = sorted(i for i in todo if os.path.exists(f"{Q}/{i}.json")); R.shuffle(ids)
    bank = collections.defaultdict(set)
    for id in ids[:300]:
        for v in (json.load(open(f"{Q}/{id}.json")).get("maths") or {}).values():
            for c, d in PATH.findall(v["svg"]): bank[c].add(d)
    cand = collections.defaultdict(list)      # (cls, kind) -> seeds (one question each)
    for id in ids:
        q = json.load(open(f"{Q}/{id}.json")); w = json.load(open(f"{Q}/{id}.work.json"))
        for side, st in todo[id].items():
            if st["why"] or st.get("malformed"): continue
            house = (w.get("face", {}).get(side) or {}).get("house"); top = "pieces" if side == "paper" else "ms"
            for k, fr in (q.get(top) or {}).items():
                for o, at in walk(fr.get("objects"), [top, k, "objects"]):
                    if o.get("t") != "text" or o.get("rot") is not None: continue
                    rr = list(runs(o, at)); texts = [(r, a) for r, a in rr if r.get("s")]
                    if any("tex" in r for r, _ in rr):
                        for r, _ in rr:
                            if "tex" not in r: continue
                            keys = [m for m in q.get("maths") or {} if m.split("|", 1)[1] == r["tex"]]
                            if not keys: continue
                            svg = q["maths"][keys[0]]["svg"]; ms = list(PATH.finditer(svg))
                            for kind in ("digit", "power", "plus", "minus", "letter"):
                                if kind == "digit": c = [m for m in ms if m.group(1) in DIG and "scale(0.7" not in svg[max(0, m.start()-130):m.start()]]
                                elif kind == "power": c = [ms[i] for i in powers(svg) if ms[i].group(1) in DIG]
                                elif kind == "plus": c = [m for m in ms if m.group(1) == "2B"]
                                elif kind == "minus": c = [m for m in ms if m.group(1) == "2212"]
                                else: c = [m for m in ms if re.fullmatch(r"1D[0-9A-F]{3}", m.group(1))]
                                if not c: continue
                                m = c[0]; was = m.group(1)
                                new = {"plus": "2212", "minus": "2B"}.get(kind) or next((x for x in (DIG if kind in ("digit", "power") else sorted(x for x in bank if re.fullmatch(r"1D[0-9A-F]{3}", x))) if x != was and bank.get(x)), None)
                                if not new or not bank.get(new): continue
                                nth = [x.group(0) for x in ms[:ms.index(m)]].count(m.group(0))
                                rep = f"data-c=\"{new}\" d=\"{min(bank[new], key=len)}\""
                                cand[("formula", kind)].append({"id": id, "side": side, "what": f"{r["tex"]}: {was} -> {new}",
                                    "edits": [{"at": ["maths", key, "svg"], "op": "text", "find": m.group(0), "nth": nth, "replace": rep} for key in keys if q["maths"][key]["svg"] == svg]})
                        continue
                    lh = (w["objects"].get(o.get("id")) or {}).get("lh") or ""
                    for r, a in texts:                # (a digit in a script run, any face)
                        if (r.get("sup") or r.get("sub")) and re.search(r"[0-9]", r["s"]):
                            i = re.search(r"[0-9]", r["s"]).start(); n = "7" if r["s"][i] != "7" else "4"
                            cand[("script", "digit")].append({"id": id, "side": side, "what": r["s"], "edits": [{"at": a + ["s"], "op": "text", "find": r["s"], "nth": 0, "replace": r["s"][:i] + n + r["s"][i+1:]}]})
                    if len(lh) < 12: continue
                    t = max(set(lh), key=lh.count)
                    if lh.count(t) < 0.9 * len(lh): continue
                    fonts = {r.get("font") for r, _ in texts}
                    cls = {("1", None): "house-in-place" if house else None, ("0", None): "other-reset", ("m", "scheme"): "scheme", ("t", "serif"): "serif"}.get((t, next(iter(fonts)) if len(fonts) == 1 else "?"))
                    if not cls: continue
                    for r, a in texts:                # (a bold word drawn regular)
                        if r.get("b") and re.search(r"[A-Za-z]{3}", r["s"]):
                            cand[("bold", "lost")].append({"id": id, "side": side, "what": f"{r['s'][:60]} bold -> regular", "edits": [{"at": a + ["b"], "op": "set", "from": r["b"], "to": None}]})
                            break
                    for kind in ("digit", "letter", "del_mid", "del_last"):
                        r, a = (texts[-1] if kind == "del_last" else next(((r, a) for r, a in texts if re.search(r"[0-9]" if kind == "digit" else r"[a-z]{3}" if kind == "letter" else r"\S+ \S+ \S+ \S+", r["s"]) and not (r.get("sup") or r.get("sub"))), (None, None))) if texts else (None, None)
                        if r is None: continue
                        s = r["s"]
                        if kind == "digit": i = re.search(r"[0-9]", s).start(); new = s[:i] + ("7" if s[i] != "7" else "4") + s[i+1:]
                        elif kind == "letter":
                            i = re.search(r"[a-z]{3}", s).start() + 1; new = s[:i] + ("o" if s[i] != "o" else "e") + s[i+1:]
                        else:
                            ws = s.split(" ")
                            if len(ws) < 4: continue
                            j = len(ws) // 2 if kind == "del_mid" else len(ws) - 1
                            if kind == "del_last" and not re.search(r"\w", ws[j]): j -= 1
                            if not re.search(r"\w", ws[j]): continue
                            new = " ".join(ws[:j] + ws[j+1:])
                        cand[(cls, kind)].append({"id": id, "side": side, "what": f"{s[:60]} -> {new[:60]}", "edits": [{"at": a + ["s"], "op": "text", "find": s, "nth": 0, "replace": new}]})
            if side == "paper" and os.path.isdir(f"{Q}/{id}"):
                for fig in sorted(f for f in os.listdir(f"{Q}/{id}") if f.endswith(".svg")):
                    svg = open(f"{Q}/{id}/{fig}").read(); els = re.findall(r"<path [^>]*>", svg)
                    grey = any(lum(m) is not None and 150 <= lum(m) <= 230 for e in els for m in re.findall(r'fill="(#[0-9a-f]{6})"', e))
                    for i in range(1, len(els)) if grey else ():
                        st = re.search(r'stroke="(#[0-9a-f]{6})"', els[i])
                        if 'fill="none"' in els[i] and st and lum(st.group(1)) < 100 and 'fill="#ffffff"' in els[i - 1]:
                            cand[("picture", "line_lost")].append({"id": id, "side": side, "what": f"{fig}: a dark outline over a white box gone", "edits": [{"file": fig, "op": "text", "find": els[i], "nth": svg[:svg.index(els[i])].count(els[i]), "replace": ""}]})
                            break
            if side == "paper":
                if any(p.get("marks") for p in q.get("parts") or []):
                    i = next(i for i, p in enumerate(q["parts"]) if p.get("marks"))
                    cand[("marks", "part")].append({"id": id, "side": side, "what": f"part {i} marks {q["parts"][i]["marks"]} -> +1", "edits": [{"at": ["parts", i, "marks"], "op": "set", "from": q["parts"][i]["marks"], "to": q["parts"][i]["marks"] + 1}]})
                if q.get("type") == "written" and q.get("marks"):
                    cand[("marks", "total")].append({"id": id, "side": side, "what": f"marks {q["marks"]} -> +1", "edits": [{"at": ["marks"], "op": "set", "from": q["marks"], "to": q["marks"] + 1}]})
            else:
                fr = list((q.get("ms") or {}).items())
                if fr:
                    k, last = fr[-1]; h = last.get("h") or 0
                    texts = [o for o in last.get("objects") or [] if o.get("t") == "text" and o.get("y", 0) > 0.65 * h and len(" ".join(r.get("s", "") for p in o.get("paras") or [] for r in p["runs"]).split()) >= 3]
                    if texts and h >= 60 and len(last["objects"]) > len(texts):
                        cand[("cut", "ms")].append({"id": id, "side": side, "what": f"{k}: the lowest 35% of its text dropped ({len(texts)} texts)", "edits": [{"at": ["ms", k, "objects"], "op": "drop", "ids": [o["id"] for o in texts]}]})
    used = set(); LATER = {("bold", "lost"), ("picture", "line_lost")}
    for key in sorted(k for k in cand if k not in LATER) + sorted(k for k in cand if k in LATER):
        n = 0
        for s in cand[key]:
            if n >= PER or s["id"] in used: continue
            used.add(s["id"]); n += 1; seeds.append({"course": course, "cls": key[0], "kind": key[1], **s, "flagged": None})
    ctl = [i for i in ids if i not in used and all(not s["why"] and not s.get("malformed") for s in todo[i].values())][:6]
    controls[course] = sorted(ctl)
    print(course, {f"{a}/{b}": min(len(v), PER) for (a, b), v in sorted(cand.items())})
json.dump({"seeds": seeds, "controls": controls}, open(OUT, "w"), ensure_ascii=False, indent=1)
print(len(seeds), "seeds;", sum(len(v) for v in controls.values()), "controls")
