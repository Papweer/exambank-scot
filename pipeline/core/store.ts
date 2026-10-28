// A cache on disk: SQLite records of bytes, each with the stamp of what made it (stamp.ts), one record a key (a
// document). A record whose stamp differs is missed, never wiped, and replaced when made again: so two checkouts or
// sessions with different code don't empty each other's caches (Python's store emptied a whole table on a stamp
// change).
//   new Store(file, table): get(key, stamp), put(key, stamp, value)
// Writers may be several (worker threads): WAL and a 10 s busy wait; a record is a function of its key and stamp, so
// concurrent writers write the same bytes. (used: when a record was written.)

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";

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

  constructor(file: string, table: string) {
    if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error(`bad store table name: ${table}`);
    const db = open(file);
    db.exec(`CREATE TABLE IF NOT EXISTS ${table} (key TEXT PRIMARY KEY, stamp TEXT NOT NULL, value BLOB NOT NULL,
                  used INTEGER NOT NULL)`);
    this.getStmt = db.prepare(`SELECT stamp, value FROM ${table} WHERE key = ?`);
    this.putStmt = db.prepare(`INSERT OR REPLACE INTO ${table} (key, stamp, value, used) VALUES (?, ?, ?, ?)`);
  }

  /** the value only when its stamp matches */
  get(key: string, stamp: string): Uint8Array | undefined {
    const row = this.getStmt.get(key) as { stamp: string; value: Uint8Array } | undefined;
    return row && row.stamp === stamp ? row.value : undefined;
  }

  put(key: string, stamp: string, value: Uint8Array): void {
    this.putStmt.run(key, stamp, value, Date.now());
  }
}
