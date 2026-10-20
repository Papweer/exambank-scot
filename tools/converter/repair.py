"""Repairs the look finds (docs/converter.md, "Checks": Maths): a formula read right but drawn taller or shorter than
printed (a MathType picture resized unevenly, as the schemes' formulas often are: read at its horizontal scale, its
glyphs squashed or stretched; Higher 2026 scheme Q10's "v = fλ" at three quarters of its height) is tried at the
vertical scale the look measured (`sy`) and keeps it where it then looks like the printed formula.

  get(key, tex) -> the formula's repair ({"sy": v}) or None
  put(key, tex, fix)
Kept on disk by the formula's key (maths_model.key_of) and its LaTeX: a reading changed is tried again; the store
empties itself when this code, look.py or MathJax's tuning changes (a scale fitted to MathJax's old drawing of a
formula is no fit for its new one: the radicals of 2026-10-20 drawn with a scale fitted to the old signs). The maths stage finds them (checks.maths), the export applies them
(assemble.formula_run): a run's maths stage comes before its export."""
import json, os
from converter.store import Store, code_stamp

_kept = []


def _store():
    if not _kept:
        here = os.path.dirname(os.path.abspath(__file__))
        from converter.mathjax import INPUTS
        _kept.append(Store("repairs", code_stamp(__file__, os.path.join(here, "look.py"), *INPUTS)))
    return _kept[0]


def get(key, tex):
    k = json.dumps([key, tex], ensure_ascii=False)
    return _store().get_many([k]).get(k)


def put(key, tex, fix):
    _store().put_many({json.dumps([key, tex], ensure_ascii=False): fix})

