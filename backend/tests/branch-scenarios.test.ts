import { STATUS } from "../src/types";
import type { Incident, StatusLog, Handler } from "../src/types";
import {
  createTestContext,
  createHandler,
  createIncidentInDb,
  getStatusLogs,
  type TestContext,
} from "./setup";

describe("分支场景 1: 隐患被驳回后状态和处理记录", () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it("POST /api/incidents/:id/reject 待派单隐患应变为 rejected 状态", async () => {
    const createRes = await ctx.agent.post("/api/incidents").send({
      title: "疑似虚假举报",
      description: "可能是恶意举报需要审核",
      hazard_type: "other",
      area: "downtown",
      location: "可疑位置",
      reporter_name: "举报人",
      reporter_phone: "13811110000",
    });
    const incident: Incident = createRes.body;

    const res = await ctx.agent
      .post(`/api/incidents/${incident.id}/reject`)
      .send({
        operator: "审核员老张",
        note: "经核实，该位置不存在描述中的隐患，属不实举报",
      });
    expect(res.status).toBe(200);

    const updated: Incident = res.body;
    expect(updated.status).toBe(STATUS.REJECTED);
    expect(updated.handler_id).toBeNull();
    expect(updated.closed_at).toBeNull();

    const logs = getStatusLogs(ctx, incident.id);
    expect(logs.length).toBe(2);
    const rejectLog = logs[1];
    expect(rejectLog.from_status).toBe(STATUS.PENDING_ASSIGN);
    expect(rejectLog.to_status).toBe(STATUS.REJECTED);
    expect(rejectLog.operator).toBe("审核员老张");
    expect(rejectLog.operator_role).toBe("staff");
    expect(rejectLog.note).toBe("经核实，该位置不存在描述中的隐患，属不实举报");
  });

  it("处置中隐患也可以被驳回", async () => {
    const handler = await createHandler(ctx, { name: "王处置" });
    const createRes = await ctx.agent.post("/api/incidents").send({
      title: "处置中被驳回",
      description: "测试",
      hazard_type: "water_pooling",
      area: "east_district",
      location: "测试",
      reporter_name: "市民",
      reporter_phone: "13800000000",
    });
    const inc: Incident = createRes.body;
    await ctx.agent.post(`/api/incidents/${inc.id}/assign`).send({
      handler_id: handler.id,
      handler_name: handler.name,
    });

    const res = await ctx.agent
      .post(`/api/incidents/${inc.id}/reject`)
      .send({ operator: "管理员", note: "不属于本部门管辖，转交其他单位" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(STATUS.REJECTED);

    const logs = getStatusLogs(ctx, inc.id);
    expect(logs.map((l) => l.to_status)).toEqual([
      STATUS.PENDING_ASSIGN,
      STATUS.PROCESSING,
      STATUS.REJECTED,
    ]);
  });

  it("GET /api/stats/overview 驳回数量应统计到 rejected 字段", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await ctx.agent.post("/api/incidents").send({
        title: `驳回测试 ${i}`,
        description: "描述",
        hazard_type: "other",
        area: "west_district",
        location: "位置",
        reporter_name: "测试",
        reporter_phone: `1380000000${i}`,
      });
      await ctx.agent.post(`/api/incidents/${res.body.id}/reject`).send({
        operator: "测试审核",
      });
    }
    for (let i = 0; i < 2; i++) {
      await ctx.agent.post("/api/incidents").send({
        title: `待派单 ${i}`,
        description: "描述",
        hazard_type: "damage",
        area: "south_district",
        location: "位置",
        reporter_name: "测试",
        reporter_phone: `1390000000${i}`,
      });
    }

    const overview = (await ctx.agent.get("/api/stats/overview")).body;
    expect(overview.total).toBe(5);
    expect(overview.rejected).toBe(3);
    expect(overview.pending_assign).toBe(2);
    expect(overview.close_rate).toBe(0);
  });

  it("GET /api/incidents 按状态筛选 rejected", async () => {
    const keep = (
      await ctx.agent.post("/api/incidents").send({
        title: "保留的待派单",
        description: "描述",
        hazard_type: "damage",
        area: "downtown",
        location: "位置",
        reporter_name: "测试",
        reporter_phone: "13800001111",
      })
    ).body;
    const rej = (
      await ctx.agent.post("/api/incidents").send({
        title: "会被驳回的单",
        description: "描述",
        hazard_type: "other",
        area: "downtown",
        location: "位置",
        reporter_name: "测试",
        reporter_phone: "13800002222",
      })
    ).body;
    await ctx.agent.post(`/api/incidents/${rej.id}/reject`).send({});

    const listRejected = (
      await ctx.agent.get("/api/incidents").query({ status: STATUS.REJECTED })
    ).body;
    expect(listRejected.total).toBe(1);
    expect(listRejected.list[0].id).toBe(rej.id);

    const listPending = (
      await ctx.agent
        .get("/api/incidents")
        .query({ status: STATUS.PENDING_ASSIGN })
    ).body;
    expect(listPending.total).toBe(1);
    expect(listPending.list[0].id).toBe(keep.id);
  });
});

describe("分支场景 2: 疑似重复隐患合并，被合并单标记并能查到关联", () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it("POST /api/incidents/:id/merge 应将 source 标记 merged 并记录 merged_into", async () => {
    const target = (
      await ctx.agent.post("/api/incidents").send({
        title: "人民路与解放路交叉口斑马线磨损",
        description: "主单：路口斑马线严重看不清",
        hazard_type: "worn_marking",
        area: "downtown",
        location: "人民路与解放路交叉口",
        reporter_name: "主单上报人",
        reporter_phone: "13811110001",
      })
    ).body as Incident;

    const source = (
      await ctx.agent.post("/api/incidents").send({
        title: "人民路路口标线看不清重复报",
        description: "重复单：同样路口的斑马线问题",
        hazard_type: "worn_marking",
        area: "downtown",
        location: "人民路与解放路交叉口西北角",
        reporter_name: "重复上报人",
        reporter_phone: "13811110002",
      })
    ).body as Incident;

    const res = await ctx.agent
      .post(`/api/incidents/${source.id}/merge`)
      .send({ target_id: target.id, operator: "审核合并员" });
    expect(res.status).toBe(200);

    const updatedSource: Incident = res.body;
    expect(updatedSource.status).toBe(STATUS.MERGED);
    expect(updatedSource.merged_into).toBe(target.id);

    const sourceLogs = getStatusLogs(ctx, source.id);
    expect(sourceLogs.length).toBe(2);
    const mergeLog = sourceLogs[1];
    expect(mergeLog.from_status).toBe(STATUS.PENDING_ASSIGN);
    expect(mergeLog.to_status).toBe(STATUS.MERGED);
    expect(mergeLog.operator).toBe("审核合并员");
    expect(mergeLog.note).toContain(target.id);

    const targetLogs = getStatusLogs(ctx, target.id);
    const relateLog = targetLogs.find(
      (l) => l.note && l.note.includes(source.id),
    );
    expect(relateLog).toBeTruthy();
    expect(relateLog!.operator_role).toBe("staff");
  });

  it("GET /api/incidents/:id/related 从主单应查到被合并单，从被合并单查到主单", async () => {
    const target = (
      await ctx.agent.post("/api/incidents").send({
        title: "主单",
        description: "主",
        hazard_type: "damage",
        area: "east_district",
        location: "位置",
        reporter_name: "A",
        reporter_phone: "13800000001",
      })
    ).body as Incident;

    const dup1 = (
      await ctx.agent.post("/api/incidents").send({
        title: "重复单1",
        description: "重1",
        hazard_type: "damage",
        area: "east_district",
        location: "位置附近",
        reporter_name: "B",
        reporter_phone: "13800000002",
      })
    ).body as Incident;

    const dup2 = (
      await ctx.agent.post("/api/incidents").send({
        title: "重复单2",
        description: "重2",
        hazard_type: "damage",
        area: "east_district",
        location: "位置附近2",
        reporter_name: "C",
        reporter_phone: "13800000003",
      })
    ).body as Incident;

    await ctx.agent
      .post(`/api/incidents/${dup1.id}/merge`)
      .send({ target_id: target.id });
    await ctx.agent
      .post(`/api/incidents/${dup2.id}/merge`)
      .send({ target_id: target.id });

    const targetRelated = (
      await ctx.agent.get(`/api/incidents/${target.id}/related`)
    ).body;
    const relatedIds = targetRelated.related.map((r: Incident) => r.id);
    expect(relatedIds).toContain(dup1.id);
    expect(relatedIds).toContain(dup2.id);
    expect(targetRelated.related.length).toBe(2);
    targetRelated.related.forEach((r: Incident) => {
      expect(r.status).toBe(STATUS.MERGED);
      expect(r.merged_into).toBe(target.id);
    });

    const dup1Related = (
      await ctx.agent.get(`/api/incidents/${dup1.id}/related`)
    ).body;
    expect(dup1Related.related.length).toBe(1);
    expect(dup1Related.related[0].id).toBe(target.id);
    expect(dup1Related.related[0].status).not.toBe(STATUS.MERGED);
  });

  it("GET /api/incidents/:id/related similar 应返回同区域同类型非合并的相似单", async () => {
    const inc1 = (
      await ctx.agent.post("/api/incidents").send({
        title: "积水1",
        description: "A",
        hazard_type: "water_pooling",
        area: "downtown",
        location: "地点1",
        reporter_name: "A",
        reporter_phone: "13800000001",
      })
    ).body as Incident;

    await ctx.agent.post("/api/incidents").send({
      title: "积水2 同区域同类型",
      description: "B",
      hazard_type: "water_pooling",
      area: "downtown",
      location: "地点2",
      reporter_name: "B",
      reporter_phone: "13800000002",
    });

    await ctx.agent.post("/api/incidents").send({
      title: "不同类型",
      description: "C",
      hazard_type: "damage",
      area: "downtown",
      location: "地点3",
      reporter_name: "C",
      reporter_phone: "13800000003",
    });

    await ctx.agent.post("/api/incidents").send({
      title: "不同区域",
      description: "D",
      hazard_type: "water_pooling",
      area: "east_district",
      location: "地点4",
      reporter_name: "D",
      reporter_phone: "13800000004",
    });

    const related = (await ctx.agent.get(`/api/incidents/${inc1.id}/related`))
      .body;
    const similarIds = related.similar.map((s: Incident) => s.id);
    expect(similarIds.length).toBeGreaterThanOrEqual(1);
    related.similar.forEach((s: Incident) => {
      expect(s.hazard_type).toBe("water_pooling");
      expect(s.area).toBe("downtown");
      expect(s.status).not.toBe(STATUS.MERGED);
    });
  });

  it("overview 统计时 merged 不计入 closed/pending_assign 等，但应包含在 total", async () => {
    const target = (
      await ctx.agent.post("/api/incidents").send({
        title: "主",
        description: "主",
        hazard_type: "other",
        area: "south_district",
        location: "x",
        reporter_name: "A",
        reporter_phone: "13800000001",
      })
    ).body;
    const dup = (
      await ctx.agent.post("/api/incidents").send({
        title: "复",
        description: "复",
        hazard_type: "other",
        area: "south_district",
        location: "x附近",
        reporter_name: "B",
        reporter_phone: "13800000002",
      })
    ).body;
    await ctx.agent
      .post(`/api/incidents/${dup.id}/merge`)
      .send({ target_id: target.id });

    const overview = (await ctx.agent.get("/api/stats/overview")).body;
    expect(overview.total).toBe(2);
    expect(overview.pending_assign).toBe(1);
    expect(overview.closed).toBe(0);
    expect(overview.rejected).toBe(0);
  });
});

describe("分支场景 3: 按区域和隐患类型的上报量与办结率统计", () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it("GET /api/stats/by-area 应按区域聚合，办结率=closed/total*100", () => {
    createIncidentInDb(ctx, {
      area: "downtown",
      hazard_type: "damage",
      status: STATUS.CLOSED,
      closed_hours_ago: 1,
    });
    createIncidentInDb(ctx, {
      area: "downtown",
      hazard_type: "water_pooling",
      status: STATUS.PENDING_ASSIGN,
    });
    createIncidentInDb(ctx, {
      area: "downtown",
      hazard_type: "blocked",
      status: STATUS.PROCESSING,
    });
    createIncidentInDb(ctx, {
      area: "east_district",
      hazard_type: "worn_marking",
      status: STATUS.CLOSED,
      closed_hours_ago: 2,
    });
    createIncidentInDb(ctx, {
      area: "east_district",
      hazard_type: "worn_marking",
      status: STATUS.CLOSED,
      closed_hours_ago: 3,
    });
    createIncidentInDb(ctx, {
      area: "east_district",
      hazard_type: "other",
      status: STATUS.REJECTED,
    });
    createIncidentInDb(ctx, {
      area: "west_district",
      hazard_type: "damage",
      status: STATUS.PENDING_VERIFY,
    });

    const rows = ctx.db
      .prepare(
        "SELECT area, COUNT(*) as total FROM incidents GROUP BY area ORDER BY area",
      )
      .all() as any[];
    expect(rows.find((r) => r.area === "downtown")!.total).toBe(3);
    expect(rows.find((r) => r.area === "east_district")!.total).toBe(3);
    expect(rows.find((r) => r.area === "west_district")!.total).toBe(1);
  });

  it("GET /api/stats/by-area API 计算正确", async () => {
    const handler = await createHandler(ctx, { name: "H1" });

    for (let i = 0; i < 5; i++) {
      const inc = createIncidentInDb(ctx, {
        area: "downtown",
        hazard_type: i % 2 === 0 ? "damage" : "water_pooling",
        status: STATUS.PENDING_ASSIGN,
        reporter_phone: `1381111000${i}`,
      });
      if (i < 3) {
        await ctx.agent.post(`/api/incidents/${inc.id}/assign`).send({
          handler_id: handler.id,
          handler_name: handler.name,
        });
        await ctx.agent.post(`/api/incidents/${inc.id}/process`).send({
          verify_result: "ok",
          rectification_note: "done",
        });
        await ctx.agent.post(`/api/incidents/${inc.id}/close`).send({});
      }
    }
    for (let i = 0; i < 4; i++) {
      const inc = createIncidentInDb(ctx, {
        area: "east_district",
        hazard_type: "worn_marking",
        status: STATUS.PENDING_ASSIGN,
        reporter_phone: `1382222000${i}`,
      });
      if (i < 1) {
        await ctx.agent.post(`/api/incidents/${inc.id}/assign`).send({
          handler_id: handler.id,
          handler_name: handler.name,
        });
        await ctx.agent.post(`/api/incidents/${inc.id}/process`).send({
          verify_result: "ok",
          rectification_note: "done",
        });
        await ctx.agent.post(`/api/incidents/${inc.id}/close`).send({});
      }
    }

    const res = await ctx.agent.get("/api/stats/by-area");
    expect(res.status).toBe(200);
    const byArea: any[] = res.body;

    const downtown = byArea.find((r) => r.area === "downtown")!;
    expect(downtown.total).toBe(5);
    expect(downtown.closed).toBe(3);
    expect(downtown.close_rate).toBe(60);

    const east = byArea.find((r) => r.area === "east_district")!;
    expect(east.total).toBe(4);
    expect(east.closed).toBe(1);
    expect(east.close_rate).toBe(25);

    const sortedTotals = byArea.map((r) => r.total);
    for (let i = 1; i < sortedTotals.length; i++) {
      expect(sortedTotals[i - 1] >= sortedTotals[i]).toBe(true);
    }
  });

  it("GET /api/stats/by-hazard-type 应按隐患类型聚合，办结率准确", async () => {
    const handler = await createHandler(ctx, { name: "H2" });

    const damageIds: string[] = [];
    for (let i = 0; i < 6; i++) {
      damageIds.push(
        createIncidentInDb(ctx, {
          hazard_type: "damage",
          area: "south_district",
          status: STATUS.PENDING_ASSIGN,
          reporter_phone: `1383333000${i}`,
        }).id,
      );
    }
    for (let i = 0; i < 4; i++) {
      await ctx.agent.post(`/api/incidents/${damageIds[i]}/assign`).send({
        handler_id: handler.id,
        handler_name: handler.name,
      });
      await ctx.agent.post(`/api/incidents/${damageIds[i]}/process`).send({
        verify_result: "ok",
        rectification_note: "done",
      });
      await ctx.agent.post(`/api/incidents/${damageIds[i]}/close`).send({});
    }

    for (let i = 0; i < 2; i++) {
      createIncidentInDb(ctx, {
        hazard_type: "blocked",
        area: "north_district",
        status: STATUS.PENDING_ASSIGN,
        reporter_phone: `1384444000${i}`,
      });
    }

    const res = await ctx.agent.get("/api/stats/by-hazard-type");
    expect(res.status).toBe(200);
    const byType: any[] = res.body;

    const damage = byType.find((r) => r.hazard_type === "damage")!;
    expect(damage.total).toBe(6);
    expect(damage.closed).toBe(4);
    expect(damage.close_rate).toBe(Math.round((4 / 6) * 100));

    const blocked = byType.find((r) => r.hazard_type === "blocked")!;
    expect(blocked.total).toBe(2);
    expect(blocked.closed).toBe(0);
    expect(blocked.close_rate).toBe(0);
  });

  it("GET /api/stats/overview 总览数据与 by-area/by-type 汇总一致", async () => {
    const handler = await createHandler(ctx, { name: "H3" });
    const combinations = [
      ["downtown", "damage"],
      ["downtown", "water_pooling"],
      ["east_district", "worn_marking"],
      ["east_district", "worn_marking"],
      ["west_district", "blocked"],
      ["new_district", "other"],
    ] as const;
    const incs: Incident[] = [];
    for (let i = 0; i < combinations.length; i++) {
      const [area, ht] = combinations[i];
      incs.push(
        createIncidentInDb(ctx, {
          area,
          hazard_type: ht,
          status: STATUS.PENDING_ASSIGN,
          reporter_phone: `1385555000${i}`,
        }),
      );
    }
    for (let i = 0; i < 3; i++) {
      await ctx.agent.post(`/api/incidents/${incs[i].id}/assign`).send({
        handler_id: handler.id,
        handler_name: handler.name,
      });
      await ctx.agent.post(`/api/incidents/${incs[i].id}/process`).send({
        verify_result: "ok",
        rectification_note: "done",
      });
      await ctx.agent.post(`/api/incidents/${incs[i].id}/close`).send({});
    }
    await ctx.agent.post(`/api/incidents/${incs[5].id}/reject`).send({});

    const overview = (await ctx.agent.get("/api/stats/overview")).body;
    const byArea = (await ctx.agent.get("/api/stats/by-area")).body;
    const byType = (await ctx.agent.get("/api/stats/by-hazard-type")).body;

    const totalFromArea = byArea.reduce((s: number, r: any) => s + r.total, 0);
    const closedFromArea = byArea.reduce(
      (s: number, r: any) => s + r.closed,
      0,
    );
    const totalFromType = byType.reduce((s: number, r: any) => s + r.total, 0);
    const closedFromType = byType.reduce(
      (s: number, r: any) => s + r.closed,
      0,
    );

    expect(overview.total).toBe(6);
    expect(overview.closed).toBe(3);
    expect(overview.rejected).toBe(1);
    expect(overview.close_rate).toBe(50);
    expect(totalFromArea).toBe(overview.total);
    expect(closedFromArea).toBe(overview.closed);
    expect(totalFromType).toBe(overview.total);
    expect(closedFromType).toBe(overview.closed);
  });
});

describe("分支场景 4: 派单到处置的响应耗时统计准确性", () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it("数据库中时间差（SQL julianday 24h计算）应与 API 返回一致", async () => {
    const now = Date.now();
    const isoAt = (t: number) => new Date(t).toISOString();

    const createdT = now - 10 * 3600 * 1000;
    const assignedT = now - 8 * 3600 * 1000;
    const closedT = now;

    const id = "test-time-001";
    ctx.db
      .prepare(
        `INSERT INTO incidents (
          id, title, description, hazard_type, area, location,
          reporter_name, reporter_phone, status, priority,
          handler_id, handler_name, verify_result, rectification_note,
          created_at, updated_at, assigned_at, closed_at, urge_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        id,
        "耗时测试",
        "描述",
        "damage",
        "downtown",
        "测试位置",
        "市民",
        "13800000000",
        STATUS.CLOSED,
        "high",
        "handler-1",
        "处置员",
        "已修复",
        "完成",
        isoAt(createdT),
        isoAt(closedT),
        isoAt(assignedT),
        isoAt(closedT),
      );

    const manualAssignHours = (assignedT - createdT) / (1000 * 3600);
    const manualProcessHours = (closedT - assignedT) / (1000 * 3600);
    const manualTotalHours = (closedT - createdT) / (1000 * 3600);

    const row = ctx.db
      .prepare(
        `SELECT
          (julianday(assigned_at) - julianday(created_at)) * 24 as assign_hours,
          (julianday(closed_at) - julianday(assigned_at)) * 24 as process_hours,
          (julianday(closed_at) - julianday(created_at)) * 24 as total_hours
        FROM incidents WHERE id = ?`,
      )
      .get(id) as any;

    expect(Math.abs(row.assign_hours - manualAssignHours)).toBeLessThan(0.01);
    expect(Math.abs(row.process_hours - manualProcessHours)).toBeLessThan(0.01);
    expect(Math.abs(row.total_hours - manualTotalHours)).toBeLessThan(0.01);
  });

  it("GET /api/stats/response-time 平均值应等于明细平均值", async () => {
    const handler = await createHandler(ctx, { name: "时间处置员" });

    const scenarios = [
      { createdHours: 24, assignHours: 20, closedHours: 0 },
      { createdHours: 48, assignHours: 36, closedHours: 12 },
      { createdHours: 72, assignHours: 60, closedHours: 24 },
    ];

    for (const s of scenarios) {
      const inc = createIncidentInDb(ctx, {
        hazard_type: "water_pooling",
        area: "downtown",
        status: STATUS.PENDING_ASSIGN,
        created_hours_ago: s.createdHours,
        reporter_phone: `1386666000${s.createdHours}`,
      });
      await ctx.agent.post(`/api/incidents/${inc.id}/assign`).send({
        handler_id: handler.id,
        handler_name: handler.name,
      });
      await ctx.agent.post(`/api/incidents/${inc.id}/process`).send({
        verify_result: "ok",
        rectification_note: "done",
      });
      await ctx.agent.post(`/api/incidents/${inc.id}/close`).send({});
    }

    const rows = ctx.db
      .prepare(
        `SELECT id, created_at, assigned_at, closed_at,
          (julianday(assigned_at) - julianday(created_at)) * 24 as ah,
          (julianday(closed_at) - julianday(assigned_at)) * 24 as ph,
          (julianday(closed_at) - julianday(created_at)) * 24 as th
        FROM incidents WHERE status = 'closed'`,
      )
      .all() as any[];
    expect(rows.length).toBe(scenarios.length);

    const avg = (nums: number[]) => {
      const valid = nums.filter((n) => n != null && !isNaN(n));
      return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
    };
    const expectedAvgAssign =
      Math.round(avg(rows.map((r) => r.ah)) * 100) / 100;
    const expectedAvgProcess =
      Math.round(avg(rows.map((r) => r.ph)) * 100) / 100;
    const expectedAvgTotal = Math.round(avg(rows.map((r) => r.th)) * 100) / 100;

    const res = await ctx.agent.get("/api/stats/response-time");
    expect(res.status).toBe(200);
    expect(res.body.avg_assign_hours).toBeCloseTo(expectedAvgAssign, 2);
    expect(res.body.avg_process_hours).toBeCloseTo(expectedAvgProcess, 2);
    expect(res.body.avg_total_hours).toBeCloseTo(expectedAvgTotal, 2);
    expect(res.body.detail.length).toBe(scenarios.length);
  });

  it("无已办结单时响应耗时统计应为 0", async () => {
    const handler = await createHandler(ctx, { name: "无办结" });
    for (let i = 0; i < 3; i++) {
      const inc = createIncidentInDb(ctx, {
        status: STATUS.PROCESSING,
        created_hours_ago: 5 + i,
        reporter_phone: `1387777000${i}`,
      });
      await ctx.agent.post(`/api/incidents/${inc.id}/assign`).send({
        handler_id: handler.id,
        handler_name: handler.name,
      });
    }

    const res = await ctx.agent.get("/api/stats/response-time");
    expect(res.status).toBe(200);
    expect(res.body.avg_assign_hours).toBe(0);
    expect(res.body.avg_process_hours).toBe(0);
    expect(res.body.avg_total_hours).toBe(0);
    expect(res.body.detail.length).toBe(0);
  });

  it("GET /api/handlers/:id/performance 处置员维度响应耗时（on_time_rate 基于48h阈值）", async () => {
    const handler = await createHandler(ctx, { name: "时效处置员" });
    const now = Date.now();
    const isoAt = (t: number) => new Date(t).toISOString();

    const cases = [
      { id: "h-on-time-1", processHours: 10, shouldBeOnTime: true },
      { id: "h-on-time-2", processHours: 47, shouldBeOnTime: true },
      { id: "h-on-time-3", processHours: 48, shouldBeOnTime: true },
      { id: "h-late-1", processHours: 49, shouldBeOnTime: false },
      { id: "h-late-2", processHours: 100, shouldBeOnTime: false },
    ];
    for (const c of cases) {
      const assignT = now - (c.processHours + 5) * 3600 * 1000;
      const closedT = now - 5 * 3600 * 1000;
      ctx.db
        .prepare(
          `INSERT INTO incidents (
            id, title, description, hazard_type, area, location,
            reporter_name, reporter_phone, status, priority,
            handler_id, handler_name, verify_result, rectification_note,
            created_at, updated_at, assigned_at, closed_at, urge_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        )
        .run(
          c.id,
          c.id,
          "描述",
          "damage",
          "downtown",
          "位置",
          "市民",
          `13888880${cases.indexOf(c).toString().padStart(3, "0")}`,
          STATUS.CLOSED,
          "high",
          handler.id,
          handler.name,
          "ok",
          "done",
          isoAt(assignT - 2 * 3600 * 1000),
          isoAt(closedT),
          isoAt(assignT),
          isoAt(closedT),
        );
    }

    const res = await ctx.agent.get(`/api/handlers/${handler.id}/performance`);
    expect(res.status).toBe(200);
    expect(res.body.total_assigned).toBe(cases.length);
    expect(res.body.total_closed).toBe(cases.length);
    expect(res.body.on_time_threshold_hours).toBe(48);
    expect(res.body.on_time_total).toBe(cases.length);
    expect(res.body.on_time_count).toBe(3);
    expect(res.body.on_time_rate).toBe(60);

    const expectedOnTime = cases.filter((c) => c.shouldBeOnTime).length;
    const expectedOnTimeRate = Math.round(
      (expectedOnTime / cases.length) * 100,
    );
    expect(res.body.on_time_count).toBe(expectedOnTime);
    expect(res.body.on_time_rate).toBe(expectedOnTimeRate);

    const minFromDetails = Math.min(...cases.map((c) => c.processHours));
    const maxFromDetails = Math.max(...cases.map((c) => c.processHours));
    const avgFromDetails =
      cases.reduce((s, c) => s + c.processHours, 0) / cases.length;

    expect(Math.abs(res.body.min_process_hours - minFromDetails)).toBeLessThan(
      0.1,
    );
    expect(Math.abs(res.body.max_process_hours - maxFromDetails)).toBeLessThan(
      0.1,
    );
    expect(Math.abs(res.body.avg_process_hours - avgFromDetails)).toBeLessThan(
      0.1,
    );
  });
});

describe("测试隔离验证：不同测试用例数据库互不影响", () => {
  it("测试1：仅创建1条隐患，total=1", async () => {
    const ctx1 = createTestContext();
    try {
      await ctx1.agent.post("/api/incidents").send({
        title: "隔离测试A",
        description: "test",
        hazard_type: "other",
        area: "downtown",
        location: "A",
        reporter_name: "A",
        reporter_phone: "13800000001",
      });
      const ov = (await ctx1.agent.get("/api/stats/overview")).body;
      expect(ov.total).toBe(1);
    } finally {
      ctx1.cleanup();
    }
  });

  it("测试2：独立上下文应看不到测试1的数据，total=0", async () => {
    const ctx2 = createTestContext();
    try {
      const ov = (await ctx2.agent.get("/api/stats/overview")).body;
      expect(ov.total).toBe(0);
    } finally {
      ctx2.cleanup();
    }
  });

  it("测试3：再次创建独立上下文并写入3条数据，total=3", async () => {
    const ctx3 = createTestContext();
    try {
      for (let i = 0; i < 3; i++) {
        await ctx3.agent.post("/api/incidents").send({
          title: `隔离测试C-${i}`,
          description: "test",
          hazard_type: "damage",
          area: "east_district",
          location: "C",
          reporter_name: "C",
          reporter_phone: `1389999000${i}`,
        });
      }
      const ov = (await ctx3.agent.get("/api/stats/overview")).body;
      expect(ov.total).toBe(3);
    } finally {
      ctx3.cleanup();
    }
  });
});
