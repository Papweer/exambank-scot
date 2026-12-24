"""Builds the website into site/build/, a static site to serve as it is (site/serve.py here, Cloudflare Workers:
site/publish.py):
    build/index.html                       the page: the app's every address (/<course>/<page>/…) opens it, so a
                                           host serves it at any address without a file
    build/_headers                         how long browsers keep the files (Cloudflare Workers reads it): a year for
                                           those fetched with ?v=, the rest checked again on every visit
    build/_redirects                       the addresses moved (Workers reads it): a course's start page's old one
    build/robots.txt                       every address open to search engines (the app's own, APP_ONLY, kept
                                           out of the results by _headers' noindex, which they must crawl to see),
                                           and the sitemap
    build/sitemap.xml, build/sitemaps/     an index of a sitemap per course: its pages and every question, dated
    build/<course>/question/<id>.html      a question's page (Workers serves it at /<course>/question/<id>, as
                                           site/serve.py does): its title, words and marking scheme for search
                                           engines, and the question in full, which the app reads of it wherever it
                                           draws the question: its drawings and its formulas' glyphs (of the dataset's
                                           glyph sheet, pipeline/tools/glyphsheet.ts: what its formulas <use>)
    build/<course>/course.json             the course's file (below) by a fixed name, which a question's page preloads
    build/app.<v>.js                       the list of courses with sqa-font's metrics and the MathJax tuning (SITE),
                                           the rendering core (js/core/, as CORE) and the app's scripts (js/, in order);
                                           app.js the same by a fixed name, which a question's page loads
    build/edit.<v>.js, edit.<v>.css        the question editor's scripts (EDITOR) and styles, loaded when it is first opened
    build/build.<v>.js, build.<v>.css      the paper builder's (BUILDER: its page, booklets, covers and PDFs), likewise
    build/app.<v>.css, app.css, fonts/     the app's stylesheets (css/), and sqa-font, sqa-scheme, sqa-code and sqa-serif
    build/ui-fonts/                        the pages' own fonts (UI_FONTS, from @fontsource in node_modules) and their
                                           licences (the SIL Open Font License), linked from About; and the fonts of
                                           typed Urdu and Chinese (SCRIPT_FONTS), listed in typed.json
    build/favicon.svg, favicon-32.png      the logo (settings.py's LOGO) as the tab's icon, and as a phone's home-screen icon
    build/og/<course>.png, og/start.png    the cards a shared link shows (og:image): a course's, and the start page's
    build/apple-touch-icon.png             (180 px, square: the phone rounds it)
    build/data/<course>/course.<v>.json    a course's index, taxonomy, typeset relationships (from the dataset:
                                           pipeline/tools/export-site.ts), its sheets and its questions' files
    build/data/<course>/search.<v>.json    its questions' search text, fetched when Browse's search is first used
    build/data/<course>/glyphs.<v>.json    its relationships' glyphs (of that sheet, {id: path}): the page holds them
                                           before drawing one (Browse's filters, a question's Formulas)
    build/data/<course>/principles.json    its marking principles, a set a course revision (the social subjects'), and their drawings:
                                           fetched with its first question
    build/data/<course>/res/<sheet>-<n>.png    the pages of its data and relationships sheets, and of its papers'
                                           supplementary sheets (<paper>-supp-<sheet>-<n>.png|jpg)
    build/mathjax/, build/mathlive/        MathJax 4 (TeX in, SVG out, the Termes font) and MathLive, from node_modules:
                                           loaded by the question editor the first time a formula is changed
    build/qrcode/                          the QR code maker (qrcode-generator), from node_modules: loaded the first
                                           time a share window shows a QR code
    build/pdf-lib/                         pdf-lib and its fontkit, from node_modules: loaded the first time the paper
                                           builder downloads a PDF (pdf.js)
Every file the page fetches carries a hash of its contents (in its name or ?v=), so a browser never mixes a new build
with files it kept from an old one; MathJax, MathLive, the QR code maker and pdf-lib (loaded by MathJax's loader, the
editor, the share windows and Download PDF) do not, and are checked again. A question's page (some 15,500 of them, a
gigabyte) names none, so a deploy uploads only those whose question changed: it loads app.js, app.css and its course's
file by their fixed names, checked again on every visit.
Addresses resolve against the page's <base href>, the site's root.
    .venv/bin/python site/build.py [--full]
A course's part (its data folder and its questions' pages) is linked from its last build (cache/site/courses/, here or
in another worktree) where nothing it is made from changed (course_key); --full builds every course again. The site's
own settings (its name, addresses and words) are in site/settings.py.
    python3 site/serve.py                  then open http://localhost:8100 (a tablet: this computer's address)
Questions, pictures and sheet pages taken off the site at their owners' request (site/hidden.json, kept by site/hide.py)
are left out: a question as if it had never been in the data (and a supplementary sheet or map only hidden questions
use with it), a picture or a sheet's page as a grey box its size saying it was removed.
"""
import base64
import functools
import hashlib
import html
import inspect
import io
import json
import os
import re
import shutil
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
import fontTools
import pymupdf
from fontTools import subset
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

from settings import NAME, CONTACT, MAKER, ISSUES, DONATE, DOMAIN, WORKERS_HOST, APP_ONLY, LAUNCHED, SECURITY, ROOT_HEADING, ROOT_TEXT, DESCRIPTION, LOGO, SHARED_NAMES, SECTION_NAMES_ONLY

SITE = Path(__file__).parent
ROOT = SITE.parent
OUT = SITE / "build"
HIDDEN = SITE / "hidden.json"                                    # {course: {questions: {id: why}, pictures: {src: why}, pages: {name: why}}} (site/hide.py)
CORE = ["fontmetrics", "maths", "mjtune", "layout", "rebreak", "frame", "compact", "piece", "scheme", "speech"]     # in dependency order
SCRIPTS = ["ui.js", "app.js", "zoomview.js", "zoom.js", "ink.js", "edmaths.js", "profiles.js", "bank.js", "nav.js", "themes.js", "browse.js", "calcmaths.js", "calculator.js", "practice.js",
           "paper.js", "library.js", "home.js"]
BUILDER = ["booklet.js", "builder.js", "pdf.js", "cover.js"]
EDITOR = ["editor.js", "edpointer.js", "edclip.js", "edtext.js", "edtables.js", "eddetails.js", "edparts.js", "edspace.js", "edpage.js"]
                                                                 # (one scope: a file's top level may use only those before it;
                                                                 #  the builder's, build.js, and the editor's, edit.js, loaded
                                                                 #  after app.js when each is first opened: PARTS)
STYLES = ["structure.css", "nav.css", "themes.css", "browse.css", "calculator.css", "practice.css", "library.css", "home.css", "ink.css"]
PARTS = {"builder": ("build", BUILDER, ["builder.css", "cover.css"]),      # (SITE.parts' name -> its files' name, its scripts and
         "editor": ("edit", EDITOR, ["editor.css"])}                       #  its stylesheets: each part's own classes, ed-, bd-, cv-)
MATHJAX = [("mathjax/startup.js", "startup.js"), ("mathjax/core.js", "core.js"), ("mathjax/input/tex.js", "input/tex.js"),   # (the loader,
           ("mathjax/input/tex/extensions", "input/tex/extensions"), ("mathjax/output/svg.js", "output/svg.js"),        #  TeX in, SVG
           ("@mathjax/mathjax-termes-font/svg.js", "termes/svg.js"), ("@mathjax/mathjax-termes-font/svg", "termes/svg")]  #  out: no menu or speech)
MATHLIVE = [("mathlive/mathlive.min.mjs", "mathlive.min.mjs"), ("mathlive/fonts", "fonts")]
QRCODE = [("qrcode-generator/qrcode.js", "qrcode.js")]
PDFLIB = [("pdf-lib/dist/pdf-lib.min.js", "pdf-lib.min.js"), ("@pdf-lib/fontkit/dist/fontkit.umd.min.js", "fontkit.umd.min.js")]
UI_FONTS = {"IBM Plex Sans": "ibm-plex-sans", "Noto Sans": "noto-sans", "Red Hat Text": "red-hat-text", "Literata": "literata",
            "Comic Neue": "comic-neue", "IBM Plex Mono": "ibm-plex-mono"}   # (Comic Neue for Comic Sans, which is Microsoft's)
                                                                 # the pages' fonts (themes.js TH_FONTS), served with the site
# The fonts of what a person types in a script the paper fonts lack (script_fonts), in the order a character is looked for:
# (family, package, its stylesheet for each weight, its licence)
SCRIPT_FONTS = [("Noto Nastaliq Urdu", "@fontsource/noto-nastaliq-urdu", {400: "400.css", 700: "700.css"}, "LICENSE"),
                ("LXGW WenKai", "lxgw-wenkai-webfont", {400: "lxgwwenkai-regular.css", 700: "lxgwwenkai-bold.css"}, "OFL.txt"),
                ("LXGW WenKai TC", "@fontsource/lxgw-wenkai-tc", {400: "400.css", 700: "700.css"}, "LICENSE")]
SCRIPTS_HELD = {*range(0x600, 0x700), *range(0x750, 0x780), *range(0x870, 0x900), *range(0x200C, 0x2010), *range(0xFB50, 0xFE00), *range(0xFE70, 0xFEFF),
                *range(0x2E80, 0xA000), *range(0xF900, 0xFB00), *range(0xFE30, 0xFE50), *range(0xFF00, 0xFFF0), *range(0x20000, 0x32000)}
UI_FACES = ["400", "500", "600", "700", "400-italic"]             # (the weights and styles the pages use)
UI_SUBSETS = ["latin", "latin-ext"]                              # (the pages' own words: no other script)
HASHED = ["app.*.js", "edit.*", "build.*", "app.*.css", "fonts/*", "ui-fonts/*", "data/*", "mathjax/glyphs.json"]   # what the page fetches by its hash: kept a year (_headers)
INDEX_KEYS = ["id", "v", "source", "also_in", "type", "section", "marks", "unit", "topics", "kind", "challenging", "in_spec",
              "formulas", "commands", "dated_note", "material", "answer", "ticks", "parts", "alternatives", "supp", "sources", "sources_h",
              "case_at", "faces", "criteria", "pegs", "units"]
# The characters each face's first file holds, the one a page fetches with the face: Latin, punctuation and spaces, the
# signs printed at two widths (each with its variation selectors: a sequence's two in one file) and the commonest others
# (questions using them, 2026-11-14: → 2.8%, Ω 1.9%, ℓ 1.1%, ✓ 0.7%, μ 0.6%; Δ θ λ ∙ also for their kerning). The rest
# (Greek, arrows, circled numbers…) is a second file the browser fetches only for a page that draws one of them
# (unicode-range: paper_fonts), 9% of questions; such a question waits for it (faces_of). No kerning pair may span
# the two files: a browser kerns within a file only (the build stops on one).
FONT_CORE = {*range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x2000, 0x2070), *range(0xFE00, 0xFE10),
             0x2212, 0x2192, 0x2126, 0x03A9, 0x2113, 0x03BC, 0x0394, 0x03B8, 0x03BB, 0x2219, 0x2713, 0x2717}


def bundle_core():
    """The core's ES modules as one script: each module a function scope returning its exports, imports read from
    the modules before it (the core's imports are all `import { … } from "./x.js"`)."""
    out = ["const CORE = {};"]
    for name in CORE:
        src = (SITE / "js" / "core" / f"{name}.js").read_text()
        src = re.sub(r'^import \{([^}]*)\} from "\./(\w+)\.js";',
                     lambda m: f"const {{{m.group(1)}}} = CORE.{m.group(2)};", src, flags=re.M)
        exports = re.findall(r"^export (?:async )?(?:function\*?|const|let) (\w+)", src, flags=re.M)
        src = re.sub(r"^export ", "", src, flags=re.M)
        out.append(f"CORE.{name} = (() => {{\n{src}\nreturn {{ {', '.join(exports)} }};\n}})();")
    return "\n".join(out)


def plural(n, word):
    return f"{n} {word}{'' if n == 1 else 's'}"


def data_uri(data, mime):
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


def version(data):
    """What a data file is fetched with (?v=): a hash of its contents."""
    return hashlib.sha256(data).hexdigest()[:10]


def removed(path):
    """A picture taken off the site: a grey box its size (its own units, as the question scales it) saying so."""
    with pymupdf.open(path) as doc:
        w, h = doc[0].rect.width, doc[0].rect.height
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.1f} {h:.1f}" width="{w:.1f}" height="{h:.1f}">'
            f'<rect x="0.5" y="0.5" width="{w - 1:.1f}" height="{h - 1:.1f}" fill="#f3f4f6" stroke="#9ca3af" stroke-dasharray="4 3"/>'
            f'<text x="{w / 2:.1f}" y="{h / 2:.1f}" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" '
            f'font-size="{min(w / 24, h / 3):.1f}" fill="#4b5563">Picture removed at its owner’s request</text></svg>')


def drawing(path):
    """A drawing for a paper file: the SVG's text, or a PNG's data URI (the converter decides by payload: a figure as a
    PNG where its SVG would be heavy, its photographs at the site's density: pipeline/render/svg.ts, pictures.ts)."""
    return path.read_text() if path.suffix == ".svg" else data_uri(path.read_bytes(), "image/png")


def figs_of(data, srcs, gone):
    """The drawings srcs names, for a paper file: {src: drawing}, a picture in gone removed"""
    return {s: removed(data / s) if s in gone else drawing(data / s) for s in sorted(srcs)}


def without_notes(v):
    """Data as the site reads it, without the notes kept in it for its makers (a key starting with "_", a profile's
    "why"): the published files hold no internal notes"""
    if isinstance(v, dict):
        return {k: without_notes(x) for k, x in v.items() if not k.startswith("_") and k != "why"}
    return [without_notes(x) for x in v] if isinstance(v, list) else v


def css_without_comments(src):
    """A stylesheet without its comments (they hold the site's notes), its strings kept"""
    return re.sub(r'("(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\')|/\*.*?\*/', lambda m: m.group(1) or "", src, flags=re.S)


def minified(src):
    """A script minified by esbuild (package.json's): every comment out (what the site publishes: a module's notes name the
    papers' fonts), its spaces out, its syntax shortened and its functions' own names
    shortened; its top level's names kept, since the site's scripts share one scope (app.js, build.js and edit.js) and the tests
    call them (the core's modules are function scopes, so theirs go short too). About 10% fewer bytes sent (Lighthouse,
    2026-11-04)."""
    return subprocess.run([str(ROOT / "node_modules" / ".bin" / "esbuild"), "--loader=js", "--minify", "--legal-comments=none"],
                          input=src, capture_output=True, text=True, check=True).stdout


def drawings_of(obj, out):
    if isinstance(obj, dict):
        if obj.get("t") == "img" and obj.get("src", "").startswith("q/"):
            out.add(obj["src"])
        for v in obj.values():
            drawings_of(v, out)
    elif isinstance(obj, list):
        for v in obj:
            drawings_of(v, out)


def additional(course, index, data):
    # The diagrams a paper offers again, as a copy at the back of a built paper (courses/<course>/additional.json, by hand:
    # {question id: [{part, from, object, kind}]}, docs/format.md): each entry's piece and objects checked here, so a question
    # re-exported otherwise stops the build rather than print the wrong drawing.
    path = ROOT / "courses" / course / "additional.json"
    if not path.exists():
        return {}
    entries, ids, wrong = json.loads(path.read_text()), {e["id"] for e in index}, []
    for qid, items in entries.items():
        if qid not in ids:
            continue                                     # (a question taken out of the site, hide.py's)
        q = json.loads((data / "q" / f"{qid}.json").read_bytes())
        for a in items:
            piece = q.get("pieces", {}).get(a.get("from") or a["part"])
            if piece is None:
                wrong.append(f"{qid}: no piece {a.get('from') or a['part']}")
                continue
            drawn = [o for o in piece.get("objects", []) if (o.get("t") == "group" and o.get("role") == "figure") or o.get("t") in ("table", "img")]
            picks = a.get("object", 1)
            for n in picks if isinstance(picks, list) else [picks]:
                if not 1 <= n <= len(drawn):
                    wrong.append(f"{qid} {a['part']}: object {n} of {len(drawn)}")
    if wrong:
        raise SystemExit(f"{path}: " + "; ".join(wrong))
    return {k: v for k, v in entries.items() if k in ids}


FACE_PREFIX = {"code": "Code", "serif": "Serif", "scheme": "Scheme"}   # (a run's face, as core/fontmetrics.js face names it)
GLYPHS = {}                                                      # (each face's characters: site/fonts/metrics.json)


def unglyphed(obj, found):
    """Each character a question's text sets in a face with no glyph for it, which a browser would draw in the device's
    own fallback font: found[(face, character)] counted"""
    if not GLYPHS:
        GLYPHS.update({f: set(m["adv"]) for f, m in json.loads((SITE / "fonts" / "metrics.json").read_text()).items()})
    if isinstance(obj, dict):
        runs = [r for k in ("runs", "given") if isinstance(obj.get(k), list) for r in obj[k]]   # (a paragraph's, a part's stated result)
        for run in runs:
            if isinstance(run, dict) and isinstance(run.get("s"), str):
                b, i = bool(run.get("b")), bool(run.get("i"))
                face = FACE_PREFIX.get(run.get("font"), "") + ("BoldItalic" if b and i else "Bold" if b else "Italic" if i else "Regular")
                for ch in run["s"]:
                    if ch not in GLYPHS.get(face, ()) and not ("\ufe00" <= ch <= "\ufe0f" or ch in "\n\t"):
                        found[(face, ch)] = found.get((face, ch), 0) + 1
        for v in obj.values():
            if isinstance(v, (dict, list)):
                unglyphed(v, found)
    elif isinstance(obj, list):
        for v in obj:
            unglyphed(v, found)


GLYPH = re.compile(r'<path id="(g[0-9a-f]{12})" d="([^"]*)"/>')   # (a glyph sheet's: pipeline/tools/glyphsheet.ts text)
USE = re.compile(r'<use href=\\?"#(g[0-9a-f]{12})')          # (a formula's glyph, in its SVG or that SVG in JSON)


def glyphs_of(text, sheet, what):
    """The glyphs the formulas in text (JSON) draw, of the course's sheet: {"glyphs": {id: path}}, or {} for none. Each
    page fetches only what it draws (a question uses a few of the hundreds a course's sheet holds: app.js addGlyphs)."""
    ids = sorted(set(USE.findall(text)))
    if lost := [i for i in ids if i not in sheet]:
        raise SystemExit(f"{what} draws glyphs its course's sheet lacks ({', '.join(lost[:3])}): export the course again")
    return {"glyphs": {i: sheet[i] for i in ids}} if ids else {}


def faces_of(q):
    """The faces a question's own page draws it in (its pieces' runs and slots, not its scheme's, whose faces a page
    fetches as it shows them), each with the characters it draws in that face outside FONT_CORE: {"font": "",
    "font b": "", "serif i": "θ"…}, keys a family (sqa-<family>) and b, i. A page waits for these before drawing it
    (app.js faces), so nothing is drawn in a fallback and drawn again."""
    found = {}
    def add(family, b, i, text=""):
        found.setdefault(f"{family}{' b' if b else ''}{' i' if i else ''}", set()).update(c for c in text if ord(c) not in FONT_CORE)
    def walk(o):
        if isinstance(o, dict):
            if o.get("t") == "slot":                     # (as ui.js fillSlots fills them: the number bold where not
                k = o.get("k")                           #  printed otherwise, a label italic where printed so, marks bold)
                if k == "num":
                    add(o.get("font", "font"), o.get("b", 1), 0)
                elif k in ("label", "key"):
                    add("font", 0, k == "label" and o.get("i"))
                elif k == "marks":
                    add("font", 1, 0)
            for k, v in o.items():
                if k == "runs" and isinstance(v, list):
                    for r in v:
                        add(r.get("font", "font"), r.get("b"), r.get("i"), r.get("s", ""))
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(q.get("pieces", {}))
    return {k: "".join(sorted(v)) for k, v in sorted(found.items())}


def write_questions(data, index, out, sheet, page, gone=(), missing=None):
    """A page per question (<id>.html, as page writes it: question_page), so a page fetches only the questions it
    draws: the question in full, its drawings and its formulas' glyphs ({q, figs: {src: drawing}, glyphs: {id: path}},
    a picture in gone removed; of the course's glyph sheet, sheet, only what the question draws), versioned by that
    data alone, so a change to the page's words leaves a copy a browser kept as good. Each index entry gets its
    question's version (v): a copy of it in someone's bank knows from it when the bank's question has changed, the letters of its sources
    (History's: its pieces "source:A" …), for the panel beside it before it loads, and whether its answer is ticked (a
    tick-box question's `ticks`), for the column beside it before it loads.
    Returns ({id: data's version}, the pages' total size, the largest's)."""
    out.mkdir(parents=True)
    files, sizes = {}, []
    extra = additional(data.name, index, data)
    for e in index:
        qid = e["id"]
        raw = (data / "q" / f"{qid}.json").read_bytes()
        q, srcs = json.loads(raw), set()
        if qid in extra:
            q["additional"] = extra[qid]
            raw += json.dumps(extra[qid]).encode()       # (its version with what it brings)
        e["v"] = version(raw)
        if letters := sorted(k[7:] for k in q.get("pieces", {}) if k.startswith("source:")):
            e["sources"] = letters                       # (and how tall they are together, pt: short ones shown one after
            e["sources_h"] = round(sum(q["pieces"][f"source:{n}"].get("h", 0) for n in letters))   #  another, app.js)
            if at := case_at(q["pieces"].get("source:case")):
                e["case_at"] = at                        # (where its case study or extract is printed: the questions sharing it)
        if q.get("ticks"):
            e["ticks"] = True
        e["faces"] = faces_of(q)
        drawings_of(q, srcs)
        if missing is not None:
            unglyphed(q, missing)
        figs = figs_of(data, srcs, gone)
        body = json.dumps({"q": q, "figs": figs, **glyphs_of(raw.decode(), sheet, qid)}, ensure_ascii=False, separators=(",", ":"))
        files[qid] = version(body.encode())              # (what the app asks for it by, and finds in it: a tab opened before
        text = page(e, q, body, files[qid]).encode()     #  a deploy never takes the next build's question for its own)
        (out / f"{qid}.html").write_bytes(text)
        sizes.append(len(text))
    return files, sum(sizes), max(sizes, default=0)


INK = {"path": ROOT / "cache" / "site" / "ink.json", "boxes": None, "new": False}   # (ink_box's, by a page's contents)


def ink_box(path):
    """Where a page has anything printed: (x0, y0, x1, y1) in pixels of it drawn grey on white at a pixel a point (MuPDF
    opens an SVG page and a picture alike: the export's vector pages and those kept as pictures), and that drawing's
    size (the whole page if blank). Remembered by the page's contents (drawing every page took ten seconds a build)."""
    if INK["boxes"] is None:
        INK["boxes"] = json.loads(INK["path"].read_text()) if INK["path"].exists() else {}
    key = hashlib.sha256(Path(path).read_bytes()).hexdigest()[:16]
    if key in INK["boxes"]:
        return INK["boxes"][key]
    with pymupdf.open(path) as doc:
        gray = doc[0].get_pixmap(colorspace=pymupdf.csGRAY, alpha=False)
    ink = np.frombuffer(gray.samples, np.uint8).reshape(gray.height, gray.stride)[:, :gray.width] < 200
    rows, cols = np.flatnonzero(ink.any(1)), np.flatnonzero(ink.any(0))
    box = (cols[0], rows[0], cols[-1] + 1, rows[-1] + 1) if len(rows) else (0, 0, gray.width, gray.height)
    INK["boxes"][key], INK["new"] = [[int(v) for v in box], [gray.width, gray.height]], True
    return INK["boxes"][key]


def save_inks():
    """ink_box's measures kept for the next build, where any are new"""
    if INK["new"]:
        INK["path"].parent.mkdir(parents=True, exist_ok=True)
        INK["path"].write_text(json.dumps(INK["boxes"]))


def res_url(course, out, name):
    """a file of a course's res/ as the page fetches it"""
    return f"data/{course}/res/{name}?v={version((out / name).read_bytes())}"


def with_margin(box, w, h):
    """what is printed on a page w by h, with a little margin kept round it"""
    x0, y0, x1, y1, pad = *box, round(w * 0.025)
    return [max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)]


def unprinted(data, pages, credits):
    """A supplementary sheet's acknowledgements but those a page of it the site shows already prints (Environmental
    Science's source booklets end with theirs: shown again under the sheet, they were said twice), by its text layer"""
    words = lambda t: re.sub(r"\W+", "", t).lower()
    shown = "".join(words(json.dumps(json.loads((data / pg["text"]).read_text()), ensure_ascii=False)) for pg in pages if pg.get("text"))
    return [c for c in credits if words(c["text"])[:40] not in shown]


def copy_text(course, data, page, stem, out):
    """A sheet page's text layer (the export's res/…text.json: its runs of text, where on the page and how big, for the
    site to lay over the page invisibly: app.js sheetText) copied beside it: its address, or None where it has none"""
    if not page.get("text"):
        return None
    shutil.copyfile(data / page["text"], out / f"{stem}.text.json")
    return res_url(course, out, f"{stem}.text.json")


VIEW = {"bytes": 2**20, "px": 2048, "dir": ROOT / "cache" / "site" / "views"}   # (view_copy's)


def view_copy(path, out, stem):
    """A page that is a picture of more than a MiB (an Ordnance Survey map: 7,000 px, 5-8 MB): a copy of it 2,048 px
    across beside it (<stem>-view.jpg), which the site shows until the page is drawn larger than that (app.js
    fullCheck), and that copy's file name; None for any other page. Kept by the picture's contents (a map takes a
    second to draw small)."""
    if Path(path).suffix not in (".jpg", ".png") or Path(path).stat().st_size <= VIEW["bytes"]:
        return None
    cached = VIEW["dir"] / f"{hashlib.sha256(Path(path).read_bytes()).hexdigest()[:16]}.jpg"
    if not cached.exists():
        with pymupdf.open(path) as doc:
            s = VIEW["px"] / doc[0].rect.width
            pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(s, s), colorspace=pymupdf.csRGB, alpha=False)
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(pix.tobytes("jpg", jpg_quality=80))
    shutil.copyfile(cached, out / f"{stem}-view.jpg")
    return f"{stem}-view.jpg"


def picture_px(path):
    """A JPEG's or PNG's size in pixels, from its header (MuPDF gives a picture's size in points at its stated
    resolution, and decoding a map to count them takes most of a second)."""
    b = Path(path).read_bytes()
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", b[16:24])
    i = 2
    while i + 9 < len(b):                                 # (each segment's marker and length, to a frame's header)
        marker, size = b[i + 1], struct.unpack(">H", b[i + 2:i + 4])[0]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            h, w = struct.unpack(">HH", b[i + 5:i + 9])
            return w, h
        i += 2 + size
    raise ValueError(f"{path}: no size in its header")


def sheet_pages(data, order):
    """Every page of a course's sheets and supplementary sheets, by the name the build gives it (its file's stem in res/:
    "data-sheet-2", "modern_2026-supp-map-1"), as hidden.json's pages name them (site/hide.py)"""
    names = []
    for entry in order:
        m = json.loads((data / "res" / f"{entry['id'] if isinstance(entry, dict) else entry}.json").read_text())
        names += [f"{m['id']}-{n}" for n in range(1, len(m["pages"]) + 1)]
    for path in sorted((data / "res").glob("*-supp.json")):
        names += [f"{path.stem}-{Path(pg['src']).stem}" for s in json.loads(path.read_text())["sheets"] for pg in s["pages"]]
    return names


def copy_page(data, src, out, stem, off):
    """A sheet's page copied into res/ as <stem> and its extension; one taken off the site (off: hidden.json's pages) a
    grey box its size saying so, as a removed picture is (removed) -> its file's name"""
    if stem in off:
        (out / f"{stem}.svg").write_text(removed(data / src))
        return f"{stem}.svg"
    shutil.copyfile(data / src, out / f"{stem}{Path(src).suffix}")
    return f"{stem}{Path(src).suffix}"


def write_sheets(course, data, order, out, off=()):
    """The course's sheets (each res/<sheet>.json: its title and pages, a page an image), in the order a paper prints
    them, their pages copied beside the paper files: [{id, title, pages: [{src: url?v=, text, crop, aspect}]}]. A page's crop
    is the part of it Practice shows, as fractions of the page (x0, y0, x1, y1), and aspect that part's
    width over its height: what is printed with a little margin round it, as wide across every page of a sheet (its
    pages at one size) and as tall as each page's own."""
    out.mkdir(parents=True)
    sheets = []
    for entry in order:                                    # (an id, or {id, separate}: a sheet the SQA issues apart)
        sid = entry["id"] if isinstance(entry, dict) else entry
        m = json.loads((data / "res" / f"{sid}.json").read_text())
        apart = bool(m.get("separate") or (isinstance(entry, dict) and entry.get("separate")))
        pages = []
        for n, page in enumerate(m["pages"], 1):
            src = next(o["src"] for o in page["objects"] if o.get("t") == "img")
            stem = f"{m['id']}-{n}"
            name = copy_page(data, src, out, stem, off)
            pages.append((res_url(course, out, name), *ink_box(out / name), None if stem in off else copy_text(course, data, page, stem, out)))
        x0, x1 = min(b[0] for _, b, _, _ in pages), max(b[2] for _, b, _, _ in pages)
        crops = []
        for url, (_, y0, _, y1), (w, h), text in pages:
            box = with_margin((x0, y0, x1, y1), w, h)
            crops.append({"src": url, "crop": [round(box[0] / w, 4), round(box[1] / h, 4), round(box[2] / w, 4), round(box[3] / h, 4)],
                          "aspect": round((box[2] - box[0]) / (box[3] - box[1]), 4), **({"text": text} if text else {})})
        sheets.append({"id": m["id"], "title": m["title"], "pages": crops, **{k: m[k] for k in ("edition", "older") if k in m}, **({"separate": True} if apart else {})})
    return sheets


def shared_names(cid, family):
    """What a course's shared texts are called: {exam section: name, "": any other} (settings.py)"""
    found = next(SHARED_NAMES[k] for k in (cid, cid.split("-", 1)[1], family, "") if k in SHARED_NAMES)
    return found if isinstance(found, dict) else {"": found}


def site_profile(cid, profile):
    """A course's profile as the site reads it: without its notes, and its sections by name where settings.py says so"""
    profile = without_notes(profile)
    if cid in SECTION_NAMES_ONLY:
        profile["section_numbers"] = False
        for s in profile["series"] if SECTION_NAMES_ONLY[cid] else []:
            s["part_names"] = SECTION_NAMES_ONLY[cid]
    return profile


def case_at(piece):
    """Where a question's case study or extract is printed ("13:216": its paper's page, its top's y), the same for every
    question sharing it, or None"""
    src = (piece or {}).get("source") or []
    return f'{src[0]["page"]}:{round(src[0]["at"][1])}' if src else None


def write_supps(course, data, out, off=(), gone=()):
    """Each paper's supplementary sheets (res/<paper>-supp.json, pipeline/tools/export-site.ts), their pages copied
    beside the course's sheets: {paper: [{n, title, for, spread, map, pages: [{src: url?v=, full, text, crop, aspect, w,
    turn, head, size}], credits}]}, but for a sheet only hidden questions use (gone: (paper, n)), and a page taken off the site (off)
    drawn as a grey box. A page's crop is what is printed with a little margin round it, as fractions of the page (a
    page of a spread keeps its edge at the fold, so its picture meets the other page's); head, where its printed
    heading is (fractions of the page: the builder prints its own over it, the paper's numbers being its own). A page
    that is a large picture is shown from a smaller copy (src; full, the picture: view_copy); w, its crop's width as read
    (turned upright) in pt; a map's (Geography's Ordnance Survey maps) has its printed size in pt, for the builder's PDF
    of it."""
    out.mkdir(parents=True, exist_ok=True)
    found = {}
    for path in sorted((data / "res").glob("*-supp.json")):
        m = json.loads(path.read_text())
        sheets = []
        for s in m["sheets"]:
            if (m["paper"], s["n"]) in gone:
                continue
            pages, crops = [], []
            for k, pg in enumerate(s["pages"]):
                name = copy_page(data, pg["src"], out, f"{path.stem}-{Path(pg['src']).stem}", off)
                ink, (w, h) = ink_box(out / name)
                box = with_margin(ink, w, h)
                if s["spread"]:                           # (the fold's edge kept: the picture runs across it)
                    box[2 if k == 0 else 0] = w if k == 0 else 0
                crops.append(([box[0] / w, box[1] / h, box[2] / w, box[3] / h], w, h, name))
            if s["spread"]:                               # (a spread's pages one height, from the top of either's ink
                top, foot = min(c[0][1] for c in crops), max(c[0][3] for c in crops)    # to the foot: they meet)
                crops = [([c[0][0], top, c[0][2], foot], *c[1:]) for c in crops]
            for pg, (crop, w, h, name) in zip(s["pages"], crops):
                hid = Path(name).stem in off
                text, view = (None, None) if hid else (copy_text(course, data, pg, Path(name).stem, out), view_copy(out / name, out, Path(name).stem))
                url = lambda n: res_url(course, out, n)
                if view:                                  # (a large picture's pixels across the page as shown: how far
                    pw, ph = picture_px(out / name)       #  it zooms, zoomview.js frSheet)
                    across = round((crop[3] - crop[1]) * ph if (pg["turn"] or 0) % 180 else (crop[2] - crop[0]) * pw)
                pages.append({"src": url(view or name), **({"full": url(name), "px": across} if view else {}), **({"text": text} if text else {}),
                              "crop": [round(v, 4) for v in crop], **({"page": pg["page"]} if "page" in pg else {}),
                              "aspect": round((crop[2] - crop[0]) * w / ((crop[3] - crop[1]) * h), 4), "turn": pg["turn"],
                              "w": round((crop[3] - crop[1]) * h if (pg["turn"] or 0) % 180 else (crop[2] - crop[0]) * w, 1),
                              **({"head": [round(pg["head"][0] / pg["w"], 4), round(pg["head"][1] / pg["h"], 4),
                                           round(pg["head"][2] / pg["w"], 4), round(pg["head"][3] / pg["h"], 4)]} if pg.get("head") else {}),
                              **({"size": [pg["w"], pg["h"]]} if s.get("map") else {})})
            credits = unprinted(data, [pg for pg in s["pages"] if f"{path.stem}-{Path(pg['src']).stem}" not in off], s.get("credits") or [])   # (a page taken down prints nothing)
            sheets.append({**{k: s[k] for k in ("n", "title", "for", "spread")}, **({"title": "Passages"} if s["title"] == "Text" else {}), **({"map": True} if s.get("map") else {}), "pages": pages,
                           **({"credits": credits} if credits else {})})   # (the acknowledgements its booklet prints for it)
        found[m["paper"]] = sheets
    return found


WORKERS_FILES, WORKERS_FILE_BYTES = 100_000, 25 * 2**20    # (Cloudflare Workers Paid's static assets: files a version, bytes a file)


def classified(cid):
    """Whether any of the course's questions has a topic: a course not yet classified is not built."""
    return any(e.get("topics") for e in json.loads((SITE / "data" / cid / "index.json").read_text()))


def check_limits(out):
    """The build fails where Workers would refuse it: more files than a version takes, or a file larger
    than one may be."""
    files = [p for p in out.rglob("*") if p.is_file()]
    big = [p for p in files if p.stat().st_size > WORKERS_FILE_BYTES]
    if len(files) > WORKERS_FILES or big:
        raise SystemExit(f"Over Workers' limits: {len(files)} files (at most {WORKERS_FILES})"
                         + "".join(f"; {p.relative_to(out)} {p.stat().st_size / 2**20:.1f} MiB (at most 25)" for p in big))


def question_dates():
    """{(course, id): the date of the last commit that changed the question's files in the dataset}, from one git log
    (publish.py publishes no uncommitted site/data, so these are what is live; a question not yet committed has none)"""
    log = subprocess.run(["git", "log", "--format=%x00%cs", "--name-only", "--no-renames", "--", "site/data"],
                         cwd=ROOT, capture_output=True, text=True).stdout
    dates, day = {}, None
    for line in log.splitlines():
        if line.startswith("\0"):
            day = line[1:]
        elif (parts := line.split("/"))[3:4] == ["q"] and len(parts) > 4:   # (site/data/<course>/q/<id>.json, or <id>/ its drawings;
            dates.setdefault((parts[2], parts[4].removesuffix(".json")), day)   #  the newest commit first)
    return dates


QUESTION_PAGES_SINCE = "2026-11-16"   # (the day a question's address first served its own page, not the start page's)


def write_sitemap(out, courses):
    """sitemap.xml, an index of a sitemap per course (sitemaps/<course>.xml, so Search Console reports each course apart)
    and one of the start page: each course's start page, Browse and Practice, and every question's page (hidden ones
    left out: the built index), at the site's domain, each dated by its question's last change, none before its page was
    its own (a course's pages by its newest question's)."""
    def urlset(urls):
        return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                + "".join(f"  <url><loc>{html.escape(u)}</loc>{f'<lastmod>{d}</lastmod>' if d else ''}</url>\n" for u, d in urls) + "</urlset>\n")
    dates, site = question_dates(), f"https://{DOMAIN}"
    (out / "sitemaps").mkdir()
    maps = {"start": [(f"{site}/", None)]}
    for c in courses:
        idx = json.loads((out / "data" / c["id"] / f"course.{c['v']}.json").read_text())["index"]
        qs = [(f"{site}/{c['id']}/question/{e['id']}", max(d, QUESTION_PAGES_SINCE) if (d := dates.get((c["id"], e["id"]))) else None) for e in idx]
        newest = max((d for _, d in qs if d), default=None)
        maps[c["id"]] = [(f"{site}/{c['id']}{p}", newest) for p in ("", "/browse", "/practice")] + qs
    for name, urls in maps.items():
        (out / "sitemaps" / f"{name}.xml").write_text(urlset(urls))
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                     + "".join(f"  <sitemap><loc>{site}/sitemaps/{name}.xml</loc></sitemap>\n" for name in maps) + "</sitemapindex>\n")


def write_search(data, off, out):
    """A course's search text into search.<v>.json, but for the questions left out (off): {words: {id: its own}, texts:
    [{k, s}] (the sheets and shared sources, each once: export-site's search_texts.json), of: {id: their places}}. A file
    of its own, as only a search uses it and every page of the course waits for the course's. Returns its version."""
    keep = lambda by_id: {k: v for k, v in by_id.items() if k not in off}
    shared = data / "search_texts.json"
    texts, of = (lambda d: (d["texts"], keep(d["of"])))(json.loads(shared.read_text())) if shared.exists() else ([], {})
    used = sorted({n for ns in of.values() for n in ns})      # (one only a hidden question uses: gone with it)
    search = {"words": keep(json.loads((data / "search.json").read_text())), "texts": [texts[n] for n in used], "of": {k: [used.index(n) for n in ns] for k, ns in of.items()}}
    text = json.dumps(search, ensure_ascii=False, separators=(",", ":")).encode()
    (out / f"search.{version(text)}.json").write_bytes(text)
    return version(text)


def build_course(course, out, template):
    """A course's data folder (in out/data/), its file by a fixed name too (<course>/course.json) and its questions'
    pages (in out/<course>/question/, of template: page_template's for a question); returns what the page lists of it."""
    cid, data, root = course["id"], SITE / "data" / course["id"], out
    out = out / "data" / cid
    out.mkdir(parents=True)
    hidden = json.loads(HIDDEN.read_text()).get(cid, {}) if HIDDEN.exists() else {}
    full = json.loads((data / "index.json").read_text())
    unclassified = {e["id"] for e in full if not e.get("topics")}          # (left out like a hidden question until classified)
    off, pages_off = set(hidden.get("questions", {})) | unclassified, set(hidden.get("pages", {}))
    index = [e for e in full if e["id"] not in off]
    uses = lambda es: {(e["source"]["paper"], n) for e in es for n in e.get("supp", [])}   # (the sheets questions use)
    taxonomy = json.loads((data / "taxonomy.json").read_text())
    profile = site_profile(cid, json.loads((data / "profile.json").read_text()))
    missing = {}
    sheet = dict(GLYPH.findall((data / "glyphs.svg").read_text())) if (data / "glyphs.svg").exists() else {}   # (export-site's)
    page = question_page(template, course, taxonomy, profile, index)
    files, size, largest = write_questions(data, index, root / cid / "question", sheet, page, set(hidden.get("pictures", {})), missing)
    if rels := glyphs_of(json.dumps(taxonomy.get("relationships", {})), sheet, f"{cid}'s relationships"):
        glyphs = json.dumps(rels["glyphs"], separators=(",", ":")).encode()   # (the relationships': a file of their own,
        (out / f"glyphs.{version(glyphs)}.json").write_bytes(glyphs)          #  fetched when one is first drawn, not with
                                                                              #  the course, whose every page it would hold up)
    rules = None
    if (data / "principles.json").exists():               # (its marking principles, a set a course revision, and their
        sets, srcs = json.loads((data / "principles.json").read_text()), set()   #  drawings: fetched with its first
        drawings_of(sets, srcs)                           #  question, app.js loadPrinciples)
        rules = json.dumps({**sets, "figs": figs_of(data, srcs, hidden.get("pictures", {}))}, ensure_ascii=False, separators=(",", ":")).encode()
        (out / "principles.json").write_bytes(rules)
    body = {
        "id": cid,
        "profile": profile,
        "shared_names": shared_names(cid, profile.get("family")),
        "index": [{**{k: e[k] for k in INDEX_KEYS if k in e},       # (a part's answer space and command words: the
                   "parts": [{k: v for k, v in p.items() if k not in ("space", "commands")} for p in e["parts"]]}   # full question's)
                  for e in index],
        "taxonomy": {k: taxonomy[k] for k in ("units", "topics", "kinds", "formulas", "moved") if k in taxonomy},
        "relationships": taxonomy.get("relationships", {}),
        "sheets": write_sheets(cid, data, profile.get("sheets", []), out / "res", pages_off),
        "supps": write_supps(cid, data, out / "res", pages_off, uses(full) - uses(index)),   # (a map only a hidden question uses: gone with it)
        "files": files,
        **({"glyphs": version(glyphs)} if rels else {}),
        "search": write_search(data, off, out),             # (its search text a file of its own: fetched when Browse's search is first used)
        **({"principles": version(rules)} if rules else {}),
    }
    text = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
    (out / f"course.{version(text)}.json").write_bytes(text)
    (root / cid / "course.json").write_bytes(text)
    print(f"  {cid}: {len(index)} questions, {size / 1e6:.1f} MB (largest {largest / 1e3:.0f} kB)"
          + f", {len(body['sheets'])} sheets"
          + (f"; not classified: {plural(len(unclassified), 'question')}" if unclassified else "")
          + (f"; hidden: {plural(len(hidden.get('questions', {})), 'question')}, {plural(len(hidden.get('pictures', {})), 'picture')}, {plural(len(pages_off), 'sheet page')}" if hidden else "")
          + ("; no glyph in its face (drawn in a fallback): " + ", ".join(f"{ch} U+{ord(ch):04X} ×{n} ({face})" for (face, ch), n in sorted(missing.items(), key=lambda x: -x[1])) if missing else ""))
    years = [year_of(e) for e in index]
    meta = {**{k: course[k] for k in ("id", "name", "level", "subject")}, "title": course_title(course), "v": version(text),
            "questions": len(index), "years": [min(years), max(years)]}   # (the site's start page's figures: renderRoot, start_page)
    return meta, {"index": index, "taxonomy": taxonomy, "series": profile.get("series") or []}


BUILT = ROOT / "cache" / "site" / "courses"                # (each course's part of the last build: course_built)


def git(*args):
    """git's NUL-separated answer (nothing outside a repository)"""
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True).stdout.split("\0")


def blobs(data="site/data"):
    """{path: git's hash of its contents} of the files course_key asks for, but for those changed since git read them"""
    at = ["-z", "--", data, "site/fonts/metrics.json", ":(glob)courses/*/additional.json"]
    changed = set(git("diff-files", "--name-only", *at))
    return {path: info.split()[1] for info, _, path in (line.partition("\t") for line in git("ls-files", "-s", *at)) if path and path not in changed}


def course_key(course, template, known):
    """A hash of all a course's part of the build is made from: build.py, the course's entry and what is hidden of it,
    its data's files and its additional diagrams (by their contents, so every worktree has the same key: known is
    blobs'), the glyphs' metrics, and what its questions' pages show of the site (template, NAME and DOMAIN) and its
    shared texts' and sections' names (SHARED_NAMES, SECTION_NAMES_ONLY)"""
    cid = course["id"]
    hidden = json.loads(HIDDEN.read_text()).get(cid, {}) if HIDDEN.exists() else {}
    h = hashlib.sha256(Path(__file__).read_bytes())
    h.update(json.dumps([course, hidden, template, NAME, DOMAIN, SHARED_NAMES, SECTION_NAMES_ONLY], sort_keys=True).encode())
    paths = sorted(os.path.join(d, f) for d, _, fs in os.walk(SITE / "data" / cid) for f in fs)   # (strings: Paths are slow
    for path in [*paths, str(ROOT / "courses" / cid / "additional.json"), str(SITE / "fonts" / "metrics.json")]:   #  for 50,000)
        if os.path.exists(path):
            name = os.path.relpath(path, ROOT)
            if not (blob := known.get(name)):
                text = Path(path).read_bytes()
                blob = hashlib.sha1(b"blob %d\0" % len(text) + text).hexdigest()   # (as git hashes it)
            h.update(f"{name}\0{blob}\n".encode())
    return h.hexdigest()


def link(src, dst):
    try:
        os.link(src, dst)
    except OSError:                                        # (out on another disk: publish.py's)
        shutil.copy2(src, dst)


def last_built(at):
    """built.json of a course's last build: {key, meta, info}, or {}"""
    try:
        return json.loads((at / "built.json").read_text())
    except (OSError, ValueError):
        return {}


@functools.cache
def elsewhere(folder):
    """A folder of this worktree (BUILT, FONT_PARTS') in each of the repository's others that has it"""
    trees = [Path(line.removeprefix("worktree ")) for line in git("worktree", "list", "--porcelain", "-z") if line.startswith("worktree ")]
    return [tree / folder.relative_to(ROOT) for tree in trees if tree != ROOT.resolve() and (tree / folder.relative_to(ROOT)).exists()]


def taken(cid, key, new):
    """A course's part linked into new from another worktree that built it with the same key -> its last_built, or {}"""
    for at in elsewhere(BUILT):
        if last_built(at / cid).get("key") == key:
            try:
                shutil.copytree(at / cid, new, copy_function=link)
                if last_built(at / cid).get("key") == key:
                    return last_built(new)
            except OSError:                                # (built again there meanwhile)
                pass
            shutil.rmtree(new, ignore_errors=True)
    return {}


def course_built(course, out, template, fresh, known):
    """build_course's part of out, linked from the course's last build (BUILT/<course>/), here or in another worktree,
    where course_key is the one it was made with, else built there first (fresh: built whatever the key)
    -> (build_course's, whether it was built)"""
    cid, key = course["id"], course_key(course, template, known)
    at, new, made = BUILT / cid, BUILT / f"{cid}.new", False
    kept = {} if fresh else last_built(at)
    if kept.get("key") != key:
        shutil.rmtree(new, ignore_errors=True)
        kept = {} if fresh else taken(cid, key, new)
        if not kept:
            meta, info = build_course(course, new, template)
            if course_key(course, template, blobs(f"site/data/{cid}")) != key:   # (its data written meanwhile: built again next time)
                key = None
            kept, made = {"key": key, "meta": meta, "info": info}, True
            (new / "built.json").write_text(json.dumps(kept, ensure_ascii=False))
        shutil.rmtree(at, ignore_errors=True)
        new.rename(at)
    for part in (Path("data") / cid, Path(cid)):
        shutil.copytree(at / part, out / part, copy_function=link)
    return (kept["meta"], kept["info"]), made


def package(path):
    """a package in node_modules"""
    found = ROOT / "node_modules" / path
    if not found.exists():
        raise SystemExit(f"{found.relative_to(ROOT)} is missing: run npm install")
    return found


def copy_scripts(out):
    """MathJax's TeX-to-SVG components with the Termes font's SVG data, MathLive with its fonts, the QR code maker and
    pdf-lib with fontkit, as the packages lay them out (npm install puts them in node_modules); a script's line naming a
    source map is taken out, as no map is served (the host would answer it with the page)."""
    for folder, files in [("mathjax", MATHJAX), ("mathlive", MATHLIVE), ("qrcode", QRCODE), ("pdf-lib", PDFLIB)]:
        for src, dst in files:
            a, b = package(src), out / folder / dst
            if a.is_dir():
                shutil.copytree(a, b, dirs_exist_ok=True)
            else:
                b.parent.mkdir(parents=True, exist_ok=True)
                if a.suffix == ".js":
                    b.write_bytes(re.sub(rb"\n?//# sourceMappingURL=\S*\s*$", b"\n", a.read_bytes()))
                else:
                    shutil.copyfile(a, b)


def write_licences(out):
    """The licence of each library and font the site serves, in build/licences/: the package's own file
    where it ships one; else its licence's text with the copyright it states (the QR code maker's file header, fontkit's
    package authors); for the KaTeX fonts MathLive brings, the SIL OFL their own name record gives; and for the Termes
    font's glyphs (TeX Gyre Termes Math, under the Apache-licensed package's code), the GUST Font License their own name
    record gives, with the LPPL it is an instance of (site/licences/). Returns [[what, its licence's name, its file's
    address]] for About."""
    nm = ROOT / "node_modules"
    pkg = lambda p: json.loads((nm / p / "package.json").read_text())
    mit = (nm / "pdf-lib" / "LICENSE.md").read_text().split("\n", 3)[3].strip()   # (MIT's words, after its title and copyright line)
    ofl = (nm / "@fontsource" / "literata" / "LICENSE").read_text()
    ofl = ofl[ofl.index("This Font Software is licensed"):]
    katex = TTFont(nm / "mathlive" / "fonts" / "KaTeX_Main-Regular.woff2")["name"].getDebugName(13).split("This Font Software")[0].strip()
    termes = TTFont(min((nm / "@mathjax" / "mathjax-termes-font" / "chtml" / "woff2").glob("*.woff2")))["name"].getDebugName(0)
    gfl = "\n\n".join((SITE / "licences" / f).read_text().strip() for f in ("GUST-FONT-LICENSE.txt", "lppl-1.3c.txt"))
    qr_head = (nm / "qrcode-generator" / "qrcode.js").read_text().split("\n//------", 1)[0]
    items = [("mathjax", f"MathJax {pkg('mathjax')['version']}, with its Termes font {pkg('@mathjax/mathjax-termes-font')['version']}", "Apache License 2.0",
              (nm / "mathjax" / "LICENSE").read_text()),
             ("termes", "The Termes font's glyphs (TeX Gyre Termes Math)", "GUST Font License", f"{termes}\n\n{gfl}"),
             ("mathlive", f"MathLive {pkg('mathlive')['version']}", "MIT License", (nm / "mathlive" / "LICENSE.txt").read_text()),
             ("katex-fonts", "The KaTeX fonts (with MathLive)", "SIL Open Font License 1.1", f"{katex}\n\n{ofl}"),
             ("pdf-lib", f"pdf-lib {pkg('pdf-lib')['version']}", "MIT License", (nm / "pdf-lib" / "LICENSE.md").read_text()),
             ("fontkit", f"@pdf-lib/fontkit {pkg('@pdf-lib/fontkit')['version']}", "MIT License",
              f"MIT License\n\nCopyright (c) Devon Govett (fontkit) and Andrew Dillon (@pdf-lib/fontkit), as the package names them\n\n{mit}"),
             ("phosphor", f"Phosphor Icons {pkg('@phosphor-icons/core')['version']} (the drawing tools' and the calculator's icons)", "MIT License",
              (nm / "@phosphor-icons" / "core" / "LICENSE").read_text()),
             ("tabler", f"Tabler Icons {pkg('@tabler/icons')['version']} (the site's icons)", "MIT License",
              (nm / "@tabler" / "icons" / "LICENSE").read_text()),
             ("qrcode", f"QR Code Generator for JavaScript {pkg('qrcode-generator')['version']}", "MIT License", f"{qr_head}\n\n{mit}"),
             ("pdf-bundles", "What pdf-lib's and fontkit's files roll in (pako, zlib, tslib, Node's buffer and stream for the browser, and others)",
              "MIT, Zlib, ISC, BSD-3-Clause and Apache 2.0 Licenses", (SITE / "licences" / "pdf-bundles.txt").read_text())]
    (out / "licences").mkdir()
    listed = []
    for name, what, licence, text in items:
        data = f"{what}: {licence}\n\n{text.strip()}\n".encode()
        (out / "licences" / f"{name}.txt").write_bytes(data)
        listed.append([what, licence, f"licences/{name}.txt?v={version(data)}"])
    return listed


def write_app(courses, out):
    """app.<v>.js and app.<v>.css, and the same as app.js and app.css (a question's page's: page_template); build.<v>.js,
    .css and edit.<v>.js, .css (the builder's and the editor's scripts and styles: app.js loads each part when it is first
    opened); and the fonts (sqa-font, sqa-scheme, sqa-code, sqa-serif); returns the names of app.<v>.js and app.<v>.css."""
    glyphs = (ROOT / "shared" / "mathjax" / "glyphs.json").read_bytes()   # (the editor's alone: fetched with MathJax, not
    (out / "mathjax").mkdir(exist_ok=True)                                 #  in every page's app.js)
    (out / "mathjax" / "glyphs.json").write_bytes(glyphs)
    ui, ui_faces = ui_fonts(out)
    typed = script_fonts(out)                                               # (before paper_fonts, which clears the cuts no font used)
    faces, files = paper_fonts(out)
    parts = {}
    for part, (stem, scripts, styles) in PARTS.items():
        js = minified("\n".join((SITE / "js" / f).read_text() for f in scripts)).encode()
        css = "\n".join(css_without_comments((SITE / "css" / f).read_text()) for f in styles).encode()
        parts[part] = {}
        for kind, data in (("js", js), ("css", css)):                     # (named by what they hold, as the data files are: a tab
            name = f"{stem}.{version(data)}.{kind}"                         #  from before a deploy finds them gone, app.js
            (out / name).write_bytes(data)                                  #  siteUpdated)
            parts[part][kind] = f"{name}?v={version(data)}"
    site = {"name": NAME, "domain": DOMAIN, "contact": CONTACT, "issues": ISSUES, "maker": MAKER, "donate": DONATE, "logo": LOGO, "courses": courses, "start": {"heading": ROOT_HEADING, "text": ROOT_TEXT},
            "parts": parts,                                                                  # (the builder's and the editor's {js, css})
            "fonts": ui,                                                                     # (the pages' fonts, the first the default)
            "typed": typed,                                                                  # (what is typed in Urdu or Chinese: ui.js typedFaces)
            "software": write_licences(out),                                                 # (the libraries and fonts served, with their licences: About)
            "faces": files,                                                                  # (sqa-font's, sqa-scheme's, sqa-code's and sqa-serif's files)
            "mathjax": {"style": json.loads((ROOT / "shared" / "mathjax" / "style.json").read_text()),   # (tuned as the converter
                        "glyphs": f"mathjax/glyphs.json?v={version(glyphs)}",                            #  tunes it)
                        "arrows": {c: g[2] for c, g in json.loads(glyphs)["arrows"].items()},
                        "tuning": (json.loads(ADV.read_text()) if (ADV := ROOT / "shared" / "mathjax" / "advances.json").exists() else {})}}
    # (the metrics as they are: "_" is a character there, not a note)
    site = {**without_notes(site), "metrics": json.loads((SITE / "fonts" / "metrics.json").read_text())}
    js = minified("\n".join([f"const SITE = {json.dumps(site, ensure_ascii=False, separators=(',', ':'))};", bundle_core(),
                              *((SITE / "js" / f).read_text() for f in SCRIPTS)])).encode()
    css = "\n".join([*faces, *ui_faces, *(css_without_comments((SITE / "css" / f).read_text()) for f in STYLES)]).encode()
    names = []
    for kind, data in (("js", js), ("css", css)):
        names.append(f"app.{version(data)}.{kind}")
        (out / names[-1]).write_bytes(data)
        (out / f"app.{kind}").write_bytes(data)
    return names


def paper_fonts(out):
    """sqa-font, sqa-scheme, sqa-code and sqa-serif into build/fonts/ -> (their @font-face rules, each face's TTF for the
    PDFs (pdf.js)). Each face is two WOFF2 files, FONT_CORE's characters and the rest, each on its unicode-range: a
    browser fetches the second only for text that needs it. None is preloaded: a page fetches the faces a question
    needs when it first draws one (app.js faces)."""
    (out / "fonts").mkdir()
    faces, files = [], {}
    kerning = json.loads((SITE / "fonts" / "metrics.json").read_text())
    for family, (face, weight, style) in [(f, s) for f in ("sqa-font", "sqa-scheme", "sqa-code", "sqa-serif") for s in
                                          [("Regular", "normal", "normal"), ("Bold", "bold", "normal"),
                                           ("Italic", "normal", "italic"), ("BoldItalic", "bold", "italic")]]:
        font = (SITE / "fonts" / f"{family}-{face}.woff2").read_bytes()   # (every browser the site runs in reads WOFF2)
        cmap = TTFont(io.BytesIO(font))["cmap"]          # (its characters and the variation selectors of its two-width signs)
        chars = set(cmap.getBestCmap()) | {sel for t in cmap.tables if t.format == 14 for sel in t.uvsDict}
        pairs = kerning[{"sqa-font": "", "sqa-scheme": "Scheme", "sqa-code": "Code", "sqa-serif": "Serif"}[family] + face].get("kern", {})
        if split := [p for p in pairs if len(p) == 2 and (ord(p[0]) in FONT_CORE) != (ord(p[1]) in FONT_CORE)]:
            raise SystemExit(f"{family} {face}: kerning pairs span its two files ({' '.join(split[:5])}): add their characters to FONT_CORE")
        for part, unicodes in (("", chars & FONT_CORE), ("-more", chars - FONT_CORE)):
            if not unicodes:
                continue
            data = font_part(font, unicodes)
            (out / "fonts" / f"{family}-{face}{part}.woff2").write_bytes(data)
            faces.append(f'@font-face {{ font-family: "{family}"; src: url("fonts/{family}-{face}{part}.woff2?v={version(data)}") format("woff2"); '
                         f"font-weight: {weight}; font-style: {style}; unicode-range: {unicode_range(unicodes)}; }}")
        ttf = (SITE / "fonts" / f"{family}-{face}.ttf").read_bytes()   # (the PDFs': a PDF embeds TrueType, not WOFF2)
        (out / "fonts" / f"{family}-{face}.ttf").write_bytes(ttf)
        files[f"{family}|{weight}|{style}"] = f"fonts/{family}-{face}.ttf?v={version(ttf)}"
    for old in set(FONT_PARTS["dir"].glob(f"*-{fontTools.version}.woff2")) - FONT_PARTS["used"]:   # (.venv's Python and the system's may differ in it)
        old.unlink()
    return faces, files


FONT_PARTS = {"dir": ROOT / "cache" / "site" / "fonts", "used": set()}   # (font_part's, by what each is cut from and how)


def font_part(woff2, unicodes):
    """a WOFF2 font cut to unicodes (its kerning and variation sequences among them kept) -> WOFF2, kept in
    FONT_PARTS by the font, the characters, this function and fontTools' version, or taken from another worktree's"""
    key = hashlib.sha256(woff2 + json.dumps([sorted(unicodes), inspect.getsource(font_part)]).encode()).hexdigest()[:16]
    cached = FONT_PARTS["dir"] / f"{key}-{fontTools.version}.woff2"
    FONT_PARTS["used"].add(cached)
    cached.parent.mkdir(parents=True, exist_ok=True)
    for at in [] if cached.exists() else elsewhere(cached.parent):
        if (at / cached.name).exists():
            link(at / cached.name, cached)
            break
    if cached.exists():
        return cached.read_bytes()
    font = TTFont(io.BytesIO(woff2), recalcTimestamp=False)   # (else each build stamps the time, so the same font is new each deploy)
    opts = subset.Options()
    opts.layout_features, opts.name_IDs, opts.name_languages, opts.notdef_outline = ["*"], ["*"], ["*"], True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=unicodes)
    sub.subset(font)
    buf = io.BytesIO()
    font.flavor = "woff2"
    font.save(buf)
    cached.write_bytes(buf.getvalue())
    return buf.getvalue()


def unicode_range(unicodes):
    """CSS's unicode-range of code points (U+20-7E, U+A0-17F, …)"""
    runs, out = sorted(unicodes), []
    for u in runs:
        if out and u == out[-1][1] + 1:
            out[-1][1] = u
        else:
            out.append([u, u])
    return ", ".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in out)


def ui_fonts(out):
    """The pages' own fonts (UI_FONTS) from their @fontsource packages, as published, into build/ui-fonts/: each face's
    WOFF2 files for UI_SUBSETS, with an @font-face for each on the package's unicode-range (a browser fetches a file only
    for text that uses it) and the default's text box (ui_line), and each family's licence. Returns [[family, its
    licence's address]] and the @font-face rules."""
    faces, fonts = [], []
    (out / "ui-fonts").mkdir()
    line = ui_line(next(iter(UI_FONTS.values())))
    for family, pkg in UI_FONTS.items():
        src = package(f"@fontsource/{pkg}")
        licence = (src / "LICENSE").read_bytes()
        (out / "ui-fonts" / f"{pkg}-LICENSE.txt").write_bytes(licence)
        fonts.append([family, f"ui-fonts/{pkg}-LICENSE.txt?v={version(licence)}"])
        for face in UI_FACES:
            if not (src / f"{face}.css").exists():               # (a weight or style the family has not: the browser takes its
                continue                                         #  nearest, or slants it)
            rules = re.findall(rf"/\* {pkg}-([a-z-]+)-(\d+)-(normal|italic) \*/\s*@font-face \{{[^}}]*?unicode-range: ([^;]+);", (src / f"{face}.css").read_text())
            for subset, weight, style, ranges in rules:
                if subset not in UI_SUBSETS:
                    continue
                name = f"{pkg}-{subset}-{weight}-{style}.woff2"
                font = (src / "files" / name).read_bytes()
                (out / "ui-fonts" / name).write_bytes(font)
                faces.append(f'@font-face {{ font-family: "{family}"; src: url("ui-fonts/{name}?v={version(font)}") format("woff2"); font-weight: {weight}; '
                             f"font-style: {style}; font-display: swap; unicode-range: {ranges}; {line} }}")
            if not any(subset in UI_SUBSETS for subset, *_ in rules):
                raise SystemExit(f"{family} {face}: no {' or '.join(UI_SUBSETS)} face in {src.relative_to(ROOT)}/{face}.css")
    return fonts, faces


def script_fonts(out):
    """SCRIPT_FONTS into build/ui-fonts/ as their packages cut them (10 to 60 KB a file), the last cut again to what no
    font before it holds, each on a unicode-range without the paper fonts' characters, and typed.json:
    [[unicode-range, the regular's file, the bold's]…], from which ui.js makes them faces of the paper fonts' families.
    Apart from app.css, as few pages need it. Returns {"faces": its address, "fonts": [[family, its licence's
    address]]}."""
    held = {u for f in (SITE / "fonts").glob("sqa-*.woff2") for u in TTFont(f, lazy=True).getBestCmap()}
    faces, fonts = [], []
    for family, pkg, sheets, licence in SCRIPT_FONTS:
        src, cuts, new = package(pkg), {}, set()
        for weight, sheet in sheets.items():
            for file, ranges in re.findall(r"""url\(['"]?\./(files/[^'")]+\.woff2)['"]?\).*?unicode-range: ([^;}]+)""", (src / sheet).read_text(), re.S):
                chars = {u for a, b in re.findall(r"U\+([0-9a-f]+)(?:-([0-9a-f]+))?", ranges, re.I) for u in range(int(a, 16), int(b or a, 16) + 1)}
                if chars := (chars & SCRIPTS_HELD) - held:
                    cuts.setdefault(frozenset(chars), {})[weight] = src / file
        for chars, files in cuts.items():
            if set(files) != {400, 700}:
                raise SystemExit(f"{family}: its regular and bold are cut differently")
            names = []
            for weight, file in files.items():
                data = font_part(file.read_bytes(), set(chars)) if family == SCRIPT_FONTS[-1][0] else file.read_bytes()
                (out / "ui-fonts" / file.name).write_bytes(data)
                names.append(f"ui-fonts/{file.name}?v={version(data)}")
            faces.append([unicode_range(chars), *names])
            new |= chars
        held |= new
        said = TTFont(file)["name"].getDebugName(0) if licence == "OFL.txt" else ""   # (this one's file names no copyright holder)
        words = f"{said}\n\n{(src / licence).read_text()}".strip().encode()
        (out / "ui-fonts" / f"{pkg.split('/')[-1]}-LICENSE.txt").write_bytes(words)
        fonts.append([family, f"ui-fonts/{pkg.split('/')[-1]}-LICENSE.txt?v={version(words)}"])
    data = json.dumps(faces, separators=(",", ":")).encode()
    (out / "ui-fonts" / "typed.json").write_bytes(data)
    return {"faces": f"ui-fonts/typed.json?v={version(data)}", "fonts": fonts}


def ui_line(pkg):
    """The default font's text box as each family's @font-face overrides it to: its ascent, descent and line gap, as a
    browser reads them (hhea's, or OS/2's typo metrics where the font says to use them), so every font's line of text is
    as tall and sits as the default's does. Its glyphs keep their own size and width."""
    f = TTFont(package(f"@fontsource/{pkg}") / "files" / f"{pkg}-latin-400-normal.woff2")
    em, os2, hhea = f["head"].unitsPerEm, f["OS/2"], f["hhea"]
    asc, desc, gap = (os2.sTypoAscender, -os2.sTypoDescender, os2.sTypoLineGap) if os2.fsSelection & (1 << 7) else (hhea.ascent, -hhea.descent, hhea.lineGap)
    return f"ascent-override: {asc / em:.2%}; descent-override: {desc / em:.2%}; line-gap-override: {gap / em:.2%};"


def write_icons(out):
    """The logo, white on black: favicon.svg (the tab's icon, a rounded square), favicon-32.png for a browser that takes
    no SVG, apple-touch-icon.png (a phone's home screen: square and opaque, the phone rounds its corners), logo-512.png
    (search engines': the start page's Organization)"""
    def icon(rx):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" rx="{rx}" '
                f'fill="#16181b"/><g transform="translate(3 3) scale(.75)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">'
                f'<path d="{LOGO["sheet"]}" fill="#fff" stroke="#fff"/><path d="{LOGO["fold"]}" fill="none" stroke="#16181b"/>'
                f'<path d="{LOGO["e"]}" fill="#16181b"/></g></svg>')
    (out / "favicon.svg").write_text(icon(6))
    for name, rx, px in [("favicon-32.png", 6, 32), ("apple-touch-icon.png", 0, 180), ("logo-512.png", 0, 512)]:
        doc = pymupdf.open(stream=icon(rx).encode(), filetype="svg")
        doc[0].get_pixmap(matrix=pymupdf.Matrix(px / 24, px / 24), alpha=bool(rx)).save(out / name)



# ---------- the cards a shared link shows (og:image): each course's, and the start page's for every other address (a
# question's too: what shows a link reads no script). Dark as the logo, the course's name, what it holds and its
# figures on the left, a stack of papers on the right, drawn as an SVG
# with its words as outlines of IBM Plex Sans (the pages' first font), and made a PNG as the icons are
CARD_W, CARD_H = 1200, 630
CARD_FONT = ROOT / "node_modules" / "@fontsource" / "ibm-plex-sans" / "files"
CARD_TEXT = {"brand": 32, "mark": 52, "name": 84, "long": [70, 58], "tag": 34, "fig": 48, "fig_word": 26, "gap": 60}   # px; a name "name" where it
                                                                 #  fits one line, else the first "long" size setting it in two
CARD_PAPER = 0.82                                                # the stack's scale: its front sheet 340 px wide at 1
CARD_TAG = "Past paper questions by topic, with marking schemes"


class CardFace:
    """A weight of IBM Plex Sans as outlines: each line's width, and its words as SVG paths on a baseline."""
    def __init__(self, weight):
        font = TTFont(CARD_FONT / f"ibm-plex-sans-latin-{weight}-normal.woff2")
        self.cmap, self.glyphs, self.em = font.getBestCmap(), font.getGlyphSet(), font["head"].unitsPerEm
        self.ascent, self.descent, self.paths = font["hhea"].ascent / self.em, font["hhea"].descent / self.em, {}

    def width(self, text, size, track=0):
        return sum(self.glyphs[self.cmap[ord(ch)]].width for ch in text) * size / self.em + track * size * len(text)

    def baseline(self, top, size, line):
        """A line box's baseline as a browser sets it: the font's ascent and descent centred in the line's height"""
        return top + (line - (self.ascent - self.descent) * size) / 2 + self.ascent * size

    def draw(self, text, size, x, y, fill, track=0):
        out, k = [], size / self.em
        for ch in text:
            name = self.cmap[ord(ch)]
            if name not in self.paths:
                pen = SVGPathPen(self.glyphs)
                self.glyphs[name].draw(pen)
                self.paths[name] = pen.getCommands()
            if self.paths[name]:
                out.append(f'<path transform="translate({x:.2f} {y:.2f}) scale({k:.5f} {-k:.5f})" d="{self.paths[name]}"/>')
            x += self.glyphs[name].width * k + track * size
        return f'<g fill="{fill}">{"".join(out)}</g>'

    def wrap(self, text, size, room, track=0):
        lines = []
        for word in text.split():
            if lines and self.width(f"{lines[-1]} {word}", size, track) <= room:
                lines[-1] += f" {word}"
            else:
                lines.append(word)
        return lines


def card_svg(faces, name, figures):
    """A card: the brand, the name and what it holds centred between it and the figures ([(figure, its word)…]), the
    papers on the right"""
    t, k = CARD_TEXT, CARD_PAPER
    regular, medium, semi, bold = (faces[w] for w in (400, 500, 600, 700))
    stack_w, stack_h = 340 * k, 437 * k
    stack_x = CARD_W - (72 + 24 * k) - stack_w                    # (its right margin, and the fanned sheets' room on its left)
    left, top, foot, room = 72, 64, CARD_H - 64, stack_x - 64 * k - 24 - 72
    out = []
    # the brand: the logo as the bar draws it (a ring round it) and the site's name beside it
    mark, ring = t["mark"], 2 * 24 / t["mark"]
    out.append(f'<g transform="translate({left} {top}) scale({mark / 24:.4f})"><rect x="{-ring}" y="{-ring}" width="{24 + 2 * ring}" height="{24 + 2 * ring}" rx="{5.28 + ring}" fill="#454649"/>'
               f'<rect width="24" height="24" rx="5.28" fill="#16181b"/><g transform="translate(3 3) scale(.75)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">'
               f'<path d="{LOGO["sheet"]}" fill="#fff" stroke="#fff"/><path d="{LOGO["fold"]}" fill="none" stroke="#16181b"/><path d="{LOGO["e"]}" fill="#16181b"/></g></g>')
    line = (semi.ascent - semi.descent) * t["brand"]
    out.append(semi.draw(NAME, t["brand"], left + mark + mark / 3, semi.baseline(top + (mark - line) / 2, t["brand"], line), "#fff"))
    # the figures along the foot, each its figure over its word
    word_line = (medium.ascent - medium.descent) * t["fig_word"]
    figs_top, x = foot - (t["fig"] + 8 + word_line), left
    for figure, word in figures:
        out.append(bold.draw(figure, t["fig"], x, bold.baseline(figs_top, t["fig"], t["fig"]), "#fff"))
        out.append(medium.draw(word, t["fig_word"], x, medium.baseline(figs_top + t["fig"] + 8, t["fig_word"], word_line), "#8b9097"))
        x += max(bold.width(figure, t["fig"]), medium.width(word, t["fig_word"])) + t["gap"]
    # the name and the line under it, centred between the brand and the figures
    track = -0.015
    size = next((px for px, most in [(t["name"], 1)] + [(px, 2) for px in t["long"]] if len(bold.wrap(name, px, room, track)) <= most), t["long"][-1])
    names, tags = bold.wrap(name, size, room, track), regular.wrap(CARD_TAG, t["tag"], room)
    gap = t["tag"] * .55
    y = top + mark + (figs_top - top - mark - (len(names) * size * 1.08 + gap + len(tags) * t["tag"] * 1.35)) / 2
    if y < top + mark + 16:                                      # (a name of three lines even at its smallest: too tall)
        raise SystemExit(f"{name}: its card's words reach its brand and figures (CARD_TEXT)")
    for words in names:
        out.append(bold.draw(words, size, left, bold.baseline(y, size, size * 1.08), "#fff", track))
        y += size * 1.08
    y += gap
    for words in tags:
        out.append(regular.draw(words, t["tag"], left, regular.baseline(y, t["tag"], t["tag"] * 1.35), "#c9ccd1"))
        y += t["tag"] * 1.35
    # the papers: two fanned behind the front sheet (solid, as the browser's group opacity over the ground gives them),
    # the front's lines kept clear of its fold
    def sheet(fill, shift=""):
        return (f'<g {shift}><g transform="scale({340 / 14:.4f}) translate(-5 -3)"><path d="{LOGO["sheet"]}" fill="{fill}" stroke="{fill}" stroke-width=".5" stroke-linejoin="round"/>'
                f'<path d="M14 2.6v5.4h5.4" fill="none" stroke="#16181b" stroke-width=".5" stroke-linejoin="round"/></g></g>')
    bars, y = [], 0
    for para in [[46], [62, 100, 94, 100, 70], [100, 88, 96, 52], [100, 94, 100, 60], [100, 80]]:
        for width in para:
            if y + 22 <= 357:
                bars.append(f'<rect x="34" y="{46 + y + 13}" width="{272 * width / 100:.1f}" height="9" rx="4.5" fill="#d5d8dd"/>')
            y += 22
        y += 22 if para == [46] else 26
    back, middle = sheet("#68696b", 'transform="translate(-46 18) rotate(-9 170 218.5)"'), sheet("#c3c3c4", 'transform="translate(-22 8) rotate(-4.5 170 218.5)"')
    out.append(f'<g transform="translate({stack_x:.2f} {(CARD_H - stack_h) / 2:.2f}) scale({k})">{back}{middle}{sheet("#fff")}{"".join(bars)}</g>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{CARD_W}" height="{CARD_H}" viewBox="0 0 {CARD_W} {CARD_H}"><rect width="{CARD_W}" height="{CARD_H}" fill="#16181b"/>{"".join(out)}</svg>'


def write_cards(out, built):
    """og/<course>.png, and og/start.png for the start page and every address without a page of its own ->
    {course or "": (its address with ?v=, what it says in words)}"""
    faces, cards, total, spans = {w: CardFace(w) for w in (400, 500, 600, 700)}, {}, 0, []
    (out / "og").mkdir()
    def card(key, name, figures, alt):
        doc = pymupdf.open(stream=card_svg(faces, name, figures).encode(), filetype="svg")
        png = doc[0].get_pixmap(alpha=False).tobytes("png")
        (out / "og" / f"{key}.png").write_bytes(png)
        return f"https://{DOMAIN}/og/{key}.png?v={version(png)}", alt
    for meta, info in built:
        index, taxonomy = info["index"], info["taxonomy"]
        years = sorted({year_of(e) for e in index})
        topics = sum(1 for t in taxonomy["topics"] if t.split(".")[0] in taxonomy["units"] and t.split(".")[0] != "OFF")
        span = f"{years[0]}–{years[-1]}"
        cards[meta["id"]] = card(meta["id"], meta["title"], [(f"{len(index):,}", "questions"), (str(topics), "topics"), (span, "papers")],
                                 f"{meta['title']}: {len(index):,} past paper questions in {topics} topics, {span}, with marking schemes")
        total, spans = total + len(index), spans + years[:1] + years[-1:]
    span = f"{min(spans)}–{max(spans)}"
    cards[""] = card("start", "N5, Higher and Advanced Higher", [(f"{total:,}", "questions"), (str(len(built)), "courses"), (span, "papers")],
                     f"{NAME}: {total:,} past paper questions for N5, Higher and Advanced Higher, {span}, with marking schemes")
    return cards

# ---------- the pages search engines read: each course's start page, Browse and Practice a file of its own
# (<course>/<page>.html, which Workers serves at /<course>/<page>, as site/serve.py does), and each question's (the file
# the app fetches it from: write_questions), titled and described in the words people search for ("higher physics
# question bank", "ah maths past papers", "n5 chemistry questions"), holding the page's words, which the app takes over
# as it starts. index.html, also what every other address is served, is the start's: the courses by level, its
# canonical address /.
TITLE_LEVEL = {"National 5": "N5", "Higher": "Higher", "Advanced Higher": "AH"}   # (as searched for)
TITLE_SUBJECT = {"Mathematics": "Maths"}


def course_title(c):
    """"Higher Physics", "AH Maths", "N5 Chemistry": the pages' titles (app.js's too, SITE.courses' title)"""
    return f"{TITLE_LEVEL.get(c['level'], c['level'])} {TITLE_SUBJECT.get(c['subject'], c['subject'])}"


def year_of(e):
    return int(re.search(r"\d{4}", e["source"]["paper"]).group())


def oldest_first(e):
    """The papers' order, oldest first (app.js oldestFirst): the year, the paper, its section by number (p2 before p10),
    the question"""
    src = e["source"]
    section = [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", src.get("section") or "")]
    return year_of(e), src["paper"], section, src["q"]


def question_name(e, series):
    """"2026 Paper 2 Question 7", "2010 Question 4 (Old Higher)": a question as its title names it (app.js's titleOf)"""
    y = year_of(e)
    s = next((x for x in series if e["source"]["paper"].startswith(f"{x['folder']}_") and x.get("from", 0) <= y <= x.get("to", 9999)),
             series[0] if series else {})
    n = (e["source"].get("section") or "").removeprefix("p")
    names = s.get("part_names") or []                      # (a part named, "Section C Biotechnology", "Reading"; else numbered)
    own = names[int(n) - 1] if n.isdigit() and 0 < int(n) <= len(names) else n
    kind = s.get("part_name") or "Paper"                   # (one for all its parts, or each part's: old Higher History's
    kind = (kind[int(n) - 1] if n.isdigit() and 0 < int(n) <= len(kind) else kind[-1]) if isinstance(kind, list) else kind   #  "Paper 1")
    part = "" if not n or (s.get("parts") or 1) < 2 else f" {own}" if re.match("[A-Z][a-z]", own) else f" {kind} {own}"
    return f"{y}{part} Question {e['source']['q']}" + (f" ({s.get('long') or s['tag']})" if s.get("tag") else "")


def short_topic(taxonomy, t):
    return re.split(r"[:;]", taxonomy["topics"].get(t, t))[0] if t else ""


def run_words(runs, tex=False):
    """A paragraph's words, as app.js's bkRuns reads them: a run holds its own spaces, so only a line's end or a tab adds
    one; a number raised on a number is a power ("^"). With tex, an equation is its TeX, as "\\( \\)"."""
    out = ""
    for k, r in enumerate(runs):
        if r.get("lb") or r.get("br") or r.get("tab"):
            out += " "
            continue
        if tex and r.get("tex"):
            out += f" \\({r['tex']}\\) "
            continue
        before = runs[k - 1] if k else {}
        power = r.get("sup") and not before.get("sup") and not before.get("sub") and out[-1:].isdecimal() and re.match(r"[\d+\-−–]", r.get("s") or "")
        out += ("^" if power else "") + (r.get("s") or "")
    return out


def words_of(pieces, tex=False):
    """The words of a question's pieces (or its scheme's), as app.js's bkWords reads them (with tex, as run_words)"""
    def words(o):
        if o.get("t") == "text":
            return [run_words(p["runs"], tex) for p in o["paras"]]
        kids = o["children"] if o.get("children") is not None else [c for cell in o.get("cells") or [] for c in cell.get("children") or []]
        return [w for c in kids for w in words(c)]
    text = " ".join(w for p in pieces.values() for o in p.get("objects") or [] for w in words(o))
    return re.sub(r"\s+", " ", re.sub("[\ufe00-\ufe0f]", "", text)).strip()


SUPERSCRIPT = str.maketrans("-0123456789", "⁻⁰¹²³⁴⁵⁶⁷⁸⁹")


def powers(text):                                          # (a power as printed, not search's "^": app.js pageHead's; TeX kept)
    return re.sub(r"(\\\(.*?\\\))|\^(-?[0-9]+)", lambda m: m.group(1) or m.group(2).translate(SUPERSCRIPT), text)


def excerpt(text, n=150):                                  # (its first words, cut at a word)
    text = " ".join(text.split())
    return text if len(text) <= n else text[:n].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def scheme_grounds():
    """Each colour scheme's page and text colours, as themes.js's THEMES gives them (each list's first, the default, also as
    "light" and "dark"): what page.html's first script colours the page with before app.js has run"""
    src, grounds = (SITE / "js" / "themes.js").read_text(), {}
    for mode in ("light", "dark"):
        block = re.search(rf"^  {mode}: \[\n(.*?)^  \],", src, re.M | re.S).group(1)
        schemes = re.findall(r'^    \["([\w-]+)", "[^"]*", "(#[0-9a-f]{6})", "(#[0-9a-f]{6})"', block, re.M)
        grounds[mode] = list(schemes[0][1:])
        grounds.update((i, [page, text]) for i, page, text in schemes)
    return grounds


def page_html(template, title, description, body, card, path=None, ld="", data=""):
    canon = f'<link rel="canonical" href="https://{DOMAIN}/{path}">\n<meta property="og:url" content="https://{DOMAIN}/{path}">' if path is not None else ""
    return (template.replace("/*TITLE*/", html.escape(title)).replace("/*DESCRIPTION*/", html.escape(description))
            .replace("/*CARD*/", html.escape(card[0])).replace("/*CARD_ALT*/", html.escape(card[1]))
            .replace("/*CANONICAL*/", canon).replace("/*LD*/", ld).replace("/*BODY*/", body).replace("/*DATA*/", data))


# What search engines read of the site as data (schema.org, as JSON-LD: a data block, which the browser never runs, so
# the Content-Security-Policy has nothing to allow): the start page the site's name and logo (WebSite, Organization:
# the name Google shows for it), a course's pages where they sit (BreadcrumbList, the site, the course, the page; app.js's
# pageHead the same for a question's, "ld-crumbs", and takes it off a page without one)
def ld_json(data, id=None):
    named = f' id="{id}"' if id else ""
    data = json.dumps({"@context": "https://schema.org", **data}, ensure_ascii=False, separators=(",", ":"))
    return f'<script type="application/ld+json"{named}>{data.replace("</", "<\\/")}</script>'


def crumbs(trail):
    """A BreadcrumbList of [(name, path)…] from the site's start"""
    return ld_json({"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i, "name": name, "item": f"https://{DOMAIN}/{path}"}
                                                                   for i, (name, path) in enumerate([("Home", ""), *trail], 1)]}, "ld-crumbs")


def site_line(cid, ct):
    """The line over a page's words: the site, the course's start page and its Browse"""
    esc = html.escape
    return f'<p class="pre-site"><a href="/">{esc(NAME)}</a> · <a href="/{cid}">{esc(ct)} question bank</a> · <a href="/{cid}/browse">All {esc(ct)} questions</a></p>'


def question_page(template, course, taxonomy, course_profile, index):
    """-> page(e, q, data, v): a question's page (write_questions), titled, described and placed as the app has it
    (app.js pageTitle, pageHead), holding its words and its marking scheme's (a multiple-choice question's answer) and
    its data (of version v) as a block the browser never runs (q-data, as app.js dataOf finds it). Nothing in it changes
    with another question: its course's file preloaded by its fixed name, its card without its version, said without
    its figures. It links the question before and after it in the papers (browse.js paperSteps), so a page changes also
    when a question beside it is added or taken down."""
    cid, ct, esc, series = course["id"], course_title(course), html.escape, course_profile.get("series") or []
    order = sorted(index, key=oldest_first)
    near = {e["id"]: (order[i - 1] if i else None, order[i + 1] if i + 1 < len(order) else None) for i, e in enumerate(order)}
    template = template.replace("/*PRELOAD*/", f'<link rel="preload" as="fetch" crossorigin href="{cid}/course.json">')
    card = (f"https://{DOMAIN}/og/{cid}.png", f"{ct}: past paper questions by topic, with marking schemes")
    def marks_of(m):
        m = float(m)
        return f"{f'{int(m) or ""}½' if m % 1 else int(m)} mark{'' if m == 1 else 's'}"
    shared = shared_names(cid, course_profile.get("family"))
    def by_part(q, side, section=None):
        """A paragraph for each of a side's pieces in reading order (ui.js orderedPieces, its sources after the stem),
        a part's led by its label ("(a)(i)") and ended by its marks, a source's by its name, with equations as TeX"""
        pieces, marks = q.get(side) or {}, {p["label"]: p.get("marks") for p in q.get("parts") or []}
        order = ["stem", *sorted(k for k in pieces if k.startswith("source:")), *marks]
        out = []
        for k in sorted((k for k in pieces if not pieces[k].get("same")), key=lambda k: order.index(k) if k in order else len(order)):
            words = powers(words_of({k: pieces[k]}, tex=True))
            source = k.removeprefix("source:") if k.startswith("source:") else None
            label = (shared.get(section, shared[""]) if source == "case" else f"Source {source}") if source else "".join(f"({x})" for x in k.split(".")) if k in marks else ""
            if words:
                out.append(f'<p>{f"<b>{esc(label)}</b> " if label else ""}{esc(words)}{f" ({marks_of(marks[k])})" if marks.get(k) else ""}</p>')
        return "".join(out)
    def page(e, q, data, v):
        name, topic = question_name(e, series), short_topic(taxonomy, (e["topics"] or [None])[0])
        words, lead = powers(words_of(q.get("pieces") or {})), f"{ct} {name}: "
        room, mcq = 158 - len(lead), e["type"] == "mcq"
        answer = (f'<p>The answer is {esc(e["answer"])}.</p>' if e.get("answer") else "") if mcq else by_part(q, "ms")
        body = (f'<div class="pre">{site_line(cid, ct)}<h1>{esc(ct)} {esc(name)}</h1><p>{marks_of(e["marks"])}{f" · {esc(topic)}" if topic else ""}</p>'
                f'{by_part(q, "pieces", e.get("section"))}<h2>{"Answer" if mcq else "Marking scheme"}</h2>{answer}'
                + "".join(f'<p><a href="/{cid}/question/{x["id"]}">{word} question: {esc(ct)} {esc(question_name(x, series))}</a></p>'
                          for x, word in zip(near[e["id"]], ("Previous", "Next")) if x) + '</div>')
        data = data.replace("</", "<\\/").replace("<!--", "<\\u0021--")   # (nothing in it ends the block, or opens a comment)
        at = f"{cid}/question/{e['id']}"
        return page_html(template, f"{ct} {name}{f' – {topic}' if topic else ''} | {NAME}",
                         lead + (f"{words[:words.rfind(' ', 0, room)]}…" if len(words) > room else words), body, card, at,
                         crumbs([(ct, cid), ("Browse", f"{cid}/browse"), (name, at)]),
                         f'<script type="application/json" id="q-data" data-v="{v}">{data}</script>')
    return page


def write_pages(out, template, meta, info, card):
    """A course's pages for search engines: its start page, Browse (every question by unit and topic, linked) and
    Practice, each showing the course's card where linked (write_cards)."""
    cid, ct, full, esc = meta["id"], meta["title"], meta["name"], html.escape
    named = full if full == ct else f"{full} ({ct})"           # (a Higher course's full name is its title: "Higher Physics" once)
    index, taxonomy = info["index"], info["taxonomy"]
    years = sorted({year_of(e) for e in index})
    span = f"{years[0]}–{years[-1]}" if years else ""
    units = taxonomy["units"]
    head = site_line(cid, ct)
    by_topic = {}
    for e in index:
        for t in e["topics"][:1]:
            by_topic.setdefault(t, []).append(e)
    topics = [t for t in taxonomy["topics"] if t in by_topic]
    (out / cid).mkdir(parents=True, exist_ok=True)
    say = f"{named} question bank: {len(index)} past paper questions from {span} SQA and Qualifications Scotland exams, sorted by topic, each with its marking scheme. Practise them, or build your own papers."
    unit_list = "".join(f"<li>{esc(name)}: {', '.join(esc(short_topic(taxonomy, t)) for t in topics if t.split('.')[0] == u)}</li>" for u, name in units.items()
                        if any(t.split(".")[0] == u for t in topics))
    pages = {
        "home": (f"{ct} Question Bank – Past Paper Questions by Topic | {NAME}", excerpt(say, 160),
                 f'{head}<h1>{esc(ct)} question bank</h1><p>{esc(say)}</p><h2>Topics</h2><ul>{unit_list}</ul>'
                 f'<p><a href="/{cid}/browse">Browse every {esc(ct)} question</a> · <a href="/{cid}/practice">Practise {esc(ct)} questions</a></p>'),
        "browse": (f"{ct} Past Paper Questions by Topic | {NAME}",
                   excerpt(f"All {len(index)} {named} past paper questions from {span}, by topic: {', '.join(units.values())}. Each with its marking scheme.", 160),
                   f'{head}<h1>{esc(ct)} past paper questions by topic</h1>' + "".join(
                       f'<h2>{esc(taxonomy["topics"][t])}</h2><ul>' + "".join(f'<li><a href="/{cid}/question/{e["id"]}">{esc(ct)} {esc(question_name(e, info["series"]))}</a></li>' for e in by_topic[t]) + "</ul>"
                       for t in topics)),
        "practice": (f"{ct} Practice Questions with Marking Schemes | {NAME}",
                     f"Practise {named} past paper questions: choose topics, answer them, and mark yourself against the marking schemes.",
                     f'{head}<h1>Practise {esc(ct)} questions</h1><p>Choose topics and how many questions, answer them, then mark yourself against the marking schemes.</p>'),
    }
    for page, (title, description, body) in pages.items():
        trail = [(ct, cid)] + ([] if page == "home" else [(page.capitalize(), f"{cid}/{page}")])   # (Browse, Practice: as the bar names them)
        at = cid if page == "home" else f"{cid}/{page}"    # (the start page at /<course>: <course>.html, beside its folder)
        (out / f"{at}.html").write_text(page_html(template, title, description, f'<div class="pre">{body}</div>', card, at, crumbs(trail)))


def start_page(template, courses, card):
    """index.html: the start, what every address without a page of its own is served: what the app's start page says
    (home.js renderRoot: its heading, its line and its figures), and the courses by level, linked. Its canonical address
    is /, so an address that is no page (one a search engine guessed from a question's text, "/kg/hr)") is the start
    page's copy, not a page of its own in the results; the app keeps it only where the address is / (pageHead)"""
    levels = {}
    for c in courses:
        levels.setdefault(c["level"], []).append(c)
    figures = (f"{sum(c['questions'] for c in courses):,} past paper questions · {len(courses)} courses · "
               f"{min(c['years'][0] for c in courses)}–{max(c['years'][1] for c in courses)}")
    body = (f'<div class="pre"><h1>{html.escape(ROOT_HEADING)}</h1><p>{html.escape(ROOT_TEXT)}</p><p>{figures}</p>' + "".join(
                f"<h2>{html.escape(level)}</h2><ul>" + "".join(f'<li><a href="/{c["id"]}">{html.escape(c["title"])} question bank</a></li>' for c in cs) + "</ul>"
                for level, cs in levels.items()) + "</div>")
    site = f"https://{DOMAIN}/"
    return page_html(template, f"{NAME} – SQA Past Paper Questions for N5, Higher and Advanced Higher", DESCRIPTION, body, card, path="",
                     ld=ld_json({"@graph": [{"@type": "WebSite", "@id": f"{site}#site", "name": NAME, "alternateName": DOMAIN, "url": site, "publisher": {"@id": f"{site}#org"}},
                                            {"@type": "Organization", "@id": f"{site}#org", "name": NAME, "url": site, "logo": f"{site}logo-512.png", "email": CONTACT}]}))


def page_template(app=None, courses=()):
    """page.html with its name in, and its two first scripts with their comments and lines out: the colours, each
    scheme's in (what it colours the page with), and the course's file fetched at once, each course's version in. Any
    page but a question's loads app.<v>.js and app.<v>.css (app: their names); a question's (app None) loads app.js and
    app.css, and has the second script's place for a link to its course's file (/*PRELOAD*/: question_page), so that it
    changes with its question alone -> (the template, its scripts' hashes: the Content-Security-Policy allows them by
    those)"""
    template = (SITE / "page.html").read_text().replace("/*NAME*/", NAME)
    colours, preload = re.findall(r"<script>(.*?)</script>", template, re.S)
    small = lambda src: minified(src).strip()
    colours_in = small(colours.replace("/*GROUNDS*/", json.dumps(scheme_grounds(), separators=(",", ":"))))
    preload_in = small(preload.replace("/*COURSES*/", json.dumps({c["id"]: c["v"] for c in courses}, separators=(",", ":"))))
    js, css = app or ("app.js", "app.css")
    template = (template.replace("/*JS*/", js).replace("/*CSS*/", css).replace(colours, colours_in)
                .replace(f"<script>{preload}</script>", f"<script>{preload_in}</script>" if app else "/*PRELOAD*/"))
    sha = lambda src: base64.b64encode(hashlib.sha256(src.encode()).digest()).decode()
    return template, [sha(colours_in), *([sha(preload_in)] if app else [])]


# The addresses moved since the launch (_redirects, as Workers reads it: a :name one part of a path), sent on for good
REDIRECTS = [("/:course/home", "/:course")]               # (a course's start page's old address)


def write_headers(out, hashes):
    """_headers, _redirects and robots.txt: what every answer carries (the pages' scripts allowed by their hashes), how
    long the hashed files are kept, the addresses moved, search engines' welcome"""
    allowed = " ".join(f"'sha256-{h}'" for h in sorted(set(hashes)))
    every = {**SECURITY, "Content-Security-Policy": SECURITY["Content-Security-Policy"].replace("script-src 'self'", f"script-src 'self' {allowed}"),
             **({} if LAUNCHED else {"X-Robots-Tag": "noindex"})}
    (out / "_headers").write_text("/*\n" + "".join(f"  {k}: {v}\n" for k, v in every.items())
                                  + "".join(f"/{path}\n  Cache-Control: public, max-age=31536000, immutable\n" for path in HASHED)
                                  + "".join(f"{path}\n  X-Robots-Tag: noindex\n" for path in [f"/:course/{page}{'*' if page.endswith('/') else ''}" for page in APP_ONLY] + ["/about"])   # (Cloudflare takes one * a rule, and :course one part; /about: the start page's About)
                                  + f"https://{WORKERS_HOST}/*\n  X-Robots-Tag: noindex\n")   # (the copy for networks blocking the domain: no search engine's)
    (out / "_redirects").write_text("".join(f"{old} {new} 301\n" for old, new in REDIRECTS))
    (out / "robots.txt").write_text("User-agent: *\nAllow: /\n"
                                    + (f"Sitemap: https://{DOMAIN}/sitemap.xml\n" if LAUNCHED else ""))


def main(out=OUT, fresh=False):
    """The site, into out (fresh: every course built again, none taken from its last build)."""
    out.mkdir(parents=True, exist_ok=True)
    for old in out.iterdir():                              # (nothing kept from an earlier build)
        shutil.rmtree(old) if old.is_dir() else old.unlink()
    question_template, question_hashes = page_template()
    data = [c for c in json.loads((SITE / "data" / "courses.json").read_text()) if (SITE / "data" / c["id"] / "index.json").exists()]
    listed = [c for c in data if classified(c["id"])]
    BUILT.mkdir(parents=True, exist_ok=True)
    known = blobs()
    built, made = zip(*[course_built(c, out, question_template, fresh, known) for c in listed]) if listed else ((), ())
    for gone in set(BUILT.iterdir()) - {BUILT / c["id"] for c in listed}:
        shutil.rmtree(gone)
    if kept := len(made) - sum(made):
        print(f"  {plural(kept, 'course')} as last built (nothing it is made from changed: course_key)")
    save_inks()
    courses = [meta for meta, _ in built]
    copy_scripts(out)
    app = write_app(courses, out)
    write_icons(out)
    cards = write_cards(out, built)
    template, hashes = page_template(app, courses)
    write_headers(out, question_hashes + hashes)
    if LAUNCHED:                                           # (every course's pages and questions, for search engines)
        write_sitemap(out, courses)
    for meta, info in built:
        write_pages(out, template, meta, info, cards[meta["id"]])
    (out / "index.html").write_text(start_page(template, courses, cards[""]))   # (the last file: tests/serve.mjs waits for it)
    print(f"{out}: app.js {(out / 'app.js').stat().st_size / 1e6:.2f} MB, build.js {next(out.glob('build.*.js')).stat().st_size / 1e6:.2f} MB, edit.js {next(out.glob('edit.*.js')).stat().st_size / 1e6:.2f} MB, {len(courses)} course(s)")
    check_limits(out)                                      # (after the page: a build over them still serves here, publish.py stops)


if __name__ == "__main__":
    main(fresh="--full" in sys.argv[1:])
