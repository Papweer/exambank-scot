"""A document's typographic profile, measured from all of its pages (docs/draft_redesign.md, stage A).

Every quantity the later stages compare against comes from here, so no stage carries a size, gap or pitch of its
own: the body face and size, the gap that separates words, the line pitch and paragraph spacing, the script sizes
and shifts, the thickness of rules, and the page furniture (text repeated at one place on many pages). Each value is
stored with the histogram it came from, so `convert_profile.py <source>` shows why it is what it is."""
import collections, json, os, re, statistics, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import load_pdf, CACHE_DIR
from typeset.glyphs import read_page

PROFILE_VERSION = 11
PROFILE_DIR = os.path.join(CACHE_DIR, "profile")

# glyphs typeset on one baseline share their origin's y to float precision; a script, a numerator or another line
# is shifted by at least a tenth of the size (over 0.6 pt in these papers). Half a point separates the two.
BASELINE_TOL = 0.5


def baseline_rows(glyphs, spaces=False):
    """horizontal glyphs grouped by baseline (within BASELINE_TOL) and sorted by x -> [[glyph...]]; space glyphs
    only when asked for"""
    rows = []
    for g in sorted((g for g in glyphs if not g.rot and (spaces or not g.is_space)), key=lambda g: (g.oy, g.x0)):
        if rows and abs(g.oy - rows[-1][0].oy) <= BASELINE_TOL:
            rows[-1].append(g)
        else:
            rows.append([g])
    for r in rows:
        r.sort(key=lambda g: g.x0)
    return rows


NUMBER_WORDS = r"(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty)"


def furniture_key(text):
    """text with its page numbers made alike: digits, and number words ('Page twenty-one')"""
    t = re.sub(r"\d", "#", text)
    return re.sub(rf"{NUMBER_WORDS}(-?{NUMBER_WORDS})*", "#", t, flags=re.I)


def segments(row, spaces):
    """a baseline row cut where glyphs leave a gap wider than `spaces` space widths"""
    out = [[row[0]]]
    for a, b in zip(row, row[1:]):
        if b.x0 - a.x1 > spaces * a.space:
            out.append([b])
        else:
            out[-1].append(b)
    return out


def hist(values, step):
    """{bin start: count} with bins of `step`"""
    h = collections.Counter(round(step * int(v / step + (0 if v >= 0 else -1)), 6) for v in values)
    return dict(sorted(h.items()))


def modes(h, n=3):
    return [k for k, _ in sorted(h.items(), key=lambda kv: -kv[1])[:n]]


# typeset spacings are discrete settings (word space, leading, space after a paragraph), so measured values form
# tight clusters; values closer than this (in units of the size or of a space width) belong to one cluster
CLUSTER_BREAK = 0.1
CLUSTER_MIN = 0.01             # a cluster holding less than this share of the values is noise (a stray line)


def clusters(values, lo, hi):
    """the clusters of the values in [lo, hi]: runs of sorted values with no step over CLUSTER_BREAK, the runs with at
    least CLUSTER_MIN of the values -> [(low, high, count)]"""
    vs = sorted(v for v in values if lo <= v <= hi)
    if not vs:
        return []
    runs = [[vs[0]]]
    for a, b in zip(vs, vs[1:]):
        (runs.append([b]) if b - a > CLUSTER_BREAK else runs[-1].append(b))
    return [(r[0], r[-1], len(r)) for r in runs if len(r) >= CLUSTER_MIN * len(vs)]


def measure(src):
    doc = load_pdf(src)
    fam_chars, size_chars, font_chars = collections.Counter(), collections.Counter(), collections.Counter()
    unknown_fonts = collections.Counter()
    gaps, spaced_gaps, pitches, scripts, thick = [], [], [], [], []
    furniture_seen = collections.defaultdict(set)
    digit_edges = collections.defaultdict(set)      # right edges of numbers standing alone: the marks column
    frame_votes = []
    page_ends = collections.defaultdict(list)         # page -> (furniture key, right end) of its body-size lines
    sizes0 = collections.Counter()
    for pno in range(len(doc)):
        for g in read_page(src, pno)[0]:
            if not g.is_space:
                sizes0[round(g.size, 1)] += 1
    body_guess = sizes0.most_common(1)[0][0] if sizes0 else 11
    pages = len(doc)
    for pno in range(pages):
        glyphs, shapes = read_page(src, pno)
        for g in glyphs:
            if g.is_space:
                continue
            font_chars[g.font] += 1
            if g.fam is None:
                unknown_fonts[g.font] += 1
            fam_chars[g.fam] += 1
            size_chars[(g.fam, round(g.size, 1))] += 1
        rows = baseline_rows(glyphs)
        # gaps between neighbouring glyphs of a row, in units of the font's space width; the content order says
        # whether a space glyph stood between them
        # (a gap holding a space glyph is measured across it: its whole width is the word gap)
        spaced = {(a.n, b.n) for a, s, b in zip(glyphs, glyphs[1:], glyphs[2:]) if s.is_space}
        for r in rows:
            for a, b in zip(r, r[1:]):
                d = b.x0 - a.x1
                if abs(a.size - b.size) < 0.05 and -0.5 * a.space < d < 10 * a.space:
                    if (a.n, b.n) in spaced:
                        spaced_gaps.append(d / a.space)
                    elif b.n == a.n + 1:
                        gaps.append(d / a.space)
        # line pitch: consecutive rows of one size that overlap horizontally
        for a, b in zip(rows, rows[1:]):
            sa, sb = a[0].size, b[0].size
            if abs(sa - sb) < 0.05 and min(a[-1].x1, b[-1].x1) > max(a[0].x0, b[0].x0) and len(a) > 3 and len(b) > 3:
                pitches.append((round(sa, 1), (b[0].oy - a[0].oy) / sa))
        # scripts: a smaller glyph right after a larger one, on another baseline
        by_n = sorted((g for g in glyphs if not g.rot and not g.is_space), key=lambda g: g.n)
        for a, b in zip(by_n, by_n[1:]):
            if b.size < a.size - 0.05 and abs(b.oy - a.oy) > BASELINE_TOL and -0.5 < b.x0 - a.x1 < a.space and abs(b.oy - a.oy) < a.size:
                scripts.append((round(b.size / a.size, 2), round((a.oy - b.oy) / a.size, 2)))
        for s in shapes:
            if s.kind in ("h", "v"):
                thick.append(round(s.y1 - s.y0 if s.kind == "h" else s.x1 - s.x0, 1))
            elif s.kind == "rect":
                thick.append(round(min(s.x1 - s.x0, s.y1 - s.y0), 1))
        # text frames: does one text object hold several lines (a frame), or is each line an object of its own?
        obj_rows = collections.defaultdict(set)
        for i, r in enumerate(rows):
            for g in r:
                obj_rows[g.seq].add(i)
        for i, r in enumerate(rows):
            if len(r) > 3 and abs(r[0].size - body_guess) < 0.15:
                frame_votes.append(any(len(obj_rows[g.seq]) >= 2 for g in r))
        for r in rows:
            for seg in segments(r, 3):
                text = "".join(g.c for g in seg)
                key = (furniture_key(text), round(seg[0].x0 / 4), round(seg[0].oy / 4))
                if len(seg) > 3 and abs(seg[0].size - body_guess) < 0.15:
                    page_ends[pno].append((key, seg[-1].x1, seg[0].x0))
                furniture_seen[key].add(pno)
                if re.fullmatch(r"\(?\d{1,2}\)?", text):
                    digit_edges[round(seg[-1].x1)].add(pno)
    body_fam = max((f for f in fam_chars if f not in ("symbol", "greek", "barcode", "dingbats", "mt-extra", "cambria-math", None)),
                   key=lambda f: fam_chars[f])
    body_size = max((s for f, s in size_chars if f == body_fam), key=lambda s: size_chars[(body_fam, s)])
    # word breaks: the gaps between glyphs of one word (kerning, tracking) form the cluster round 0; a word space is
    # what a space glyph spans (its lowest percentile, justified lines being the tightest), or, in a document set
    # without space glyphs, the next cluster up. The cut lies midway.
    gap_cl = clusters(gaps, -0.5, 3)
    intra = next((c for c in gap_cl if c[0] <= 0 <= c[1]), (0, 0, 0))
    if len(spaced_gaps) >= 100:
        word_low = sorted(spaced_gaps)[len(spaced_gaps) // 100]
    else:
        word_low = next((c[0] for c in gap_cl if c[0] > intra[1]), 1.0)
    word_gap = round((intra[1] + word_low) / 2, 3)
    # the widest word space: the upper edge of the cluster of word gaps (justified lines stretch them); a wider gap
    # separates two pieces of text set apart (a column, a label, a value set away from its equation)
    wg = spaced_gaps + [g for g in gaps if g >= word_gap]
    wcl = clusters(wg, word_gap, 10)
    mid = sorted(wg)[len(wg) // 2] if wg else 1.0
    word_high = next((c[1] for c in wcl if c[0] <= mid <= c[1]), max(1.0, mid))
    gap_h = hist(gaps, 0.05)
    # line pitch: the lowest cluster at or above one line is the leading inside a paragraph; the next cluster up is a
    # paragraph's (or a block's) first line; the cut lies midway between them
    body_pitches = [p for s, p in pitches if abs(s - body_size) < 0.15]
    pitch_h = hist(body_pitches, 0.05)
    pcl = clusters(body_pitches, 1.0, 4.0)
    lead = statistics.median([p for p in body_pitches if pcl[0][0] <= p <= pcl[0][1]]) if pcl else None
    para_cut = round((pcl[0][1] + pcl[1][0]) / 2, 3) if len(pcl) > 1 else None
    para = statistics.median([p for p in body_pitches if pcl[1][0] <= p <= pcl[1][1]]) if len(pcl) > 1 else None
    script_h = collections.Counter(scripts)
    # the marks column of a question paper: the right edge most numbers standing alone share, on many pages
    edge = max(digit_edges, key=lambda x: len(digit_edges[x]), default=None)
    marks_edge = edge if edge is not None and len(digit_edges[edge]) >= max(3, 0.25 * pages) else None
    furniture = [{"text": k[0], "x": k[1] * 4, "y": k[2] * 4, "pages": len(v)} for k, v in furniture_seen.items()
                 if len(v) >= max(3, 0.25 * pages)]
    # text frames: the right edge of the text on each page. A page's lines reach it (justified text exactly, ragged
    # text to within a word or so), so a page's edge is its second-widest line end, furniture left out. The pages of a
    # section share a frame; the written section has a marks column (pages with a number at marks_edge, and the pages
    # between two of them) and a narrower frame. No line passes its frame, so a section's frame is the widest of its
    # pages' edges (the second-widest: one page with a stray wide line does not move it).
    fkeys = {k for k, v in furniture_seen.items() if len(v) >= max(3, 0.25 * pages)}
    # The frame's left edge is where the question numbers stand: the leftmost start that at least three of the
    # section's pages share (to a point).
    edges, starts = {}, {}
    for pno, ends in page_ends.items():
        body = [(x1, x0) for k, x1, x0 in ends if k not in fkeys]
        if len(body) >= 8:
            edges[pno] = sorted(x1 for x1, _ in body)[-2]
            starts[pno] = {round(x0) for _, x0 in body}
    marked = sorted(digit_edges.get(marks_edge, ())) if marks_edge is not None else []
    in_marks = lambda pno: bool(marked) and marked[0] <= pno <= marked[-1] and \
        (pno in marked or (any(m < pno for m in marked) and any(m > pno for m in marked)))
    frames = {}
    for section in (True, False):
        pnos = [p for p in edges if in_marks(p) == section]
        if len(pnos) >= 3:
            vals = sorted(edges[p] for p in pnos)
            right = round(vals[-2], 1)
            shared = collections.Counter(x for p in pnos for x in starts[p])
            left = min((x for x, n in shared.items() if n >= 3), default=None)
            for p in range(pages):
                if in_marks(p) == section:
                    frames[str(p)] = [left, right]
    return {
        "version": PROFILE_VERSION, "source": src, "pages": pages,
        "frames": frames,                     # {page: [left, right] edges of its text frame}
        "body_family": body_fam, "body_size": body_size,
        "families": dict(fam_chars.most_common()), "fonts": dict(font_chars.most_common()),
        "unknown_fonts": dict(unknown_fonts),
        "sizes": {f"{f}:{s}": n for (f, s), n in size_chars.most_common(12)},
        "word_gap": word_gap,                 # in space widths: a larger gap with no space glyph is a word break
        "word_high": word_high,               # in space widths: the widest word space; wider gaps part chunks of text
        "gap_clusters": gap_cl, "word_low": word_low, "gap_hist": gap_h, "word_clusters": wcl,
        "pitch_clusters": pcl,
        "leading": lead,                      # the line pitch inside a paragraph / body size
        "para_cut": para_cut,                 # a larger pitch starts a new paragraph (or a new block)
        "para_pitch": para,
        "pitch_hist": pitch_h,
        "scripts": [[r, sh, n] for (r, sh), n in script_h.most_common(12)],
        "framed": sum(frame_votes) > 0.5 * len(frame_votes) if frame_votes else False,   # text objects are whole frames
        "marks_edge": marks_edge,             # x of the right edge of the marks column (question papers), or None
        "rule_thickness": dict(collections.Counter(t for t in thick if t <= 6).most_common(12)),
        "furniture": sorted(furniture, key=lambda f: (-f["pages"], f["y"])),
    }


def profile(src, refresh=False):
    path = os.path.join(PROFILE_DIR, src + ".json")
    if not refresh and os.path.exists(path):
        try:
            with open(path) as f:
                p = json.load(f)
            if p.get("version") == PROFILE_VERSION:
                return p
        except ValueError:
            pass
    p = measure(src)
    os.makedirs(PROFILE_DIR, exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"            # parallel drafts may measure one document at once: write, then rename
    with open(tmp, "w") as f:
        json.dump(p, f, indent=1)
    os.replace(tmp, path)
    return p
