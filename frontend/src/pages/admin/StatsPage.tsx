import { useEffect, useState } from "react";
import {
  Card,
  Table,
  Tag,
  Row,
  Col,
  Statistic,
  Progress,
  Space,
  Empty,
  Tabs,
} from "antd";
import {
  RiseOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  BarChartOutlined,
  EnvironmentOutlined,
  WarningOutlined,
  RocketOutlined,
  UserOutlined,
  StarOutlined,
  FieldTimeOutlined,
} from "@ant-design/icons";
import type { TabsProps } from "antd";
import api from "../../api/client";
import { AREA_LABEL, HAZARD_TYPE_LABEL } from "../../types";
import { formatTime } from "../../utils";

const areaLabel: Record<string, string> = AREA_LABEL;
const hzLabel: Record<string, string> = HAZARD_TYPE_LABEL;

function StatsPage() {
  const [overview, setOverview] = useState<any>({});
  const [byArea, setByArea] = useState<any[]>([]);
  const [byHazard, setByHazard] = useState<any[]>([]);
  const [response, setResponse] = useState<any>({});
  const [byHandler, setByHandler] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get("/stats/overview"),
      api.get("/stats/by-area"),
      api.get("/stats/by-hazard-type"),
      api.get("/stats/response-time"),
      api.get("/stats/by-handler"),
    ])
      .then(([o, a, h, r, bh]) => {
        setOverview(o.data);
        setByArea(a.data);
        setByHazard(h.data);
        setResponse(r.data);
        setByHandler(bh.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const areaColumns = [
    {
      title: "区域",
      dataIndex: "area",
      width: 140,
      render: (v: string) => (
        <Space>
          <EnvironmentOutlined style={{ color: "#1677ff" }} />
          {areaLabel[v] || v}
        </Space>
      ),
    },
    {
      title: "上报总数",
      dataIndex: "total",
      width: 120,
      render: (v: number) => <strong style={{ fontSize: 16 }}>{v}</strong>,
    },
    {
      title: "已办结",
      dataIndex: "closed",
      width: 120,
      render: (v: number) => (
        <span style={{ color: "#52c41a", fontWeight: 600 }}>{v}</span>
      ),
    },
    {
      title: "办结率",
      dataIndex: "close_rate",
      width: 200,
      render: (v: number) => (
        <Progress
          percent={v}
          size="small"
          status={v >= 80 ? "success" : "active"}
        />
      ),
    },
    {
      title: "未办结",
      width: 120,
      render: (_: any, r: any) => (
        <Tag color={r.total - r.closed > 0 ? "orange" : "default"}>
          {r.total - r.closed} 件
        </Tag>
      ),
    },
  ];

  const hazardColumns = [
    {
      title: "隐患类型",
      dataIndex: "hazard_type",
      width: 160,
      render: (v: string) => (
        <Space>
          <WarningOutlined style={{ color: "#fa8c16" }} />
          {hzLabel[v] || v}
        </Space>
      ),
    },
    {
      title: "上报总数",
      dataIndex: "total",
      width: 120,
      render: (v: number) => <strong style={{ fontSize: 16 }}>{v}</strong>,
    },
    {
      title: "已办结",
      dataIndex: "closed",
      width: 120,
      render: (v: number) => (
        <span style={{ color: "#52c41a", fontWeight: 600 }}>{v}</span>
      ),
    },
    {
      title: "办结率",
      dataIndex: "close_rate",
      width: 200,
      render: (v: number) => <Progress percent={v} size="small" />,
    },
    {
      title: "占比",
      width: 160,
      render: (_: any, r: any) => {
        const sum = byHazard.reduce((a, b) => a + b.total, 0);
        const pct = sum > 0 ? Math.round((r.total / sum) * 100) : 0;
        return (
          <Space>
            <Progress type="circle" percent={pct} size={40} />
            <span style={{ fontWeight: 600 }}>{pct}%</span>
          </Space>
        );
      },
    },
  ];

  const detailColumns = [
    {
      title: "隐患编号",
      dataIndex: "id",
      width: 140,
      render: (v: string) => (
        <span style={{ fontFamily: "monospace" }}>#{v.slice(0, 8)}</span>
      ),
    },
    {
      title: "区域",
      dataIndex: "area",
      width: 100,
      render: (v: string) => areaLabel[v] || v,
    },
    {
      title: "类型",
      dataIndex: "hazard_type",
      width: 100,
      render: (v: string) => hzLabel[v] || v,
    },
    {
      title: "派单响应(h)",
      dataIndex: "assign_hours",
      width: 120,
      render: (v: number) =>
        v != null ? (
          <span
            style={{
              color: v <= 2 ? "#52c41a" : v <= 8 ? "#fa8c16" : "#ff4d4f",
              fontWeight: 600,
            }}
          >
            {typeof v === "number" ? v.toFixed(2) : "-"}
          </span>
        ) : (
          <span style={{ color: "#ccc" }}>-</span>
        ),
    },
    {
      title: "处置耗时(h)",
      dataIndex: "process_hours",
      width: 120,
      render: (v: number) =>
        v != null ? (
          <span
            style={{
              color: v <= 24 ? "#52c41a" : v <= 72 ? "#fa8c16" : "#ff4d4f",
              fontWeight: 600,
            }}
          >
            {typeof v === "number" ? v.toFixed(2) : "-"}
          </span>
        ) : (
          <span style={{ color: "#ccc" }}>-</span>
        ),
    },
    {
      title: "总耗时(h)",
      dataIndex: "total_hours",
      width: 120,
      render: (v: number) =>
        v != null ? (
          <span
            style={{
              color: v <= 24 ? "#52c41a" : v <= 72 ? "#fa8c16" : "#ff4d4f",
              fontWeight: 600,
            }}
          >
            {typeof v === "number" ? v.toFixed(2) : "-"}
          </span>
        ) : (
          <span style={{ color: "#ccc" }}>-</span>
        ),
    },
    {
      title: "办结时间",
      dataIndex: "closed_at",
      width: 160,
      render: formatTime,
    },
  ];

  const overviewCards = [
    {
      title: "累计上报",
      value: overview.total || 0,
      color: "#1677ff",
      bg: "#e6f4ff",
      icon: <BarChartOutlined />,
    },
    {
      title: "已办结",
      value: overview.closed || 0,
      color: "#52c41a",
      bg: "#f6ffed",
      icon: <CheckCircleOutlined />,
    },
    {
      title: "办结率",
      value: `${overview.close_rate || 0}%`,
      color: "#13c2c2",
      bg: "#e6fffb",
      icon: <RiseOutlined />,
    },
    {
      title: "平均响应时长",
      value: `${response.avg_assign_hours || 0}h`,
      color: "#722ed1",
      bg: "#f9f0ff",
      icon: <RocketOutlined />,
    },
    {
      title: "平均处置时长",
      value: `${response.avg_process_hours || 0}h`,
      color: "#fa8c16",
      bg: "#fff7e6",
      icon: <ClockCircleOutlined />,
    },
    {
      title: "平均办结总时",
      value: `${response.avg_total_hours || 0}h`,
      color: "#eb2f96",
      bg: "#fff0f6",
      icon: <CheckCircleOutlined />,
    },
  ];

  const handlerColumns = [
    {
      title: "处置人",
      dataIndex: "name",
      width: 140,
      render: (v: string, r: any) => (
        <Space>
          <UserOutlined style={{ color: "#1677ff" }} />
          <div>
            <div style={{ fontWeight: 600 }}>{v}</div>
            <div style={{ fontSize: 12, color: "#9ca3af" }}>{r.department}</div>
          </div>
        </Space>
      ),
    },
    {
      title: "分配总数",
      dataIndex: "total",
      width: 100,
      render: (v: number) => <strong style={{ fontSize: 16 }}>{v}</strong>,
    },
    {
      title: "处置中",
      dataIndex: "processing",
      width: 80,
      render: (v: number) => <Tag color="blue">{v}</Tag>,
    },
    {
      title: "待核实",
      dataIndex: "pending_verify",
      width: 80,
      render: (v: number) => <Tag color="purple">{v}</Tag>,
    },
    {
      title: "已办结",
      dataIndex: "closed",
      width: 80,
      render: (v: number) => (
        <span style={{ color: "#52c41a", fontWeight: 600 }}>{v}</span>
      ),
    },
    {
      title: "办结率",
      dataIndex: "close_rate",
      width: 160,
      render: (v: number) => (
        <Progress
          percent={v}
          size="small"
          status={v >= 80 ? "success" : "active"}
        />
      ),
    },
    {
      title: "平均满意度",
      dataIndex: "avg_rating",
      width: 140,
      render: (v: number, r: any) => (
        <Space>
          <StarOutlined style={{ color: "#faad14" }} />
          <span style={{ fontWeight: 600, color: "#faad14" }}>{v || "-"}</span>
          {r.rating_count > 0 && (
            <span style={{ fontSize: 12, color: "#9ca3af" }}>
              ({r.rating_count}条)
            </span>
          )}
        </Space>
      ),
    },
    {
      title: "按时处置率",
      dataIndex: "on_time_rate",
      width: 160,
      render: (v: number) => (
        <Space>
          <FieldTimeOutlined style={{ color: "#13c2c2" }} />
          <span
            style={{
              fontWeight: 600,
              color: v >= 80 ? "#52c41a" : v >= 60 ? "#fa8c16" : "#ff4d4f",
            }}
          >
            {v}%
          </span>
          <Progress
            percent={v}
            size="small"
            style={{ width: 80 }}
            strokeColor={v >= 80 ? "#52c41a" : v >= 60 ? "#fa8c16" : "#ff4d4f"}
            showInfo={false}
          />
        </Space>
      ),
    },
  ];

  const tabItems: TabsProps["items"] = [
    {
      key: "area",
      label: "🏛️ 按区域统计",
      children: (
        <Table
          columns={areaColumns}
          dataSource={byArea}
          rowKey="area"
          loading={loading}
          pagination={false}
          locale={{ emptyText: <Empty description="暂无数据" /> }}
        />
      ),
    },
    {
      key: "hazard",
      label: "⚠️ 按隐患类型统计",
      children: (
        <Table
          columns={hazardColumns}
          dataSource={byHazard}
          rowKey="hazard_type"
          loading={loading}
          pagination={false}
          locale={{ emptyText: <Empty description="暂无数据" /> }}
        />
      ),
    },
    {
      key: "time",
      label: "⏱️ 响应时长明细",
      children: (
        <div>
          <div
            style={{
              marginBottom: 16,
              padding: 16,
              background: "linear-gradient(135deg, #f0f9ff 0%, #e6f7ff 100%)",
              borderRadius: 10,
            }}
          >
            <Row gutter={24}>
              <Col xs={12} md={8}>
                <Statistic
                  title={<span style={{ color: "#6b7280" }}>平均派单响应</span>}
                  value={response.avg_assign_hours || 0}
                  suffix="小时"
                  valueStyle={{ color: "#1677ff" }}
                />
              </Col>
              <Col xs={12} md={8}>
                <Statistic
                  title={<span style={{ color: "#6b7280" }}>平均处置耗时</span>}
                  value={response.avg_process_hours || 0}
                  suffix="小时"
                  valueStyle={{ color: "#722ed1" }}
                />
              </Col>
              <Col xs={24} md={8}>
                <Statistic
                  title={
                    <span style={{ color: "#6b7280" }}>平均办结总时长</span>
                  }
                  value={response.avg_total_hours || 0}
                  suffix="小时"
                  valueStyle={{ color: "#52c41a" }}
                />
              </Col>
            </Row>
          </div>
          <div style={{ marginBottom: 12, fontSize: 13, color: "#6b7280" }}>
            <strong>时长评级：</strong>
            <Tag color="green">≤24h 优秀</Tag>
            <Tag color="orange">24-72h 良好</Tag>
            <Tag color="red">{">"}72h 超时</Tag>
            （仅统计已办结隐患）
          </div>
          <Table
            columns={detailColumns}
            dataSource={response.detail || []}
            rowKey="id"
            loading={loading}
            pagination={{
              pageSize: 10,
              showTotal: (t) => `共 ${t} 条办结记录`,
            }}
            locale={{ emptyText: <Empty description="暂无办结记录" /> }}
            scroll={{ x: 900 }}
          />
        </div>
      ),
    },
    {
      key: "handler",
      label: "👷 按处置人统计",
      children: (
        <div>
          <div
            style={{
              marginBottom: 16,
              padding: 16,
              background: "linear-gradient(135deg, #f0f9ff 0%, #e6f7ff 100%)",
              borderRadius: 10,
            }}
          >
            <Row gutter={24}>
              <Col xs={12} md={8}>
                <Statistic
                  title={<span style={{ color: "#6b7280" }}>处置人员数</span>}
                  value={byHandler.length}
                  suffix="人"
                  valueStyle={{ color: "#1677ff" }}
                  prefix={<UserOutlined />}
                />
              </Col>
              <Col xs={12} md={8}>
                <Statistic
                  title={<span style={{ color: "#6b7280" }}>平均满意度</span>}
                  value={
                    byHandler.length > 0
                      ? Math.round(
                          (byHandler.reduce(
                            (s: number, h: any) => s + (h.avg_rating || 0),
                            0,
                          ) /
                            byHandler.filter((h: any) => h.avg_rating > 0)
                              .length || 1) * 10,
                        ) / 10
                      : 0
                  }
                  suffix="星"
                  valueStyle={{ color: "#faad14" }}
                  prefix={<StarOutlined />}
                />
              </Col>
              <Col xs={24} md={8}>
                <Statistic
                  title={<span style={{ color: "#6b7280" }}>平均按时率</span>}
                  value={
                    byHandler.length > 0
                      ? Math.round(
                          byHandler.reduce(
                            (s: number, h: any) => s + h.on_time_rate,
                            0,
                          ) / byHandler.length,
                        )
                      : 0
                  }
                  suffix="%"
                  valueStyle={{ color: "#13c2c2" }}
                  prefix={<FieldTimeOutlined />}
                />
              </Col>
            </Row>
          </div>
          <Table
            columns={handlerColumns}
            dataSource={byHandler}
            rowKey="id"
            loading={loading}
            pagination={false}
            locale={{ emptyText: <Empty description="暂无处置人员数据" /> }}
            scroll={{ x: 940 }}
          />
        </div>
      ),
    },
  ];

  return (
    <div>
      <h2 className="page-title">📊 数据统计中心</h2>

      <div className="dashboard-grid" style={{ marginBottom: 24 }}>
        {overviewCards.map((c) => (
          <div key={c.title} className="dashboard-stat">
            <Row align="middle" gutter={12}>
              <Col>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: c.bg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 22,
                    color: c.color,
                  }}
                >
                  {c.icon}
                </div>
              </Col>
              <Col flex="auto">
                <div className="label">{c.title}</div>
                <div className="value" style={{ color: c.color, fontSize: 24 }}>
                  {c.value}
                </div>
              </Col>
            </Row>
          </div>
        ))}
      </div>

      <Row gutter={24} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={12}>
          <Card
            title="🏛️ 区域办结率对比"
            style={{ borderRadius: 12, height: "100%" }}
            loading={loading}
          >
            {byArea.length > 0 ? (
              <Space direction="vertical" size={18} style={{ width: "100%" }}>
                {byArea.map((a) => (
                  <div key={a.area}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 8,
                      }}
                    >
                      <Space>
                        <EnvironmentOutlined style={{ color: "#1677ff" }} />
                        <strong>{areaLabel[a.area] || a.area}</strong>
                      </Space>
                      <Space size={16}>
                        <span style={{ color: "#6b7280" }}>
                          共 <strong>{a.total}</strong> 件
                        </span>
                        <span style={{ color: "#52c41a" }}>
                          办结 <strong>{a.closed}</strong>
                        </span>
                        <span
                          style={{
                            color: "#1677ff",
                            fontWeight: 600,
                            fontSize: 15,
                          }}
                        >
                          {a.close_rate}%
                        </span>
                      </Space>
                    </div>
                    <Progress
                      percent={a.close_rate}
                      strokeColor={{ "0%": "#91caff", "100%": "#1677ff" }}
                      size={["100%", 14]}
                      showInfo={false}
                    />
                  </div>
                ))}
              </Space>
            ) : (
              <Empty
                description="暂无数据"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            title="⚠️ 隐患类型占比"
            style={{ borderRadius: 12, height: "100%" }}
            loading={loading}
          >
            {byHazard.length > 0 ? (
              <Space direction="vertical" size={16} style={{ width: "100%" }}>
                {(() => {
                  const sum = byHazard.reduce((a, b) => a + b.total, 0);
                  const colors = [
                    "#1677ff",
                    "#fa8c16",
                    "#52c41a",
                    "#722ed1",
                    "#eb2f96",
                    "#13c2c2",
                  ];
                  return byHazard.map((h, i) => {
                    const pct = sum > 0 ? Math.round((h.total / sum) * 100) : 0;
                    return (
                      <Row key={h.hazard_type} align="middle" gutter={12}>
                        <Col span={6}>
                          <Tag
                            color={colors[i % colors.length]}
                            style={{ margin: 0 }}
                          >
                            {hzLabel[h.hazard_type] || h.hazard_type}
                          </Tag>
                        </Col>
                        <Col flex="auto">
                          <Progress
                            percent={pct}
                            showInfo={false}
                            strokeColor={colors[i % colors.length]}
                            size={["100%", 12]}
                          />
                        </Col>
                        <Col span={14} style={{ textAlign: "right" }}>
                          <Space size={16}>
                            <span style={{ color: "#6b7280", fontSize: 13 }}>
                              {h.total} 件
                            </span>
                            <span
                              style={{
                                fontWeight: 700,
                                fontSize: 16,
                                color: colors[i % colors.length],
                              }}
                            >
                              {pct}%
                            </span>
                          </Space>
                        </Col>
                      </Row>
                    );
                  });
                })()}
              </Space>
            ) : (
              <Empty
                description="暂无数据"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            )}
          </Card>
        </Col>
      </Row>

      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 0 }}>
        <Tabs
          defaultActiveKey="area"
          items={tabItems}
          style={{ padding: "0 24px" }}
          className="tabs-spaced"
        />
      </Card>
    </div>
  );
}

export default StatsPage;
