"""One-off (the TypeScript rewrite, stage 1, task 1.1; deleted at stage 5): Python's character predicates frozen as
code-point ranges in shared/chars.json, so the TypeScript pipeline classifies characters exactly as the Python one
did ("²".isdigit() and "①".isdigit() are true in Python, false for JavaScript's \\p{Nd}; Python's isspace differs from
JavaScript's \\s on U+001C-U+001F and U+FEFF).

  python tools/gen_chars.py      writes shared/chars.json
"""
import json, os, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Unicode's Default_Ignorable_Code_Point, as tools/converter/symbols.py lists it (IGNORABLE)
IGNORABLE = ((0x00AD, 0x00AD), (0x034F, 0x034F), (0x061C, 0x061C), (0x115F, 0x1160), (0x17B4, 0x17B5),
             (0x180B, 0x180F), (0x200B, 0x200F), (0x202A, 0x202E), (0x2060, 0x206F), (0x3164, 0x3164),
             (0xFE00, 0xFE0F), (0xFEFF, 0xFEFF), (0xFFA0, 0xFFA0), (0xFFF0, 0xFFF8), (0x1BCA0, 0x1BCA3),
             (0x1D173, 0x1D17A), (0xE0000, 0xE0FFF))

TESTS = {
    "alpha": str.isalpha, "digit": str.isdigit, "decimal": str.isdecimal, "numeric": str.isnumeric,
    "space": str.isspace, "upper": str.isupper, "lower": str.islower,
    "title": lambda c: unicodedata.category(c) == "Lt",
    "cf": lambda c: unicodedata.category(c) == "Cf",
    "ignorable": lambda c: any(a <= ord(c) <= b for a, b in IGNORABLE),
}
for cat in "LMNPSZC":
    TESTS["cat_" + cat] = (lambda k: lambda c: unicodedata.category(c)[0] == k)(cat)


def ranges(test):
    out, start = [], None
    for cp in range(0x110000):
        try:
            hit = test(chr(cp))
        except ValueError:
            hit = False
        if hit and start is None:
            start = cp
        elif not hit and start is not None:
            out.append([start, cp - 1]); start = None
    if start is not None:
        out.append([start, 0x10FFFF])
    return out


def main():
    data = {"about": "Python's character predicates as code-point ranges (tools/gen_chars.py, generated once, frozen): "
                     "pipeline/core/chars.ts reads them so the pipeline classifies characters as the Python did.",
            "python": sys.version.split()[0], "unicode": unicodedata.unidata_version,
            "ranges": {name: ranges(t) for name, t in TESTS.items()}}
    path = os.path.join(ROOT, "shared", "chars.json")
    with open(path, "w") as fh:
        json.dump(data, fh, separators=(",", ":"))
        fh.write("\n")
    print(path, {k: len(v) for k, v in data["ranges"].items()})


if __name__ == "__main__":
    main()
