// A cache on disk: SQLite records of bytes, each with the stamp of what made it (stamp.ts). A record whose stamp
// differs is missed, never wiped, and old records are pruned by age: so two checkouts or sessions with different code
// don't empty each other's caches (Python's store emptied a whole table on a stamp change).
//   new Store(file, table): get(key, stamp), put(key, stamp, value), touch(keys), prune(days)
// Writers may be several (worker threads): WAL and a 10 s busy wait; keys are content hashes, so concurrent writers
// write the same bytes.

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";

const DAY = 86_400_000;
const connections = new Map<string, DatabaseSync>();

function open(file: string): DatabaseSync {
  let db = connections.get(file);
  if (!db) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    db = new DatabaseSync(file);
    db.exec("PRAGMA busy_timeout = 10000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");   // (the wait first: WAL itself takes a lock)
    connections.set(file, db);
  }
  return db;
}

export class Store {
  private readonly getStmt: StatementSync;
  private readonly putStmt: StatementSync;
  private readonly touchStmt: StatementSync;
  private readonly db: DatabaseSync;
  readonly table: string;

  constructor(file: string, table: string) {
    if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error(`bad store table name: ${table}`);
    this.table = table;
    this.db = open(file);
    this.db.exec(`CREATE TABLE IF NOT EXISTS ${table} (key TEXT PRIMARY KEY, stamp TEXT NOT NULL, value BLOB NOT NULL,
                  used INTEGER NOT NULL)`);
    this.getStmt = this.db.prepare(`SELECT stamp, value FROM ${table} WHERE key = ?`);
    this.putStmt = this.db.prepare(`INSERT OR REPLACE INTO ${table} (key, stamp, value, used) VALUES (?, ?, ?, ?)`);
    this.touchStmt = this.db.prepare(`UPDATE ${table} SET used = ? WHERE key = ?`);
  }

  /** the value only when its stamp matches */
  get(key: string, stamp: string): Uint8Array | undefined {
    const row = this.getStmt.get(key) as { stamp: string; value: Uint8Array } | undefined;
    return row && row.stamp === stamp ? row.value : undefined;
  }

  put(key: string, stamp: string, value: Uint8Array): void {
    this.putStmt.run(key, stamp, value, Date.now());
  }

  touch(keys: Iterable<string>): void {
    const now = Date.now();
    this.db.exec("BEGIN");
    try {
      for (const k of keys) this.touchStmt.run(now, k);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /** records not used for `days` removed; how many */
  prune(days = 30): number {
    const r = this.db.prepare(`DELETE FROM ${this.table} WHERE used < ?`).run(Date.now() - days * DAY);
    return Number(r.changes);
  }

  count(): number {
    return Number((this.db.prepare(`SELECT count(*) AS n FROM ${this.table}`).get() as { n: number }).n);
  }
}

/** close every store's connection (end of a run; tests) */
export function closeStores(): void {
  for (const db of connections.values()) db.close();
  connections.clear();
}
