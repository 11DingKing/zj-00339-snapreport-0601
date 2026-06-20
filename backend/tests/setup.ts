import os from "os";
import path from "path";
import fs from "fs";
import type { Express } from "express";
import type { Database } from "better-sqlite3";
import request from "supertest";
import type { SuperAgentTest } from "supertest";
import { v4 as uuidv4 } from "uuid";
import { createDatabase } from "../src/db";
import { createApp } from "../src/server";
import { setDb } from "../src/utils/dbHelpers";
import { STATUS, HAZARD_TYPE_PRIORITY, PRIORITY } from "../src/types";
import type { Incident, Handler, StatusLog } from "../src/types";

export interface TestContext {
  db: Database;
  app: Express;
  agent: ReturnType<typeof request.agent>;
  dbPath: string;
  tmpDir: string;
  cleanup: () => void;
}

export function createTestContext(): TestContext {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "snapreport-test-"));
  const dbPath = path.join(tmpDir, `test-${uuidv4()}.db`);
  const uploadsDir = path.join(tmpDir, "uploads");

  const db = createDatabase(dbPath);
  setDb(db);

  const app = createApp({ db, uploadsDir });
  const agent = request.agent(app);

  const cleanup = () => {
    try {
      db.close();
    } catch {}
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  };

  return { db, app, agent, dbPath, tmpDir, cleanup };
}

export async function createHandler(
  ctx: TestContext,
  overrides: Partial<Handler> = {},
): Promise<Handler> {
  const id = uuidv4();
  const now = new Date().toISOString();
  const data: Handler = {
    id,
    name: overrides.name || "测试处置员",
    phone: overrides.phone || "13800000001",
    department: overrides.department || "市政养护测试队",
    responsible_areas: overrides.responsible_areas || "downtown,east_district",
    created_at: now,
    ...overrides,
  };
  ctx.db
    .prepare(
      "INSERT INTO handlers (id, name, phone, department, responsible_areas, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      data.id,
      data.name,
      data.phone,
      data.department,
      data.responsible_areas,
      data.created_at,
    );
  return ctx.db
    .prepare("SELECT * FROM handlers WHERE id = ?")
    .get(id) as Handler;
}

export interface IncidentCreateInput {
  title?: string;
  description?: string;
  hazard_type?: string;
  area?: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  reporter_name?: string;
  reporter_phone?: string;
  photos?: string;
  status?: string;
  handler_id?: string;
  handler_name?: string;
  priority?: string;
  created_hours_ago?: number;
  assigned_hours_ago?: number;
  verified_hours_ago?: number;
  closed_hours_ago?: number;
  verify_result?: string;
  rectification_photos?: string;
  rectification_note?: string;
  rating?: number;
  rating_comment?: string;
  merged_into?: string;
}

export function createIncidentInDb(
  ctx: TestContext,
  input: IncidentCreateInput = {},
): Incident {
  const id = uuidv4();
  const now = Date.now();
  const hoursAgo = (h: number) =>
    h ? new Date(now - h * 3600 * 1000).toISOString() : null;

  const createdAt = input.created_hours_ago
    ? hoursAgo(input.created_hours_ago)!
    : new Date().toISOString();
  const assignedAt = input.assigned_hours_ago
    ? hoursAgo(input.assigned_hours_ago)
    : input.status &&
        (input.status === STATUS.PROCESSING ||
          input.status === STATUS.PENDING_VERIFY ||
          input.status === STATUS.CLOSED)
      ? hoursAgo(2)
      : null;
  const verifiedAt = input.verified_hours_ago
    ? hoursAgo(input.verified_hours_ago)
    : input.status &&
        (input.status === STATUS.PENDING_VERIFY ||
          input.status === STATUS.CLOSED)
      ? hoursAgo(1)
      : null;
  const closedAt = input.closed_hours_ago
    ? hoursAgo(input.closed_hours_ago)
    : input.status === STATUS.CLOSED
      ? hoursAgo(0.5)
      : null;

  const status = input.status || STATUS.PENDING_ASSIGN;
  const hazardType = input.hazard_type || "damage";
  const priority =
    input.priority || HAZARD_TYPE_PRIORITY[hazardType] || PRIORITY.MEDIUM;

  const data = {
    id,
    title: input.title || "测试隐患标题",
    description: input.description || "测试隐患描述详情",
    hazard_type: hazardType,
    area: input.area || "downtown",
    location: input.location || "测试路123号前",
    latitude: input.latitude ?? 30.2741,
    longitude: input.longitude ?? 120.1551,
    reporter_name: input.reporter_name || "测试市民",
    reporter_phone: input.reporter_phone || "13900000001",
    photos: input.photos || "[]",
    status,
    priority,
    handler_id: input.handler_id || (assignedAt ? "handler-1" : null),
    handler_name: input.handler_name || (assignedAt ? "测试处置员" : null),
    verify_result:
      input.verify_result || (verifiedAt ? "已核实，隐患已处理完毕" : null),
    rectification_photos:
      input.rectification_photos || (verifiedAt ? "[]" : null),
    rectification_note:
      input.rectification_note || (verifiedAt ? "安排人员完成整改" : null),
    rating: input.rating ?? (closedAt ? 5 : null),
    rating_comment:
      input.rating_comment || (closedAt ? "处理及时，非常满意" : null),
    merged_into: input.merged_into || null,
    urge_count: 0,
    last_urged_at: null,
    created_at: createdAt,
    updated_at: new Date().toISOString(),
    assigned_at: assignedAt,
    verified_at: verifiedAt,
    closed_at: closedAt,
  };

  ctx.db
    .prepare(
      `INSERT INTO incidents (
        id, title, description, hazard_type, area, location, latitude, longitude,
        reporter_name, reporter_phone, photos, status, priority,
        handler_id, handler_name, verify_result, rectification_photos,
        rectification_note, rating, rating_comment, merged_into,
        urge_count, last_urged_at, created_at, updated_at,
        assigned_at, verified_at, closed_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?
      )`,
    )
    .run(
      data.id,
      data.title,
      data.description,
      data.hazard_type,
      data.area,
      data.location,
      data.latitude,
      data.longitude,
      data.reporter_name,
      data.reporter_phone,
      data.photos,
      data.status,
      data.priority,
      data.handler_id,
      data.handler_name,
      data.verify_result,
      data.rectification_photos,
      data.rectification_note,
      data.rating,
      data.rating_comment,
      data.merged_into,
      data.urge_count,
      data.last_urged_at,
      data.created_at,
      data.updated_at,
      data.assigned_at,
      data.verified_at,
      data.closed_at,
    );

  const logs: Array<Partial<StatusLog>> = [];
  logs.push({
    incident_id: id,
    from_status: undefined,
    to_status: STATUS.PENDING_ASSIGN,
    operator: data.reporter_name,
    operator_role: "citizen",
    note: "市民提交隐患上报",
    created_at: data.created_at,
  });
  if (assignedAt) {
    logs.push({
      incident_id: id,
      from_status: STATUS.PENDING_ASSIGN,
      to_status: STATUS.PROCESSING,
      operator: "系统管理员",
      operator_role: "staff",
      note: `派单给 ${data.handler_name}`,
      created_at: assignedAt,
    });
  }
  if (verifiedAt) {
    logs.push({
      incident_id: id,
      from_status: STATUS.PROCESSING,
      to_status: STATUS.PENDING_VERIFY,
      operator: data.handler_name || "处置人",
      operator_role: "handler",
      note: "处置完成，提交核实",
      created_at: verifiedAt,
    });
  }
  if (closedAt) {
    logs.push({
      incident_id: id,
      from_status: STATUS.PENDING_VERIFY,
      to_status: STATUS.CLOSED,
      operator: "系统管理员",
      operator_role: "staff",
      note: "核实通过，已办结",
      created_at: closedAt,
    });
    if (data.rating) {
      logs.push({
        incident_id: id,
        from_status: STATUS.CLOSED,
        to_status: STATUS.CLOSED,
        operator: data.reporter_name,
        operator_role: "citizen",
        note: `市民评价：${data.rating}星 ${data.rating_comment || ""}`,
        created_at: new Date(
          new Date(closedAt).getTime() + 1800 * 1000,
        ).toISOString(),
      });
    }
  }
  if (status === STATUS.REJECTED) {
    logs.push({
      incident_id: id,
      from_status: STATUS.PENDING_ASSIGN,
      to_status: STATUS.REJECTED,
      operator: "系统管理员",
      operator_role: "staff",
      note: "驳回测试",
      created_at: hoursAgo(3) || data.created_at,
    });
  }
  if (status === STATUS.MERGED) {
    logs.push({
      incident_id: id,
      from_status: STATUS.PENDING_ASSIGN,
      to_status: STATUS.MERGED,
      operator: "系统管理员",
      operator_role: "staff",
      note: `合并至隐患单 ${data.merged_into}`,
      created_at: data.updated_at,
    });
  }

  const logStmt = ctx.db.prepare(
    "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  for (const log of logs) {
    logStmt.run(
      log.incident_id,
      log.from_status,
      log.to_status,
      log.operator,
      log.operator_role,
      log.note,
      log.created_at,
    );
  }

  return ctx.db
    .prepare("SELECT * FROM incidents WHERE id = ?")
    .get(id) as Incident;
}

export function getStatusLogs(
  ctx: TestContext,
  incidentId: string,
): StatusLog[] {
  return ctx.db
    .prepare(
      "SELECT * FROM status_logs WHERE incident_id = ? ORDER BY created_at ASC, id ASC",
    )
    .all(incidentId) as StatusLog[];
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
