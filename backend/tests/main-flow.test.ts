import { STATUS } from "../src/types";
import type { Incident, StatusLog, Handler } from "../src/types";
import {
  createTestContext,
  createHandler,
  getStatusLogs,
  type TestContext,
} from "./setup";

describe("主路径: 市民提交 → 派单 → 处置核实 → 办结 → 市民评价", () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  describe("Step 1: 市民提交隐患上报", () => {
    it("POST /api/incidents 应成功创建隐患单，状态为 pending_assign，生成状态日志", async () => {
      const payload = {
        title: "人民广场斑马线大面积积水",
        description:
          "昨晚下雨后，人民广场东侧斑马线有大片积水，行人过马路容易滑倒。",
        hazard_type: "water_pooling",
        area: "downtown",
        location: "人民广场东侧 解放大道100号前",
        latitude: 30.2741,
        longitude: 120.1551,
        reporter_name: "王阿姨",
        reporter_phone: "13912345678",
        photos: "[]",
      };

      const res = await ctx.agent.post("/api/incidents").send(payload);
      expect(res.status).toBe(200);

      const incident: Incident = res.body;
      expect(incident.id).toBeTruthy();
      expect(incident.title).toBe(payload.title);
      expect(incident.description).toBe(payload.description);
      expect(incident.hazard_type).toBe(payload.hazard_type);
      expect(incident.area).toBe(payload.area);
      expect(incident.location).toBe(payload.location);
      expect(incident.reporter_name).toBe(payload.reporter_name);
      expect(incident.reporter_phone).toBe(payload.reporter_phone);
      expect(incident.status).toBe(STATUS.PENDING_ASSIGN);
      expect(incident.priority).toBe("medium");
      expect(incident.created_at).toBeTruthy();
      expect(incident.updated_at).toBeTruthy();
      expect(incident.handler_id).toBeNull();
      expect(incident.handler_name).toBeNull();

      const logs = getStatusLogs(ctx, incident.id);
      expect(logs.length).toBe(1);
      expect(logs[0].from_status).toBeNull();
      expect(logs[0].to_status).toBe(STATUS.PENDING_ASSIGN);
      expect(logs[0].operator).toBe(payload.reporter_name);
      expect(logs[0].operator_role).toBe("citizen");
      expect(logs[0].note).toContain("提交隐患上报");
    });

    it("不同隐患类型应设置正确的优先级", async () => {
      const cases = [
        { hazard_type: "damage", expected: "high" },
        { hazard_type: "blocked", expected: "high" },
        { hazard_type: "water_pooling", expected: "medium" },
        { hazard_type: "worn_marking", expected: "low" },
        { hazard_type: "other", expected: "low" },
      ];
      for (const c of cases) {
        const res = await ctx.agent.post("/api/incidents").send({
          title: `测试类型 ${c.hazard_type}`,
          description: "描述",
          hazard_type: c.hazard_type,
          area: "downtown",
          location: "测试位置",
          reporter_name: "测试人",
          reporter_phone: "13800000000",
        });
        expect(res.status).toBe(200);
        expect(res.body.priority).toBe(c.expected);
      }
    });
  });

  describe("Step 2: 后台派单给处置人", () => {
    let incident: Incident;
    let handler: Handler;

    beforeEach(async () => {
      handler = await createHandler(ctx, {
        name: "张处置",
        department: "市政一队",
      });
      const createRes = await ctx.agent.post("/api/incidents").send({
        title: "待派单测试隐患",
        description: "需要派单给处置员",
        hazard_type: "damage",
        area: "downtown",
        location: "测试位置",
        reporter_name: "李市民",
        reporter_phone: "13811112222",
      });
      incident = createRes.body;
    });

    it("POST /api/incidents/:id/assign 应将状态变为 processing，记录处置人信息和派单时间", async () => {
      const res = await ctx.agent
        .post(`/api/incidents/${incident.id}/assign`)
        .send({
          handler_id: handler.id,
          handler_name: handler.name,
          operator: "管理员小王",
        });
      expect(res.status).toBe(200);

      const updated: Incident = res.body;
      expect(updated.status).toBe(STATUS.PROCESSING);
      expect(updated.handler_id).toBe(handler.id);
      expect(updated.handler_name).toBe(handler.name);
      expect(updated.assigned_at).toBeTruthy();
      expect(updated.updated_at >= updated.assigned_at!).toBe(true);

      const logs = getStatusLogs(ctx, incident.id);
      const assignLog = logs.find((l) => l.to_status === STATUS.PROCESSING);
      expect(assignLog).toBeTruthy();
      expect(assignLog!.from_status).toBe(STATUS.PENDING_ASSIGN);
      expect(assignLog!.to_status).toBe(STATUS.PROCESSING);
      expect(assignLog!.operator).toBe("管理员小王");
      expect(assignLog!.operator_role).toBe("staff");
      expect(assignLog!.note).toContain(handler.name);

      const detailRes = await ctx.agent.get(`/api/incidents/${incident.id}`);
      expect(detailRes.status).toBe(200);
      const logsFromApi = detailRes.body.logs as StatusLog[];
      expect(logsFromApi.length).toBe(2);
      expect(logsFromApi[1].to_status).toBe(STATUS.PROCESSING);
    });

    it("GET /api/handlers/:id/todos 处置人工作台应能看到新派工单", async () => {
      await ctx.agent
        .post(`/api/incidents/${incident.id}/assign`)
        .send({ handler_id: handler.id, handler_name: handler.name });

      const res = await ctx.agent.get(`/api/handlers/${handler.id}/todos`);
      expect(res.status).toBe(200);
      expect(res.body.handler.id).toBe(handler.id);
      expect(res.body.total).toBe(1);
      expect(res.body.summary.processing_count).toBe(1);
      expect(res.body.list.length).toBe(1);
      expect(res.body.list[0].id).toBe(incident.id);
      expect(res.body.list[0].status).toBe(STATUS.PROCESSING);
    });
  });

  describe("Step 3: 处置人回填核实结果", () => {
    let incident: Incident;
    let handler: Handler;

    beforeEach(async () => {
      handler = await createHandler(ctx, { name: "刘处置" });
      const createRes = await ctx.agent.post("/api/incidents").send({
        title: "处置中隐患",
        description: "需要处置员核实回填",
        hazard_type: "worn_marking",
        area: "east_district",
        location: "测试位置2",
        reporter_name: "赵市民",
        reporter_phone: "13833334444",
      });
      incident = createRes.body;
      await ctx.agent
        .post(`/api/incidents/${incident.id}/assign`)
        .send({ handler_id: handler.id, handler_name: handler.name });
    });

    it("POST /api/incidents/:id/process 应将状态变为 pending_verify，保存核实信息", async () => {
      const res = await ctx.agent
        .post(`/api/incidents/${incident.id}/process`)
        .send({
          verify_result: "已核实，斑马线已重新施划完毕，标线清晰可见",
          rectification_photos: '["/uploads/after1.jpg"]',
          rectification_note: "安排施工队重新施划热熔标线约15平方米",
          operator: handler.name,
        });
      expect(res.status).toBe(200);

      const updated: Incident = res.body;
      expect(updated.status).toBe(STATUS.PENDING_VERIFY);
      expect(updated.verify_result).toBe(
        "已核实，斑马线已重新施划完毕，标线清晰可见",
      );
      expect(updated.rectification_photos).toBe('["/uploads/after1.jpg"]');
      expect(updated.rectification_note).toBe(
        "安排施工队重新施划热熔标线约15平方米",
      );

      const logs = getStatusLogs(ctx, incident.id);
      const processLog = logs.find(
        (l) => l.to_status === STATUS.PENDING_VERIFY,
      );
      expect(processLog).toBeTruthy();
      expect(processLog!.from_status).toBe(STATUS.PROCESSING);
      expect(processLog!.operator).toBe(handler.name);
      expect(processLog!.operator_role).toBe("handler");
      expect(processLog!.note).toContain("处置完成");
    });

    it("未派单的隐患尝试处置应能处理（注：系统不校验状态，允许任意流转）", async () => {
      const newIncidentRes = await ctx.agent.post("/api/incidents").send({
        title: "直接处置隐患",
        description: "未派单直接处置",
        hazard_type: "other",
        area: "west_district",
        location: "测试",
        reporter_name: "测试",
        reporter_phone: "13800000000",
      });
      const newInc = newIncidentRes.body;
      const res = await ctx.agent
        .post(`/api/incidents/${newInc.id}/process`)
        .send({
          verify_result: "已处理",
          rectification_note: "处理了",
        });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe(STATUS.PENDING_VERIFY);
    });
  });

  describe("Step 4: 后台核实通过并办结", () => {
    let incident: Incident;
    let handler: Handler;

    beforeEach(async () => {
      handler = await createHandler(ctx, { name: "陈处置" });
      const createRes = await ctx.agent.post("/api/incidents").send({
        title: "待核实隐患",
        description: "已处置待核实",
        hazard_type: "blocked",
        area: "south_district",
        location: "位置3",
        reporter_name: "孙市民",
        reporter_phone: "13855556666",
      });
      incident = createRes.body;
      await ctx.agent
        .post(`/api/incidents/${incident.id}/assign`)
        .send({ handler_id: handler.id, handler_name: handler.name });
      await ctx.agent.post(`/api/incidents/${incident.id}/process`).send({
        verify_result: "已清理占道经营",
        rectification_note: "联合城管劝离",
        operator: handler.name,
      });
    });

    it("POST /api/incidents/:id/close 应将状态变为 closed，写入办结时间", async () => {
      const res = await ctx.agent
        .post(`/api/incidents/${incident.id}/close`)
        .send({ operator: "核审员小李", note: "整改到位，同意办结" });
      expect(res.status).toBe(200);

      const updated: Incident = res.body;
      expect(updated.status).toBe(STATUS.CLOSED);
      expect(updated.closed_at).toBeTruthy();

      const logs = getStatusLogs(ctx, incident.id);
      const closeLog = logs.find((l) => l.to_status === STATUS.CLOSED);
      expect(closeLog).toBeTruthy();
      expect(closeLog!.from_status).toBe(STATUS.PENDING_VERIFY);
      expect(closeLog!.operator).toBe("核审员小李");
      expect(closeLog!.operator_role).toBe("staff");
      expect(closeLog!.note).toBe("整改到位，同意办结");
    });

    it("GET /api/incidents/:id 市民查看回执应包含完整流程记录", async () => {
      await ctx.agent.post(`/api/incidents/${incident.id}/close`).send({
        operator: "核审员",
      });

      const res = await ctx.agent.get(`/api/incidents/${incident.id}`);
      expect(res.status).toBe(200);
      const detail = res.body;

      expect(detail.status).toBe(STATUS.CLOSED);
      expect(detail.verify_result).toBeTruthy();
      expect(detail.rectification_note).toBeTruthy();
      expect(detail.closed_at).toBeTruthy();

      const logs: StatusLog[] = detail.logs;
      expect(logs.length).toBe(4);
      expect(logs[0].to_status).toBe(STATUS.PENDING_ASSIGN);
      expect(logs[1].to_status).toBe(STATUS.PROCESSING);
      expect(logs[2].to_status).toBe(STATUS.PENDING_VERIFY);
      expect(logs[3].to_status).toBe(STATUS.CLOSED);

      const roles = logs.map((l) => l.operator_role);
      expect(roles).toContain("citizen");
      expect(roles).toContain("staff");
      expect(roles).toContain("handler");
    });
  });

  describe("Step 5: 市民看到回执后打分评价", () => {
    let incident: Incident;
    let handler: Handler;

    beforeEach(async () => {
      handler = await createHandler(ctx, { name: "杨处置" });
      const createRes = await ctx.agent.post("/api/incidents").send({
        title: "待评价隐患",
        description: "完成待评",
        hazard_type: "water_pooling",
        area: "north_district",
        location: "位置4",
        reporter_name: "周市民",
        reporter_phone: "13877778888",
      });
      incident = createRes.body;
      await ctx.agent
        .post(`/api/incidents/${incident.id}/assign`)
        .send({ handler_id: handler.id, handler_name: handler.name });
      await ctx.agent.post(`/api/incidents/${incident.id}/process`).send({
        verify_result: "已排水清理",
        rectification_note: "疏通排水口",
        operator: handler.name,
      });
      await ctx.agent.post(`/api/incidents/${incident.id}/close`).send({
        operator: "核审员",
      });
    });

    it("POST /api/incidents/:id/rate 应保存评分和评价，状态不变仍为 closed", async () => {
      const res = await ctx.agent
        .post(`/api/incidents/${incident.id}/rate`)
        .send({ rating: 5, rating_comment: "处理速度很快，非常满意！" });
      expect(res.status).toBe(200);

      const updated: Incident = res.body;
      expect(updated.status).toBe(STATUS.CLOSED);
      expect(updated.rating).toBe(5);
      expect(updated.rating_comment).toBe("处理速度很快，非常满意！");

      const logs = getStatusLogs(ctx, incident.id);
      const rateLog = logs.find((l) => l.note && l.note.includes("市民评价"));
      expect(rateLog).toBeTruthy();
      expect(rateLog!.from_status).toBe(STATUS.CLOSED);
      expect(rateLog!.to_status).toBe(STATUS.CLOSED);
      expect(rateLog!.operator_role).toBe("citizen");
      expect(rateLog!.note).toContain("5星");
    });

    it("市民可打 1-4 分给出差评", async () => {
      const res = await ctx.agent
        .post(`/api/incidents/${incident.id}/rate`)
        .send({ rating: 2, rating_comment: "处理有点慢，效果一般" });
      expect(res.status).toBe(200);
      expect(res.body.rating).toBe(2);
      expect(res.body.rating_comment).toBe("处理有点慢，效果一般");
    });

    it("GET /api/handlers/:id/performance 处置员绩效应包含平均分", async () => {
      await ctx.agent
        .post(`/api/incidents/${incident.id}/rate`)
        .send({ rating: 5, rating_comment: "好评" });

      const res = await ctx.agent.get(
        `/api/handlers/${handler.id}/performance`,
      );
      expect(res.status).toBe(200);
      expect(res.body.total_closed).toBe(1);
      expect(res.body.avg_rating).toBe(5);
      expect(res.body.rating_count).toBe(1);
      expect(res.body.rating_distribution.length).toBeGreaterThan(0);
      expect(res.body.recent_ratings.length).toBe(1);
      expect(res.body.recent_ratings[0].rating).toBe(5);
    });
  });

  describe("全链路验证：完整流程状态流转和日志完整性", () => {
    it("从提交到评价的完整流程应包含 6 条状态记录，状态顺序正确", async () => {
      const handler = await createHandler(ctx, { name: "全流程处置" });

      const inc: Incident = (
        await ctx.agent.post("/api/incidents").send({
          title: "全流程测试",
          description: "完整路径测试隐患",
          hazard_type: "damage",
          area: "new_district",
          location: "全流程位置",
          reporter_name: "吴市民",
          reporter_phone: "13899990000",
        })
      ).body;

      await ctx.agent.post(`/api/incidents/${inc.id}/assign`).send({
        handler_id: handler.id,
        handler_name: handler.name,
        operator: "流程管理员",
      });
      await ctx.agent.post(`/api/incidents/${inc.id}/process`).send({
        verify_result: "已修复",
        rectification_note: "修复完成",
        operator: handler.name,
      });
      await ctx.agent.post(`/api/incidents/${inc.id}/close`).send({
        operator: "流程核审员",
      });
      await ctx.agent.post(`/api/incidents/${inc.id}/rate`).send({
        rating: 5,
        rating_comment: "满分",
      });

      const finalDetail = (await ctx.agent.get(`/api/incidents/${inc.id}`))
        .body;
      const logs: StatusLog[] = finalDetail.logs;

      expect(finalDetail.status).toBe(STATUS.CLOSED);
      expect(finalDetail.rating).toBe(5);

      expect(logs.length).toBe(5);
      const transitions = logs.map((l) => ({
        from: l.from_status,
        to: l.to_status,
        role: l.operator_role,
      }));

      expect(transitions[0]).toEqual({
        from: null,
        to: STATUS.PENDING_ASSIGN,
        role: "citizen",
      });
      expect(transitions[1]).toEqual({
        from: STATUS.PENDING_ASSIGN,
        to: STATUS.PROCESSING,
        role: "staff",
      });
      expect(transitions[2]).toEqual({
        from: STATUS.PROCESSING,
        to: STATUS.PENDING_VERIFY,
        role: "handler",
      });
      expect(transitions[3]).toEqual({
        from: STATUS.PENDING_VERIFY,
        to: STATUS.CLOSED,
        role: "staff",
      });
      expect(transitions[4]).toEqual({
        from: STATUS.CLOSED,
        to: STATUS.CLOSED,
        role: "citizen",
      });

      const chronoValid = logs.every(
        (l, i) => i === 0 || l.created_at >= logs[i - 1].created_at,
      );
      expect(chronoValid).toBe(true);
    });
  });
});
