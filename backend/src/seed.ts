import { run, get, all } from "./utils/dbHelpers";
import { v4 as uuidv4 } from "uuid";
import { STATUS, HAZARD_TYPE_PRIORITY } from "./types";

async function seed() {
  console.log("开始初始化示例数据...");

  const existingHandlers = await all("SELECT COUNT(*) as count FROM handlers");
  if ((existingHandlers[0] as any).count === 0) {
    const handlersData = [
      {
        name: "张建国",
        phone: "13800138001",
        department: "市政养护一队",
        responsible_areas: "downtown,east_district",
      },
      {
        name: "李明华",
        phone: "13800138002",
        department: "市政养护一队",
        responsible_areas: "west_district,south_district",
      },
      {
        name: "王志强",
        phone: "13800138003",
        department: "市政养护二队",
        responsible_areas: "north_district,new_district",
      },
    ];
    for (const h of handlersData) {
      await run(
        "INSERT INTO handlers (id, name, phone, department, responsible_areas, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        [
          uuidv4(),
          h.name,
          h.phone,
          h.department,
          h.responsible_areas,
          new Date().toISOString(),
        ],
      );
    }
    console.log("  - 处置人员数据初始化完成");
  } else {
    console.log("  - 处置人员数据已存在，跳过");
  }

  const existingIncidents = await all(
    "SELECT COUNT(*) as count FROM incidents",
  );
  if ((existingIncidents[0] as any).count === 0) {
    const handlers = await all<any>("SELECT * FROM handlers");

    const now = Date.now();
    const hours = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

    const incidentsData = [
      {
        title: "人民广场斑马线大面积积水",
        description:
          "昨晚下雨后，人民广场东侧斑马线有大片积水，行人过马路容易滑倒，特别是老年人很危险。",
        hazard_type: "water_pooling",
        area: "downtown",
        location: "人民广场东侧 解放大道100号前",
        latitude: 30.2741,
        longitude: 120.1551,
        reporter_name: "王阿姨",
        reporter_phone: "13912345678",
        status: STATUS.PENDING_ASSIGN,
        photos: "[]",
        created: hours(1),
        updated: hours(1),
      },
      {
        title: "东环路斑马线磨损看不清",
        description:
          "东环路与建设路交叉口的斑马线，长期车辆碾压已经看不清楚了，晚上过马路很危险。",
        hazard_type: "worn_marking",
        area: "east_district",
        location: "东环路与建设路交叉口",
        latitude: 30.2791,
        longitude: 120.1851,
        reporter_name: "陈先生",
        reporter_phone: "13987654321",
        status: STATUS.PROCESSING,
        handler: handlers[0],
        photos: "[]",
        created: hours(20),
        updated: hours(18),
        assigned: hours(18),
      },
      {
        title: "西门口路面坑洼",
        description:
          "西门口公交站前的斑马线区域路面破损严重，有好几个坑，下雨积水，骑车容易摔跤。",
        hazard_type: "damage",
        area: "west_district",
        location: "西门路公交站旁",
        latitude: 30.2741,
        longitude: 120.1251,
        reporter_name: "刘女士",
        reporter_phone: "13811112222",
        status: STATUS.PENDING_VERIFY,
        handler: handlers[1],
        verify_result: "已核实，路面已修补平整",
        rectification_note: "安排施工队重新铺设沥青约2平方米，更换破损地砖3块",
        photos: "[]",
        rectification_photos: "[]",
        created: hours(72),
        updated: hours(8),
        assigned: hours(70),
        verified: hours(8),
      },
      {
        title: "南山路占道经营影响通行",
        description:
          "南山路美食街门口斑马线被小摊贩占据，行人被迫走在机动车道上，非常不安全。",
        hazard_type: "blocked",
        area: "south_district",
        location: "南山路美食街入口",
        latitude: 30.2541,
        longitude: 120.1551,
        reporter_name: "赵先生",
        reporter_phone: "13733334444",
        status: STATUS.CLOSED,
        handler: handlers[1],
        verify_result: "已联合城管清理占道经营",
        rectification_note:
          "联合城管执法大队，对占道摊贩进行劝离，后续加强巡查频次",
        rating: 5,
        rating_comment: "处理速度很快，现在走路安全多了，谢谢！",
        photos: "[]",
        rectification_photos: "[]",
        created: hours(168),
        updated: hours(120),
        assigned: hours(165),
        verified: hours(130),
        closed: hours(120),
      },
      {
        title: "新城大道交叉口标线模糊",
        description:
          "新城大道与科技路交叉口的停止线和斑马线都很模糊，司机容易闯红灯。",
        hazard_type: "worn_marking",
        area: "new_district",
        location: "新城大道与科技路交叉口",
        latitude: 30.2941,
        longitude: 120.1951,
        reporter_name: "周师傅",
        reporter_phone: "13655556666",
        status: STATUS.PENDING_ASSIGN,
        photos: "[]",
        created: hours(3),
        updated: hours(3),
      },
      {
        title: "北城公园门口积水严重",
        description: "北城公园正门口的斑马线每次下雨都积水很深，根本无法通过。",
        hazard_type: "water_pooling",
        area: "north_district",
        location: "北城公园正门 北城路50号",
        latitude: 30.2941,
        longitude: 120.1551,
        reporter_name: "孙女士",
        reporter_phone: "13577778888",
        status: STATUS.PROCESSING,
        handler: handlers[2],
        photos: "[]",
        created: hours(30),
        updated: hours(25),
        assigned: hours(25),
      },
      {
        title: "解放路窨井盖沉降",
        description:
          "解放路与中山路交叉口附近斑马线处有一窨井盖明显沉降，车轮碾过巨响，骑行者容易失去平衡。",
        hazard_type: "damage",
        area: "downtown",
        location: "解放路与中山路交叉口西北侧",
        latitude: 30.2721,
        longitude: 120.1571,
        reporter_name: "吴先生",
        reporter_phone: "13499990000",
        status: STATUS.PENDING_VERIFY,
        handler: handlers[0],
        verify_result: "已更换新井盖并加固",
        rectification_note: "更换重型球墨铸铁井盖1套，周边沥青加固",
        photos: "[]",
        rectification_photos: "[]",
        created: hours(50),
        updated: hours(5),
        assigned: hours(48),
        verified: hours(5),
      },
      {
        title: "东区小学门口护栏缺失",
        description:
          "东区小学门口的斑马线安全护栏被车撞坏了，还没修，小朋友上下学很危险。",
        hazard_type: "other",
        area: "east_district",
        location: "东区小学正门 学苑路1号",
        latitude: 30.2811,
        longitude: 120.1871,
        reporter_name: "郑老师",
        reporter_phone: "13400001111",
        status: STATUS.CLOSED,
        handler: handlers[0],
        verify_result: "护栏已修复，增加防撞柱",
        rectification_note: "修复破损护栏6米，加装防撞警示柱4根",
        rating: 5,
        rating_comment: "反应迅速，安全第一！点赞",
        photos: "[]",
        rectification_photos: "[]",
        created: hours(240),
        updated: hours(200),
        assigned: hours(235),
        verified: hours(210),
        closed: hours(200),
      },
      {
        title: "西郊菜场门口乱停车",
        description:
          "西郊菜场门口斑马线停满了买菜的电动车三轮车，行人根本无法正常通行。",
        hazard_type: "blocked",
        area: "west_district",
        location: "西郊菜场正门 西郊路88号",
        latitude: 30.2731,
        longitude: 120.1231,
        reporter_name: "钱大爷",
        reporter_phone: "13322223333",
        status: STATUS.REJECTED,
        photos: "[]",
        created: hours(48),
        updated: hours(40),
      },
      {
        title: "南山路地面标线不清重复报",
        description: "南山区南山路与学院路口斑马线磨损严重，看不清，很危险。",
        hazard_type: "worn_marking",
        area: "south_district",
        location: "南山路与学院路交叉口",
        latitude: 30.2521,
        longitude: 120.1531,
        reporter_name: "冯先生",
        reporter_phone: "13244445555",
        status: STATUS.PENDING_ASSIGN,
        photos: "[]",
        created: hours(0.5),
        updated: hours(0.5),
      },
    ];

    for (const inc of incidentsData) {
      const id = uuidv4();
      await run(
        `INSERT INTO incidents (id, title, description, hazard_type, area, location, latitude, longitude, reporter_name, reporter_phone, photos, status, priority, handler_id, handler_name, verify_result, rectification_photos, rectification_note, rating, rating_comment, created_at, updated_at, assigned_at, verified_at, closed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          inc.title,
          inc.description,
          inc.hazard_type,
          inc.area,
          inc.location,
          inc.latitude,
          inc.longitude,
          inc.reporter_name,
          inc.reporter_phone,
          inc.photos,
          inc.status,
          HAZARD_TYPE_PRIORITY[inc.hazard_type] || "medium",
          inc.handler?.id || null,
          inc.handler?.name || null,
          inc.verify_result || null,
          inc.rectification_photos || null,
          inc.rectification_note || null,
          inc.rating || null,
          inc.rating_comment || null,
          inc.created,
          inc.updated,
          inc.assigned || null,
          inc.verified || null,
          inc.closed || null,
        ],
      );

      let logEntries: Array<{
        from: any;
        to: string;
        op: string;
        role: string;
        note: string;
        time: string;
      }> = [];

      logEntries.push({
        from: null,
        to: STATUS.PENDING_ASSIGN,
        op: inc.reporter_name,
        role: "citizen",
        note: "市民提交隐患上报",
        time: inc.created,
      });

      if (inc.assigned) {
        logEntries.push({
          from: STATUS.PENDING_ASSIGN,
          to: STATUS.PROCESSING,
          op: "系统管理员",
          role: "staff",
          note: `派单给 ${inc.handler?.name}`,
          time: inc.assigned,
        });
      }
      if (inc.verified) {
        logEntries.push({
          from: STATUS.PROCESSING,
          to: STATUS.PENDING_VERIFY,
          op: inc.handler?.name || "处置人",
          role: "handler",
          note: "处置完成，提交核实",
          time: inc.verified,
        });
      }
      if (inc.closed) {
        logEntries.push({
          from: STATUS.PENDING_VERIFY,
          to: STATUS.CLOSED,
          op: "系统管理员",
          role: "staff",
          note: "核实通过，已办结",
          time: inc.closed,
        });
        if (inc.rating) {
          logEntries.push({
            from: STATUS.CLOSED,
            to: STATUS.CLOSED,
            op: inc.reporter_name,
            role: "citizen",
            note: `市民评价：${inc.rating}星 ${inc.rating_comment || ""}`,
            time: new Date(
              new Date(inc.closed).getTime() + 3600 * 1000,
            ).toISOString(),
          });
        }
      }
      if (inc.status === STATUS.REJECTED) {
        logEntries.push({
          from: STATUS.PENDING_ASSIGN,
          to: STATUS.REJECTED,
          op: "系统管理员",
          role: "staff",
          note: "该区域属交警管辖范围，已转办相关部门",
          time: inc.updated,
        });
      }

      for (const log of logEntries) {
        await run(
          "INSERT INTO status_logs (incident_id, from_status, to_status, operator, operator_role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [id, log.from, log.to, log.op, log.role, log.note, log.time],
        );
      }
    }
    console.log("  - 隐患上报数据初始化完成（共10条，覆盖各种状态）");
  } else {
    console.log("  - 隐患上报数据已存在，跳过");
  }

  console.log("示例数据初始化完成！");
  process.exit(0);
}

seed().catch((err) => {
  console.error("初始化失败:", err);
  process.exit(1);
});
