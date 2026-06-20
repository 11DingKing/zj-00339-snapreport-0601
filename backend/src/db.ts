import Database from "better-sqlite3";
import type { Database as DatabaseType } from "better-sqlite3";
import path from "path";
import fs from "fs";

const TABLES_DEF_SQL = `
  CREATE TABLE IF NOT EXISTS incidents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    hazard_type TEXT NOT NULL,
    area TEXT NOT NULL,
    location TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    reporter_name TEXT NOT NULL,
    reporter_phone TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_assign',
    priority TEXT NOT NULL DEFAULT 'medium',
    photos TEXT,
    handler_id TEXT,
    handler_name TEXT,
    verify_result TEXT,
    rectification_photos TEXT,
    rectification_note TEXT,
    rating INTEGER,
    rating_comment TEXT,
    merged_into TEXT,
    urge_count INTEGER NOT NULL DEFAULT 0,
    last_urged_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    assigned_at TEXT,
    verified_at TEXT,
    closed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS status_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    incident_id TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT NOT NULL,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS handlers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    department TEXT,
    responsible_areas TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS urge_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    incident_id TEXT NOT NULL,
    reporter_phone TEXT NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
  );
`;

const INDEXES_SQL = `
  CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
  CREATE INDEX IF NOT EXISTS idx_incidents_area ON incidents(area);
  CREATE INDEX IF NOT EXISTS idx_incidents_hazard_type ON incidents(hazard_type);
  CREATE INDEX IF NOT EXISTS idx_incidents_reporter_phone ON incidents(reporter_phone);
  CREATE INDEX IF NOT EXISTS idx_incidents_handler_id ON incidents(handler_id);
  CREATE INDEX IF NOT EXISTS idx_incidents_priority ON incidents(priority);
  CREATE INDEX IF NOT EXISTS idx_incidents_urge_count ON incidents(urge_count);
  CREATE INDEX IF NOT EXISTS idx_status_logs_incident ON status_logs(incident_id);
  CREATE INDEX IF NOT EXISTS idx_urge_records_incident ON urge_records(incident_id);
`;

function applyMigrations(db: DatabaseType) {
  try {
    db.exec(
      `ALTER TABLE incidents ADD COLUMN priority TEXT NOT NULL DEFAULT 'medium'`,
    );
  } catch {}
  try {
    db.exec(
      `ALTER TABLE incidents ADD COLUMN urge_count INTEGER NOT NULL DEFAULT 0`,
    );
  } catch {}
  try {
    db.exec(`ALTER TABLE incidents ADD COLUMN last_urged_at TEXT`);
  } catch {}
}

export function createDatabase(customPath?: string): DatabaseType {
  let dbPath: string;
  if (customPath) {
    dbPath = customPath;
  } else if (process.env.SNAPREPORT_DB_PATH) {
    dbPath = process.env.SNAPREPORT_DB_PATH;
  } else {
    const dbDir = path.join(__dirname, "..");
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    dbPath = path.join(dbDir, "snapreport.db");
  }

  const resolvedDir = path.dirname(dbPath);
  if (!fs.existsSync(resolvedDir)) {
    fs.mkdirSync(resolvedDir, { recursive: true });
  }

  const db: DatabaseType = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.exec(TABLES_DEF_SQL);
  applyMigrations(db);
  db.exec(INDEXES_SQL);

  return db;
}

let defaultDb: DatabaseType | null = null;

function getDefaultDb(): DatabaseType {
  if (!defaultDb) {
    defaultDb = createDatabase();
  }
  return defaultDb;
}

export default getDefaultDb();
