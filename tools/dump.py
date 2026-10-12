"""Step 5: write <course>/dumps/<paper>.txt - every question's text with its answer or marking-scheme text.
These are the inputs for classification (the catalogue, formulas and part annotations were produced from them)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DUMPS_DIR, list_sources, load_words, load_index, load_ms_index, pdf_path, is_mcq, words_in, reading_order


def region_text(pages, segments):
    lines = []
    for s in segments:
        line, last_y = [], None
        for w in reading_order(words_in(pages[s["page"]]["words"], s["rect"])):
            if last_y is not None and abs(w[1] - last_y) > 4:
                lines.append(" ".join(line))
                line = []
            line.append(w[4])
            last_y = w[1]
        if line:
            lines.append(" ".join(line))
    return "\n".join(lines)


def dump(paper):
    pages, ms_pages = load_words(paper), load_words(paper[:-len("paper")] + "ms")
    ms = load_ms_index(paper)
    out = [f"# {paper}  (PDF: {os.path.relpath(pdf_path(paper))}; page numbers below are 0-based)\n"]
    for q in load_index(paper):
        mcq = is_mcq(paper, q["part"], q["q"])
        pages_used = sorted({s["page"] for s in q["segments"]})
        out.append(f"=== part={q['part']} q={q['q']} type={'mcq' if mcq else 'written'} pages={pages_used}")
        out.append(region_text(pages, q["segments"]))
        if mcq:
            out.append(f"--- ANSWER: {ms['mcq'].get(str(q['q']), '?')}")
        else:
            rows = next((w for w in ms["written"] if w["q"] == q["q"]), None)
            if rows:
                out.append(f"--- MARKING SCHEME (ms pages {sorted({s['page'] for s in rows['segments']})}):")
                out.append(region_text(ms_pages, rows["segments"]))
            else:
                out.append("--- MARKING SCHEME: (not found)")
        out.append("")
    return "\n".join(out)


def main():
    os.makedirs(DUMPS_DIR, exist_ok=True)
    for paper in list_sources("paper"):
        open(os.path.join(DUMPS_DIR, paper + ".txt"), "w").write(dump(paper))
        print(paper)


if __name__ == "__main__":
    main()
