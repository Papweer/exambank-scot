// A cache on disk: SQLite records of bytes, each with the stamp of what made it (stamp.ts), one record a key (a
// document). A record whose stamp differs is missed, never wiped, and replaced when made again: so two checkouts or
// sessions with different code don't empty each other's caches (Python's store emptied a whole table on a stamp
// change).
//   new Store(file, table): get(key, stamp), put(key, stamp, value); an error names the file (a damaged cache: delete
//     it, the next run makes it again)
//   openWal(file) -> DatabaseSync: a database in WAL mode with a 10 s busy wait (the reports database's too)
// Writers may be several (worker threads): WAL and a 10 s busy wait; a record is a function of its key and stamp, so
// concurrent writers write the same bytes. (used: when a record was written.)

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";

const connections = new Map<string, DatabaseSync>();
const BUSY_MS = 10_000, RETRY_MS = 50, nap = new Int32Array(new SharedArrayBuffer(4));

export function openWal(file: string): DatabaseSync {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout = ${BUSY_MS}`);
  // (the switch to WAL fails at once on a lock, whatever the busy wait: two workers opening a new cache together failed
  // in 107 of 200 rounds, ; so it is tried again for as long as the wait would have been)
  for (let waited = 0; ; waited += RETRY_MS) {
    try { db.exec("PRAGMA journal_mode = WAL"); break; } catch (e) {
      if (waited >= BUSY_MS || !/database is locked/.test((e as Error).message)) { db.close(); throw e; }
      Atomics.wait(nap, 0, 0, RETRY_MS);
    }
  }
  db.exec("PRAGMA synchronous = NORMAL");
  return db;
}

function open(file: string): DatabaseSync {
  let db = connections.get(file);
  if (!db) connections.set(file, (db = openWal(file)));
  return db;
}

/** f's result, an SQLite error naming the file */
function named<T>(file: string, f: () => T): T {
  try { return f(); } catch (e) { throw new Error(`${file}: ${(e as Error).message} (a cache: delete it, the next run makes it again)`, { cause: e }); }
}

export class Store {
  private readonly file: string;
  private readonly getStmt: StatementSync;
  private readonly putStmt: StatementSync;

  constructor(file: string, table: string) {
    if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error(`bad store table name: ${table}`);
    this.file = file;
    [this.getStmt, this.putStmt] = named(file, () => {
      const db = open(file);
      db.exec(`CREATE TABLE IF NOT EXISTS ${table} (key TEXT PRIMARY KEY, stamp TEXT NOT NULL, value BLOB NOT NULL,
                  used INTEGER NOT NULL)`);
      return [db.prepare(`SELECT stamp, value FROM ${table} WHERE key = ?`), db.prepare(`INSERT OR REPLACE INTO ${table} (key, stamp, value, used) VALUES (?, ?, ?, ?)`)];
    });
  }

  /** the value only when its stamp matches */
  get(key: string, stamp: string): Uint8Array | undefined {
    const row = named(this.file, () => this.getStmt.get(key)) as { stamp: string; value: Uint8Array } | undefined;
    return row && row.stamp === stamp ? row.value : undefined;
  }

  put(key: string, stamp: string, value: Uint8Array): void {
    named(this.file, () => this.putStmt.run(key, stamp, value, Date.now()));
  }
}
