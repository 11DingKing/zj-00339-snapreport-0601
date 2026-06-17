import db from "../db";
import type { RunResult } from "better-sqlite3";

type RunRes = RunResult & { lastID: number; changes: number };

export function run(
  sql: string,
  params: any[] = [],
): { lastID: number; changes: number } {
  const stmt = db.prepare(sql);
  const r = stmt.run(...params) as RunRes;
  return { lastID: r.lastInsertRowid as number, changes: r.changes };
}

export function get<T = any>(sql: string, params: any[] = []): T | undefined {
  const stmt = db.prepare(sql);
  return stmt.get(...params) as T | undefined;
}

export function all<T = any>(sql: string, params: any[] = []): T[] {
  const stmt = db.prepare(sql);
  return stmt.all(...params) as T[];
}
