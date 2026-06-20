import defaultDb from "../db";
import type { Database, RunResult } from "better-sqlite3";

type RunRes = RunResult & { lastID: number; changes: number };

let activeDb: Database = defaultDb;

export function setDb(db: Database) {
  activeDb = db;
}

export function getDb(): Database {
  return activeDb;
}

export function run(
  sql: string,
  params: any[] = [],
): { lastID: number; changes: number } {
  const stmt = activeDb.prepare(sql);
  const r = stmt.run(...params) as RunRes;
  return { lastID: r.lastInsertRowid as number, changes: r.changes };
}

export function get<T = any>(sql: string, params: any[] = []): T | undefined {
  const stmt = activeDb.prepare(sql);
  return stmt.get(...params) as T | undefined;
}

export function all<T = any>(sql: string, params: any[] = []): T[] {
  const stmt = activeDb.prepare(sql);
  return stmt.all(...params) as T[];
}
