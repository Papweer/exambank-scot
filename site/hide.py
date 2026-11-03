"""Takes a question, its pictures, or a page of a sheet off the website at their owner's request, or puts them back:
site/hidden.json, which site/build.py reads (a question left out as if it had never been in the data, with a
supplementary sheet or map only it uses; a picture or a sheet's page drawn as a grey box its size saying it was
removed). Then publish again (site/publish.py builds and deploys).
    .venv/bin/python site/hide.py COURSE ID [--why WORDS]                       the question, off every page
    .venv/bin/python site/hide.py COURSE ID --pictures [fig-1 ...] [--why …]    its pictures: those named, or all
    .venv/bin/python site/hide.py COURSE ID --show                              the question and its pictures back
    .venv/bin/python site/hide.py COURSE --pages [NAME ...] [--why …|--show]    a sheet's pages (a data sheet's, a
                                                                                supplementary sheet's, a map's): none
                                                                                named lists the course's
    .venv/bin/python site/hide.py                                               what is hidden
A question's id is the last part of its page's address (/higher-physics/question/<id>); each command lists its
pictures. Copies of it in people's own banks (My questions) stay theirs: they are in their browsers.
"""
import argparse
import datetime
import json
import sys
from pathlib import Path

from build import HIDDEN, SITE, drawings_of, sheet_pages


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("course", nargs="?", help="the course's id (higher-physics)")
    ap.add_argument("id", nargs="?", help="the question's id")
    ap.add_argument("--pictures", nargs="*", metavar="NAME", help="its pictures (fig-1 …), all of them when none is named")
    ap.add_argument("--pages", nargs="*", metavar="NAME", help="a sheet's pages, as the build names them (none: the course's listed)")
    ap.add_argument("--show", action="store_true", help="put the question and its pictures (or the pages named) back")
    ap.add_argument("--why", default="", help="a word on why, kept with it")
    args = ap.parse_args()
    hidden = json.loads(HIDDEN.read_text()) if HIDDEN.exists() else {}
    if not args.course:
        rows = [f"{course}  {kind[:-1]:8} {key}  ({why})" for course, h in hidden.items() for kind in ("questions", "pictures", "pages")
                for key, why in h.get(kind, {}).items()]
        print("\n".join(rows) or "Nothing is hidden.")
        return
    why = f"{datetime.date.today()}{f': {args.why}' if args.why else ''}"
    if args.pages is not None:                             # (a sheet's pages: )
        data = SITE / "data" / args.course
        if not (data / "profile.json").exists():
            sys.exit(f"No course {args.course} (site/data/)")
        names = sheet_pages(data, json.loads((data / "profile.json").read_text()).get("sheets", []))
        if not args.pages:
            off = hidden.get(args.course, {}).get("pages", {})
            print("\n".join(f"{n}{'  (hidden)' if n in off else ''}" for n in names) or f"{args.course} has no sheets")
            return
        if unknown := [n for n in args.pages if n not in names]:
            sys.exit(f"{args.course} has no sheet page {', '.join(unknown)} (hide.py {args.course} --pages lists them)")
        pages = hidden.setdefault(args.course, {}).setdefault("pages", {})
        for n in args.pages:
            if args.show:
                pages.pop(n, None)
            else:
                pages[n] = why
        save(hidden)
        print(f"{args.course}: {', '.join(args.pages)} {'back on the site' if args.show else 'hidden'}")
        print("Publish again for it to take effect: .venv/bin/python site/publish.py")
        return
    if not args.id:
        ap.error("give the question's id too")
    path = SITE / "data" / args.course / "q" / f"{args.id}.json"
    if not path.exists():
        sys.exit(f"No question {args.id} in {args.course} (site/data/{args.course}/q/)")
    figs = set()
    drawings_of(json.loads(path.read_text()), figs)
    figs = sorted(figs)
    h = hidden.setdefault(args.course, {})
    qs, pics = h.setdefault("questions", {}), h.setdefault("pictures", {})
    if args.show:
        qs.pop(args.id, None)
        for src in figs:
            pics.pop(src, None)
    elif args.pictures is not None:
        names = args.pictures or [Path(src).stem for src in figs]
        if unknown := [n for n in names if n not in {Path(src).stem for src in figs}]:
            sys.exit(f"{args.id} has no picture {', '.join(unknown)} (its pictures: {', '.join(Path(s).stem for s in figs) or 'none'})")
        pics.update({src: why for src in figs if Path(src).stem in names})
    else:
        qs[args.id] = why
    save(hidden)
    print(f"{args.course} {args.id}: {'hidden' if args.id in qs else 'on the site'}; pictures: "
          + (", ".join(f"{Path(s).stem}{' (hidden)' if s in pics else ''}" for s in figs) or "none"))
    print("Publish again for it to take effect: .venv/bin/python site/publish.py")


def save(hidden):
    for course in list(hidden):                            # (nothing left of a course: gone from the file)
        hidden[course] = {k: v for k, v in hidden[course].items() if v}
        if not hidden[course]:
            del hidden[course]
    HIDDEN.write_text(json.dumps(hidden, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
