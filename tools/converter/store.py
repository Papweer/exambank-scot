"""Results kept on disk between runs (courses/<course>/cache/convert/<name>.sqlite, not in git).

  Store(name, stamp)        a table of key -> value (any picklable value), emptied when its stamp changes: the stamp
                            names what makes the values (their code, its inputs), so a kept value is never stale
  .get_many(keys) -> {key: value} of those kept;  .put_many({key: value})
  code_stamp(*paths) -> the hash of files' contents (a module's source, the tuning files it reads)
"""
import hashlib, os, pickle, sqlite3
from common import CACHE_DIR

DIR = os.path.join(CACHE_DIR, "convert")
CHUNK = 500          # keys per lookup (SQLite allows far more bound parameters)


def code_stamp(*paths):
    h = hashlib.sha1()
    for path in paths:
        with open(path, "rb") as fh:
            h.update(fh.read())
    return h.hexdigest()


class Store:
    def __init__(self, name, stamp):
        self.path, self.stamp, self._con = os.path.join(DIR, name + ".sqlite"), stamp, None

    def _db(self):
        if self._con is None:
            os.makedirs(DIR, exist_ok=True)
            con = sqlite3.connect(self.path)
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
