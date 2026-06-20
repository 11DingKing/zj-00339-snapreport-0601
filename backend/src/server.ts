import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import { run, get, all, setDb } from "./utils/dbHelpers";
import { createDatabase } from "./db";
import {
  STATUS,
  PRIORITY,
  HAZARD_TYPE_PRIORITY,
  Incident,
  StatusLog,
  Handler,
  UrgeRecord,
} from "./types";
import type { Database } from "better-sqlite3";

const PROMISE_HOURS = 72;
const URGE_COOLDOWN_MINUTES = 30;

export function createApp(options?: { db?: Database; uploadsDir?: string }) {
  if (options?.db) {
    setDb(options.db);
  }

  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  const uploadsDir =
    options?.uploadsDir || path.join(__dirname, "..", "uploads");
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use("/uploads", express.static(uploadsDir));

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `${Date.now()}-${uuidv4()}${ext}`);
    },
  });
  const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.get("/api/dict/hazard-types", (req, res) => {
    res.json([
      { value: "water_pooling", label: "积水打滑" },
      { value: "worn_marking", label: "标线磨损" },
      { value: "damage", label: "路面损坏" },
      { value: "blocked", label: "占道堵塞" },
      { value: "other", label: "其他隐患" },
    ]);
  });

  app.get("/api/dict/areas", (req, res) => {
    res.json([
      { value: "downtown", label: "市中心区" },
      { value: "east_district", label: "东城区" },
      { value: "west_district", label: "西城区" },
      { value: "south_district", label: "南城区" },
      { value: "north_district", label: "北城区" },
      { value: "new_district", label: "新城区" },
    ]);
  });

  app.get("/api/handlers", async (req, res) => {
    try {
      const handlers = await all<Handler>(
        "SELECT * FROM handlers ORDER BY created_at DESC",
      );
      res.json(handlers);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/handlers", async (req, res) => {
    try {
      const { name, phone, department, responsible_areas } = req.body;
      const id = uuidv4();
      const now = new Date().toISOString();
      await run(
        "INSERT INTO handlers (id, name, phone, department, responsible_areas, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        [id, name, phone, department, responsible_areas, now],
      );
      const handler = await get<Handler>(
        "SELECT * FROM handlers WHERE id = ?",
        [id],
      );
      res.json(handler);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/upload", upload.array("files", 10), (req, res) => {
    try {
      const files = (req.files as Express.Multer.File[]).map(
        (f) => `/uploads/${f.filename}`,
      );
      res.json({ files });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents", async (req, res) => {
    try {
      const {
        title,
        description,
        hazard_type,
        area,
        location,
        latitude,
        longitude,
        reporter_name,
        reporter_phone,
        photos,
      } = req.body;
      const id = uuidv4();
      const now = new Date().toISOString();
      const status = STATUS.PENDING_ASSIGN;
      const priority = HAZARD_TYPE_PRIORITY[hazard_type] || PRIORITY.MEDIUM;
      await run(
        `INSERT INTO incidents (id, title, description, hazard_type, area, location, latitude, longitude, reporter_name, reporter_phone, photos, status, priority, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          title,
          description,
          hazard_type,
          area,
          location,
          latitude,
          longitude,
          reporter_name,
          reporter_phone,
          photos,
          status,
          priority,
          now,
          now,
        ],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [id, null, status, reporter_name, "citizen", "市民提交隐患上报", now],
      );
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(incident);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/incidents/home", async (req, res) => {
    try {
      const statuses = [
        STATUS.PENDING_ASSIGN,
        STATUS.PROCESSING,
        STATUS.PENDING_VERIFY,
        STATUS.CLOSED,
      ];
      const result: Record<string, Incident[]> = {};
      for (const s of statuses) {
        const items = await all<Incident>(
          "SELECT * FROM incidents WHERE status = ? ORDER BY created_at DESC LIMIT 3",
          [s],
        );
        result[s] = items;
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/incidents", async (req, res) => {
    try {
      const {
        status,
        area,
        hazard_type,
        keyword,
        reporter_phone,
        page = "1",
        pageSize = "20",
        sort_by = "created_at",
      } = req.query as Record<string, string>;
      let sql = "SELECT * FROM incidents WHERE 1=1";
      const params: any[] = [];
      if (status) {
        sql += " AND status = ?";
        params.push(status);
      }
      if (area) {
        sql += " AND area = ?";
        params.push(area);
      }
      if (hazard_type) {
        sql += " AND hazard_type = ?";
        params.push(hazard_type);
      }
      if (reporter_phone) {
        sql += " AND reporter_phone = ?";
        params.push(reporter_phone);
      }
      if (keyword) {
        sql += " AND (title LIKE ? OR description LIKE ? OR location LIKE ?)";
        params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
      }
      if (sort_by === "urge_count") {
        sql += " ORDER BY urge_count DESC, created_at DESC";
      } else if (sort_by === "priority_urge") {
        sql +=
          " ORDER BY urge_count DESC, CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 2 END, created_at DESC";
      } else {
        sql += " ORDER BY created_at DESC";
      }
      const totalSql = sql.replace("SELECT *", "SELECT COUNT(*) as count");
      const totalRow = await get<{ count: number }>(totalSql, params);
      const total = totalRow?.count || 0;
      const p = parseInt(page);
      const ps = parseInt(pageSize);
      sql += " LIMIT ? OFFSET ?";
      params.push(ps, (p - 1) * ps);
      const list = await all<Incident>(sql, params);
      res.json({ list, total, page: p, pageSize: ps });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/incidents/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      const logs = await all<StatusLog>(
        "SELECT * FROM status_logs WHERE incident_id = ? ORDER BY created_at ASC",
        [id],
      );
      res.json({ ...incident, logs });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents/:id/assign", async (req, res) => {
    try {
      const { id } = req.params;
      const { handler_id, handler_name, operator } = req.body;
      const now = new Date().toISOString();
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      const fromStatus = incident.status;
      const toStatus = STATUS.PROCESSING;
      await run(
        "UPDATE incidents SET status = ?, handler_id = ?, handler_name = ?, assigned_at = ?, updated_at = ? WHERE id = ?",
        [toStatus, handler_id, handler_name, now, now, id],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          fromStatus,
          toStatus,
          operator || "系统管理员",
          "staff",
          `派单给 ${handler_name}`,
          now,
        ],
      );
      const updated = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents/:id/process", async (req, res) => {
    try {
      const { id } = req.params;
      const {
        verify_result,
        rectification_photos,
        rectification_note,
        operator,
      } = req.body;
      const now = new Date().toISOString();
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      const fromStatus = incident.status;
      const toStatus = STATUS.PENDING_VERIFY;
      await run(
        "UPDATE incidents SET status = ?, verify_result = ?, rectification_photos = ?, rectification_note = ?, updated_at = ? WHERE id = ?",
        [
          toStatus,
          verify_result,
          rectification_photos,
          rectification_note,
          now,
          id,
        ],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          fromStatus,
          toStatus,
          operator || incident.handler_name || "处置人",
          "handler",
          "处置完成，提交核实",
          now,
        ],
      );
      const updated = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents/:id/close", async (req, res) => {
    try {
      const { id } = req.params;
      const { operator, note } = req.body;
      const now = new Date().toISOString();
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      const fromStatus = incident.status;
      const toStatus = STATUS.CLOSED;
      await run(
        "UPDATE incidents SET status = ?, closed_at = ?, updated_at = ? WHERE id = ?",
        [toStatus, now, now, id],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          fromStatus,
          toStatus,
          operator || "系统管理员",
          "staff",
          note || "核实通过，已办结",
          now,
        ],
      );
      const updated = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents/:id/reject", async (req, res) => {
    try {
      const { id } = req.params;
      const { operator, note } = req.body;
      const now = new Date().toISOString();
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      const fromStatus = incident.status;
      const toStatus = STATUS.REJECTED;
      await run(
        "UPDATE incidents SET status = ?, updated_at = ? WHERE id = ?",
        [toStatus, now, id],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          fromStatus,
          toStatus,
          operator || "系统管理员",
          "staff",
          note || "驳回申请",
          now,
        ],
      );
      const updated = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents/:id/rate", async (req, res) => {
    try {
      const { id } = req.params;
      const { rating, rating_comment } = req.body;
      const now = new Date().toISOString();
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      await run(
        "UPDATE incidents SET rating = ?, rating_comment = ?, updated_at = ? WHERE id = ?",
        [rating, rating_comment, now, id],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          incident.status,
          incident.status,
          incident.reporter_name,
          "citizen",
          `市民评价：${rating}星 ${rating_comment || ""}`,
          now,
        ],
      );
      const updated = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents/:id/merge", async (req, res) => {
    try {
      const { id } = req.params;
      const { target_id, operator } = req.body;
      const now = new Date().toISOString();
      const source = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      const target = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [target_id],
      );
      if (!source || !target) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      const fromStatus = source.status;
      const toStatus = STATUS.MERGED;
      await run(
        "UPDATE incidents SET status = ?, merged_into = ?, updated_at = ? WHERE id = ?",
        [toStatus, target_id, now, id],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          fromStatus,
          toStatus,
          operator || "系统管理员",
          "staff",
          `合并至隐患单 ${target_id}`,
          now,
        ],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          target_id,
          target.status,
          target.status,
          operator || "系统管理员",
          "staff",
          `关联隐患单 ${id}`,
          now,
        ],
      );
      const updated = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/incidents/:id/related", async (req, res) => {
    try {
      const { id } = req.params;
      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "Not Found" });
        return;
      }
      const related = await all<Incident>(
        `SELECT * FROM incidents WHERE id != ? AND (
          (merged_into = ?) OR
          (id IN (SELECT merged_into FROM incidents WHERE id = ?))
        ) ORDER BY created_at DESC`,
        [id, id, id],
      );
      const similar = await all<Incident>(
        `SELECT * FROM incidents WHERE id != ? AND status != 'merged' AND hazard_type = ? AND area = ?
         AND created_at >= datetime(?, '-30 days')
         ORDER BY created_at DESC LIMIT 10`,
        [id, incident.hazard_type, incident.area, incident.created_at],
      );
      res.json({ related, similar });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats/overview", async (req, res) => {
    try {
      const total = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents",
      );
      const pendingAssign = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE status = ?",
        [STATUS.PENDING_ASSIGN],
      );
      const processing = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE status = ?",
        [STATUS.PROCESSING],
      );
      const pendingVerify = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE status = ?",
        [STATUS.PENDING_VERIFY],
      );
      const closed = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE status = ?",
        [STATUS.CLOSED],
      );
      const rejected = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE status = ?",
        [STATUS.REJECTED],
      );
      const closeRate =
        total && total.count > 0
          ? Math.round(((closed?.count || 0) / total.count) * 100)
          : 0;
      res.json({
        total: total?.count || 0,
        pending_assign: pendingAssign?.count || 0,
        processing: processing?.count || 0,
        pending_verify: pendingVerify?.count || 0,
        closed: closed?.count || 0,
        rejected: rejected?.count || 0,
        close_rate: closeRate,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats/by-area", async (req, res) => {
    try {
      const rows = await all<any>(`
        SELECT area,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed
        FROM incidents
        GROUP BY area
        ORDER BY total DESC
      `);
      res.json(
        rows.map((r) => ({
          ...r,
          close_rate: r.total > 0 ? Math.round((r.closed / r.total) * 100) : 0,
        })),
      );
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats/by-hazard-type", async (req, res) => {
    try {
      const rows = await all<any>(`
        SELECT hazard_type,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed
        FROM incidents
        GROUP BY hazard_type
        ORDER BY total DESC
      `);
      res.json(
        rows.map((r) => ({
          ...r,
          close_rate: r.total > 0 ? Math.round((r.closed / r.total) * 100) : 0,
        })),
      );
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats/response-time", async (req, res) => {
    try {
      const rows = await all<any>(`
        SELECT id, area, hazard_type,
          created_at,
          assigned_at,
          closed_at,
          CASE
            WHEN assigned_at IS NOT NULL THEN (julianday(assigned_at) - julianday(created_at)) * 24
            ELSE NULL
          END as assign_hours,
          CASE
            WHEN closed_at IS NOT NULL AND assigned_at IS NOT NULL THEN (julianday(closed_at) - julianday(assigned_at)) * 24
            ELSE NULL
          END as process_hours,
          CASE
            WHEN closed_at IS NOT NULL THEN (julianday(closed_at) - julianday(created_at)) * 24
            ELSE NULL
          END as total_hours
        FROM incidents
        WHERE status = 'closed'
        ORDER BY created_at DESC
      `);
      const avg = (nums: number[]) => {
        const valid = nums.filter((n) => n != null && !isNaN(n));
        return valid.length > 0
          ? valid.reduce((a, b) => a + b, 0) / valid.length
          : 0;
      };
      res.json({
        avg_assign_hours:
          Math.round(avg(rows.map((r) => r.assign_hours)) * 100) / 100,
        avg_process_hours:
          Math.round(avg(rows.map((r) => r.process_hours)) * 100) / 100,
        avg_total_hours:
          Math.round(avg(rows.map((r) => r.total_hours)) * 100) / 100,
        detail: rows,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/handlers/:id/todos", async (req, res) => {
    try {
      const { id } = req.params;
      const {
        status,
        page = "1",
        pageSize = "20",
        sort_by = "priority",
      } = req.query as Record<string, string>;
      const handler = await get<Handler>(
        "SELECT * FROM handlers WHERE id = ?",
        [id],
      );
      if (!handler) {
        res.status(404).json({ error: "Handler not found" });
        return;
      }

      let whereSql = "WHERE handler_id = ?";
      const params: any[] = [id];

      if (status) {
        whereSql += " AND status = ?";
        params.push(status);
      }

      let orderSql = "";
      if (sort_by === "priority") {
        orderSql =
          "ORDER BY CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 2 END, created_at DESC";
      } else if (sort_by === "time_asc") {
        orderSql = "ORDER BY created_at ASC";
      } else {
        orderSql = "ORDER BY created_at DESC";
      }

      const countSql = `SELECT COUNT(*) as count FROM incidents ${whereSql}`;
      const totalRow = await get<{ count: number }>(countSql, params);
      const total = totalRow?.count || 0;

      const p = parseInt(page);
      const ps = parseInt(pageSize);
      const listSql = `SELECT * FROM incidents ${whereSql} ${orderSql} LIMIT ? OFFSET ?`;
      const listParams = [...params, ps, (p - 1) * ps];
      const list = await all<Incident>(listSql, listParams);

      const processingCount = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'processing'",
        [id],
      );
      const pendingVerifyCount = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'pending_verify'",
        [id],
      );
      const closedCount = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'closed'",
        [id],
      );
      const rejectedCount = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'rejected'",
        [id],
      );

      res.json({
        handler,
        list,
        total,
        page: p,
        pageSize: ps,
        summary: {
          processing_count: processingCount?.count || 0,
          pending_verify_count: pendingVerifyCount?.count || 0,
          closed_count: closedCount?.count || 0,
          rejected_count: rejectedCount?.count || 0,
          total_count: total,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/handlers/:id/performance", async (req, res) => {
    try {
      const { id } = req.params;
      const handler = await get<Handler>(
        "SELECT * FROM handlers WHERE id = ?",
        [id],
      );
      if (!handler) {
        res.status(404).json({ error: "Handler not found" });
        return;
      }
      const totalAssigned = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ?",
        [id],
      );
      const totalClosed = await get<{ count: number }>(
        "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'closed'",
        [id],
      );
      const closedWithRating = await all<any>(
        "SELECT rating FROM incidents WHERE handler_id = ? AND status = 'closed' AND rating IS NOT NULL",
        [id],
      );
      const avgRating =
        closedWithRating.length > 0
          ? Math.round(
              (closedWithRating.reduce((s: number, r: any) => s + r.rating, 0) /
                closedWithRating.length) *
                10,
            ) / 10
          : 0;

      const ratingDistribution = await all<any>(
        `SELECT rating, COUNT(*) as count
         FROM incidents
         WHERE handler_id = ? AND status = 'closed' AND rating IS NOT NULL
         GROUP BY rating
         ORDER BY rating DESC`,
        [id],
      );

      const ON_TIME_HOURS = 48;
      const onTimeRows = await all<any>(
        `SELECT
          id,
          title,
          hazard_type,
          area,
          closed_at,
          assigned_at,
          CASE
            WHEN closed_at IS NOT NULL AND assigned_at IS NOT NULL
            THEN (julianday(closed_at) - julianday(assigned_at)) * 24
            ELSE NULL
          END as process_hours
         FROM incidents WHERE handler_id = ? AND status = 'closed' AND closed_at IS NOT NULL AND assigned_at IS NOT NULL
         ORDER BY closed_at DESC`,
        [id],
      );
      const validProcessHours = onTimeRows
        .map((r: any) => r.process_hours)
        .filter((h: number) => h != null && !isNaN(h));
      const onTimeCount = validProcessHours.filter(
        (h: number) => h <= ON_TIME_HOURS,
      ).length;
      const onTimeRate =
        validProcessHours.length > 0
          ? Math.round((onTimeCount / validProcessHours.length) * 100)
          : 0;
      const avgProcessHours =
        validProcessHours.length > 0
          ? Math.round(
              (validProcessHours.reduce((a: number, b: number) => a + b, 0) /
                validProcessHours.length) *
                100,
            ) / 100
          : 0;

      const minProcessHours =
        validProcessHours.length > 0
          ? Math.round(Math.min(...validProcessHours) * 100) / 100
          : 0;
      const maxProcessHours =
        validProcessHours.length > 0
          ? Math.round(Math.max(...validProcessHours) * 100) / 100
          : 0;

      const byHazardType = await all<any>(
        `SELECT hazard_type,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
          AVG(CASE WHEN status = 'closed' AND rating IS NOT NULL THEN rating ELSE NULL END) as avg_rating
         FROM incidents
         WHERE handler_id = ?
         GROUP BY hazard_type
         ORDER BY total DESC`,
        [id],
      );

      const byArea = await all<any>(
        `SELECT area,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed
         FROM incidents
         WHERE handler_id = ?
         GROUP BY area
         ORDER BY total DESC`,
        [id],
      );

      const recentRatings = await all<any>(
        `SELECT i.id, i.title, i.rating, i.rating_comment, i.closed_at, i.hazard_type, i.area
         FROM incidents i
         WHERE i.handler_id = ? AND i.status = 'closed' AND i.rating IS NOT NULL
         ORDER BY i.closed_at DESC LIMIT 20`,
        [id],
      );

      const thisMonthCount = await get<{ count: number }>(
        `SELECT COUNT(*) as count FROM incidents
         WHERE handler_id = ? AND status = 'closed'
         AND closed_at >= datetime('now', 'start of month')`,
        [id],
      );

      res.json({
        handler,
        total_assigned: totalAssigned?.count || 0,
        total_closed: totalClosed?.count || 0,
        this_month_closed: thisMonthCount?.count || 0,
        close_rate:
          (totalAssigned?.count || 0) > 0
            ? Math.round(
                ((totalClosed?.count || 0) / (totalAssigned?.count || 0)) * 100,
              )
            : 0,
        avg_rating: avgRating,
        rating_count: closedWithRating.length,
        rating_distribution: ratingDistribution,
        on_time_rate: onTimeRate,
        on_time_count: onTimeCount,
        on_time_total: validProcessHours.length,
        on_time_threshold_hours: ON_TIME_HOURS,
        avg_process_hours: avgProcessHours,
        min_process_hours: minProcessHours,
        max_process_hours: maxProcessHours,
        process_time_detail: onTimeRows.slice(0, 20),
        by_hazard_type: byHazardType,
        by_area: byArea,
        recent_ratings: recentRatings,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats/by-handler", async (req, res) => {
    try {
      const handlers = await all<Handler>(
        "SELECT * FROM handlers ORDER BY created_at DESC",
      );
      const ON_TIME_HOURS = 48;
      const results = [];
      for (const h of handlers) {
        const total = await get<{ count: number }>(
          "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ?",
          [h.id],
        );
        const closed = await get<{ count: number }>(
          "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'closed'",
          [h.id],
        );
        const processing = await get<{ count: number }>(
          "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'processing'",
          [h.id],
        );
        const pendingVerify = await get<{ count: number }>(
          "SELECT COUNT(*) as count FROM incidents WHERE handler_id = ? AND status = 'pending_verify'",
          [h.id],
        );
        const closedWithRating = await all<any>(
          "SELECT rating FROM incidents WHERE handler_id = ? AND status = 'closed' AND rating IS NOT NULL",
          [h.id],
        );
        const avgRating =
          closedWithRating.length > 0
            ? Math.round(
                (closedWithRating.reduce(
                  (s: number, r: any) => s + r.rating,
                  0,
                ) /
                  closedWithRating.length) *
                  10,
              ) / 10
            : 0;
        const onTimeRows = await all<any>(
          `SELECT
            CASE
              WHEN closed_at IS NOT NULL AND assigned_at IS NOT NULL
              THEN (julianday(closed_at) - julianday(assigned_at)) * 24
              ELSE NULL
            END as process_hours
           FROM incidents WHERE handler_id = ? AND status = 'closed' AND closed_at IS NOT NULL AND assigned_at IS NOT NULL`,
          [h.id],
        );
        const validProcessHours = onTimeRows
          .map((r: any) => r.process_hours)
          .filter((v: number) => v != null && !isNaN(v));
        const onTimeCount = validProcessHours.filter(
          (v: number) => v <= ON_TIME_HOURS,
        ).length;
        const onTimeRate =
          validProcessHours.length > 0
            ? Math.round((onTimeCount / validProcessHours.length) * 100)
            : 0;
        results.push({
          id: h.id,
          name: h.name,
          department: h.department,
          total: total?.count || 0,
          closed: closed?.count || 0,
          processing: processing?.count || 0,
          pending_verify: pendingVerify?.count || 0,
          close_rate:
            (total?.count || 0) > 0
              ? Math.round(((closed?.count || 0) / (total?.count || 0)) * 100)
              : 0,
          avg_rating: avgRating,
          rating_count: closedWithRating.length,
          on_time_rate: onTimeRate,
        });
      }
      res.json(results);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/incidents/:id/urge", async (req, res) => {
    try {
      const { id } = req.params;
      const { reporter_phone, note } = req.body;
      const now = new Date();
      const nowStr = now.toISOString();

      const incident = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      if (!incident) {
        res.status(404).json({ error: "隐患单不存在" });
        return;
      }

      if (incident.reporter_phone !== reporter_phone) {
        res.status(403).json({ error: "只能催办自己上报的隐患" });
        return;
      }

      if (
        incident.status === STATUS.CLOSED ||
        incident.status === STATUS.REJECTED ||
        incident.status === STATUS.MERGED
      ) {
        res.status(400).json({ error: "当前状态无法催办" });
        return;
      }

      const hoursElapsed =
        (now.getTime() - new Date(incident.created_at).getTime()) /
        (1000 * 3600);
      if (hoursElapsed < PROMISE_HOURS) {
        res.status(400).json({
          error: `承诺处置时限为 ${PROMISE_HOURS} 小时，当前还剩 ${Math.ceil(
            PROMISE_HOURS - hoursElapsed,
          )} 小时，请耐心等待`,
        });
        return;
      }

      if (incident.last_urged_at) {
        const minutesSince =
          (now.getTime() - new Date(incident.last_urged_at).getTime()) /
          (1000 * 60);
        if (minutesSince < URGE_COOLDOWN_MINUTES) {
          res.status(400).json({
            error: `两次催办间隔不能少于 ${URGE_COOLDOWN_MINUTES} 分钟，请稍后再试`,
          });
          return;
        }
      }

      await run(
        "UPDATE incidents SET urge_count = urge_count + 1, last_urged_at = ?, updated_at = ? WHERE id = ?",
        [nowStr, nowStr, id],
      );
      await run(
        "INSERT INTO urge_records (incident_id, reporter_phone, note, created_at) VALUES (?, ?, ?, ?)",
        [id, reporter_phone, note || null, nowStr],
      );
      await run(
        "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          incident.status,
          incident.status,
          incident.reporter_name,
          "citizen",
          `市民催办${note ? "：" + note : ""}`,
          nowStr,
        ],
      );

      const updated = await get<Incident>(
        "SELECT * FROM incidents WHERE id = ?",
        [id],
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/incidents/:id/urges", async (req, res) => {
    try {
      const { id } = req.params;
      const records = await all<UrgeRecord>(
        "SELECT * FROM urge_records WHERE incident_id = ? ORDER BY created_at DESC",
        [id],
      );
      res.json(records);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats/heatmap", async (req, res) => {
    try {
      const { hazard_type } = req.query as Record<string, string>;
      let whereSql = "WHERE status != 'rejected' AND status != 'merged'";
      const params: any[] = [];
      if (hazard_type) {
        whereSql += " AND hazard_type = ?";
        params.push(hazard_type);
      }

      const rows = await all<any>(
        `
        SELECT area,
          hazard_type,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
          SUM(CASE WHEN status IN ('pending_assign','processing','pending_verify') THEN 1 ELSE 0 END) as active,
          AVG(latitude) as avg_lat,
          AVG(longitude) as avg_lng
        FROM incidents
        ${whereSql}
        GROUP BY area, hazard_type
        ORDER BY total DESC
      `,
        params,
      );

      const areaRows = await all<any>(
        `
        SELECT area,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
          SUM(CASE WHEN status IN ('pending_assign','processing','pending_verify') THEN 1 ELSE 0 END) as active,
          AVG(latitude) as avg_lat,
          AVG(longitude) as avg_lng
        FROM incidents
        ${whereSql}
        GROUP BY area
        ORDER BY total DESC
      `,
        params,
      );

      res.json({
        by_area_and_type: rows.map((r) => ({
          ...r,
          close_rate: r.total > 0 ? Math.round((r.closed / r.total) * 100) : 0,
        })),
        by_area: areaRows.map((r) => ({
          ...r,
          close_rate: r.total > 0 ? Math.round((r.closed / r.total) * 100) : 0,
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats/area/:area/detail", async (req, res) => {
    try {
      const { area } = req.params;
      const { hazard_type, status } = req.query as Record<string, string>;
      let whereSql = "WHERE area = ?";
      const params: any[] = [area];
      if (hazard_type) {
        whereSql += " AND hazard_type = ?";
        params.push(hazard_type);
      }
      if (status && status !== "all") {
        whereSql += " AND status = ?";
        params.push(status);
      }

      const typeStats = await all<any>(
        `
        SELECT hazard_type,
          COUNT(*) as total,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
          SUM(CASE WHEN status IN ('pending_assign','processing','pending_verify') THEN 1 ELSE 0 END) as active
        FROM incidents
        ${whereSql}
        GROUP BY hazard_type
        ORDER BY total DESC
      `,
        params,
      );

      const listSql = `SELECT * FROM incidents ${whereSql} ORDER BY urge_count DESC, created_at DESC LIMIT 200`;
      const list = await all<Incident>(listSql, params);

      const summary = await get<any>(
        `
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status = 'pending_assign' THEN 1 ELSE 0 END) as pending_assign,
          SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) as processing,
          SUM(CASE WHEN status = 'pending_verify' THEN 1 ELSE 0 END) as pending_verify,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
          SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
        FROM incidents
        WHERE area = ?
      `,
        [area],
      );

      res.json({
        summary: {
          total: summary?.total || 0,
          pending_assign: summary?.pending_assign || 0,
          processing: summary?.processing || 0,
          pending_verify: summary?.pending_verify || 0,
          closed: summary?.closed || 0,
          rejected: summary?.rejected || 0,
          close_rate:
            summary?.total > 0
              ? Math.round(((summary?.closed || 0) / summary.total) * 100)
              : 0,
        },
        by_type: typeStats.map((r) => ({
          ...r,
          close_rate: r.total > 0 ? Math.round((r.closed / r.total) * 100) : 0,
        })),
        list,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/promise/hours", (_req, res) => {
    res.json({
      promise_hours: PROMISE_HOURS,
      urge_cooldown_minutes: URGE_COOLDOWN_MINUTES,
    });
  });

  return app;
}

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;

if (require.main === module) {
  const app = createApp();
  app.listen(PORT, () => {
    console.log(
      `[snapreport-backend] Server running on http://localhost:${PORT}`,
    );
  });
}
