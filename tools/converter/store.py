"""Results kept on disk between runs (courses/<course>/cache/convert/<name>.sqlite, not in git).

  Store(name, stamp)        a table of key -> value (any picklable value), emptied when its stamp changes: the stamp
                            names what makes the values (their code, its inputs), so a kept value is never stale
  .get_many(keys) -> {key: value} of those kept;  .put_many({key: value})
  code_stamp(*paths) -> the hash of files' contents (a module's source, the tuning files it reads)
  module_stamp(path) -> the hash of a module's source and of every tools module it imports, lazy imports included
"""
import ast, hashlib, os, pickle, sqlite3
from common import CACHE_DIR

TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DIR = os.path.join(CACHE_DIR, "convert")
CHUNK = 500          # keys per lookup (SQLite allows far more bound parameters)


def code_stamp(*paths):
    h = hashlib.sha1()
    for path in paths:
        if path not in _contents:
            with open(path, "rb") as fh:
                _contents[path] = fh.read()
        h.update(_contents[path])
    return h.hexdigest()


_contents = {}       # (a file read once a process: the closures share most of their files)


def _local(name):
    """a dotted module name's file in the tools folder, or None (the standard library, pymupdf…)"""
    base = os.path.join(TOOLS, *name.split("."))
    for path in (base + ".py", os.path.join(base, "__init__.py")):
        if os.path.exists(path):
            return path
    return None


_closures = {}


def module_stamp(path):
    """what a result made by this module depends on in code: its source and the source of every tools module it
    imports, found by reading the imports (inside functions too), so no list of dependencies is kept by hand"""
    path = os.path.abspath(path)
    if path not in _closures:
        seen, todo = set(), [path]
        while todo:
            p = todo.pop()
            if p not in seen:
                seen.add(p)
                todo += _imports(p)
        _closures[path] = code_stamp(*sorted(seen))
    return _closures[path]


_imported = {}


def _imports(path):
    """the tools modules a file imports (inside functions too), each file read once a process (every stage asks for
    the closures of a dozen modules, most of them shared)"""
    if path not in _imported:
        with open(path) as fh:
            tree = ast.parse(fh.read())
        out = []
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                names = [node.module] + [f"{node.module}.{a.name}" for a in node.names]
            else:
                continue
            out += [f for f in map(_local, names) if f]
        _imported[path] = out
    return _imported[path]


class Store:
    def __init__(self, name, stamp):
        self.path, self.stamp, self._con = os.path.join(DIR, name + ".sqlite"), stamp, None

    def _db(self):
        if self._con is None:
            os.makedirs(DIR, exist_ok=True)
            con = sqlite3.connect(self.path, timeout=120)    # (a run's workers share it: one waits for another's commit)
            con.execute("pragma journal_mode = wal")     # (a cache: a commit need not wait for the disk; a figure
            con.execute("pragma synchronous = off")      # rebuilt is a commit, a thousand of them were 12 s)
            con.execute("create table if not exists kept (key text primary key, value blob)")
            con.execute("create table if not exists meta (name text primary key, value text)")
            row = con.execute("select value from meta where name = 'stamp'").fetchone()
            if row is None or row[0] != self.stamp:
                con.execute("delete from kept")
                con.execute("insert or replace into meta values ('stamp', ?)", (self.stamp,))
                con.commit()
            self._con = con
        return self._con

    def get_many(self, keys):
        keys, out = list(keys), {}
        for i in range(0, len(keys), CHUNK):
            part = keys[i:i + CHUNK]
            rows = self._db().execute(f"select key, value from kept where key in ({','.join('?' * len(part))})", part)
            out.update((k, pickle.loads(v)) for k, v in rows)
        return out

    def put_many(self, items):
        if items:
            self._db().executemany("insert or replace into kept values (?, ?)",
                                   [(k, pickle.dumps(v, protocol=5)) for k, v in items.items()])
            self._con.commit()
