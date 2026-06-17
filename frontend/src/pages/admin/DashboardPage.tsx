import { useEffect, useState } from "react";
import {
  Card,
  Table,
  Tag,
  Progress,
  Row,
  Col,
  Statistic,
  Space,
  Image,
  Empty,
  Button,
} from "antd";
import {
  EyeOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  ClockCircleOutlined,
  SettingOutlined,
  FileTextOutlined,
  CloseCircleOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import api from "../../api/client";
import {
  Incident,
  STATUS_LABEL,
  STATUS_COLOR,
  HAZARD_TYPE_LABEL,
  AREA_LABEL,
} from "../../types";
import { formatTime, parsePhotos } from "../../utils";

function DashboardPage() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<any>({});
  const [byArea, setByArea] = useState<any[]>([]);
  const [byHazard, setByHazard] = useState<any[]>([]);
  const [response, setResponse] = useState<any>({});
  const [pendingList, setPendingList] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get("/stats/overview"),
      api.get("/stats/by-area"),
      api.get("/stats/by-hazard-type"),
      api.get("/stats/response-time"),
      api.get("/incidents", {
        params: { status: "pending_assign", pageSize: 5 },
      }),
    ])
      .then(([o, a, h, r, p]) => {
        setOverview(o.data);
        setByArea(a.data);
        setByHazard(h.data);
        setResponse(r.data);
        setPendingList(p.data.list || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const areaLabel: Record<string, string> = AREA_LABEL;
  const hzLabel: Record<string, string> = HAZARD_TYPE_LABEL;

  const statCards = [
    {
      label: "总隐患数",
      value: overview.total,
      color: "blue",
      icon: <FileTextOutlined />,
      bg: "#e6f4ff",
    },
    {
      label: "待派单",
      value: overview.pending_assign,
      color: "orange",
      icon: <WarningOutlined />,
      bg: "#fff7e6",
    },
    {
      label: "处置中",
      value: overview.processing,
      color: "cyan",
      icon: <SettingOutlined />,
      bg: "#e6fffb",
    },
    {
      label: "待核实",
      value: overview.pending_verify,
      color: "purple",
      icon: <ClockCircleOutlined />,
      bg: "#f9f0ff",
    },
    {
      label: "已办结",
      value: overview.closed,
      color: "green",
      icon: <CheckCircleOutlined />,
      bg: "#f6ffed",
    },
    {
      label: "已驳回",
      value: overview.rejected,
      color: "red",
      icon: <CloseCircleOutlined />,
      bg: "#fff1f0",
    },
  ];

  const pendingColumns = [
    {
      title: "隐患",
      dataIndex: "title",
      render: (_: any, r: Incident) => {
        const photos = parsePhotos(r.photos);
        return (
          <Space>
            {photos[0] ? (
              <Image
                width={40}
                height={40}
                src={photos[0]}
                style={{ borderRadius: 6, objectFit: "cover" }}
                preview
              />
            ) : null}
            <div>
              <div style={{ fontWeight: 600 }}>{r.title}</div>
              <div style={{ fontSize: 12, color: "#9ca3af" }}>{r.location}</div>
            </div>
          </Space>
        );
      },
    },
    {
      title: "类型/区域",
      width: 160,
      render: (_: any, r: Incident) => (
        <Space direction="vertical" size={2}>
          <Tag style={{ fontSize: 12 }}>{hzLabel[r.hazard_type]}</Tag>
          <span style={{ fontSize: 12, color: "#6b7280" }}>
            {areaLabel[r.area]}
          </span>
        </Space>
      ),
    },
    {
      title: "上报人",
      width: 120,
      render: (_: any, r: Incident) => (
        <div>
          <div>{r.reporter_name}</div>
          <div style={{ fontSize: 12, color: "#9ca3af" }}>
            {r.reporter_phone.replace(/(\d{3})\d{4}(\d{4})/, "$1****$2")}
          </div>
        </div>
      ),
    },
    {
      title: "上报时间",
      dataIndex: "created_at",
      width: 160,
      render: formatTime,
    },
    {
      title: "操作",
      width: 100,
      render: (_: any, r: Incident) => (
        <Button
          type="link"
          icon={<EyeOutlined />}
          onClick={() =>
            navigate(`/incident/${r.id}`, { state: { admin: true } })
          }
        >
          处理
        </Button>
      ),
    },
  ];

  return (
    <div>
      <h2 className="page-title">🏢 工作台</h2>
      <div className="dashboard-grid">
        {statCards.map((c) => (
          <div key={c.label} className="dashboard-stat">
            <Row align="middle" gutter={12}>
              <Col>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: c.bg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 20,
                    color: c.color === "cyan" ? "#13c2c2" : c.color,
                  }}
                >
                  {c.icon}
                </div>
              </Col>
              <Col flex="auto">
                <div className="label">{c.label}</div>
                <div className={`value ${c.color}`}>{c.value || 0}</div>
              </Col>
            </Row>
          </div>
        ))}
      </div>

      <Row gutter={24} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={12}>
          <Card
            title="📊 关键指标"
            style={{ borderRadius: 12, height: "100%" }}
          >
            <Space direction="vertical" size={20} style={{ width: "100%" }}>
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 8,
                  }}
                >
                  <span style={{ color: "#6b7280" }}>办结率</span>
                  <span style={{ fontWeight: 600, color: "#52c41a" }}>
                    {overview.close_rate || 0}%
                  </span>
                </div>
                <Progress
                  percent={overview.close_rate || 0}
                  status="success"
                  showInfo={false}
                />
              </div>
              <Row gutter={16}>
                <Col span={8}>
                  <Card
                    size="small"
                    style={{
                      background: "#f0f9ff",
                      borderRadius: 8,
                      border: "none",
                    }}
                  >
                    <Statistic
                      title={<span style={{ fontSize: 12 }}>平均派单响应</span>}
                      value={response.avg_assign_hours || 0}
                      suffix="小时"
                      valueStyle={{ fontSize: 20, color: "#1677ff" }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card
                    size="small"
                    style={{
                      background: "#f9f0ff",
                      borderRadius: 8,
                      border: "none",
                    }}
                  >
                    <Statistic
                      title={<span style={{ fontSize: 12 }}>平均处置耗时</span>}
                      value={response.avg_process_hours || 0}
                      suffix="小时"
                      valueStyle={{ fontSize: 20, color: "#722ed1" }}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card
                    size="small"
                    style={{
                      background: "#f6ffed",
                      borderRadius: 8,
                      border: "none",
                    }}
                  >
                    <Statistic
                      title={<span style={{ fontSize: 12 }}>平均办结总时</span>}
                      value={response.avg_total_hours || 0}
                      suffix="小时"
                      valueStyle={{ fontSize: 20, color: "#52c41a" }}
                    />
                  </Card>
                </Col>
              </Row>
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            title="📋 待派单列表（TOP 5）"
            style={{ borderRadius: 12 }}
            extra={
              <Button
                type="link"
                onClick={() =>
                  navigate("/admin/incidents", {
                    state: { defaultStatus: "pending_assign" },
                  })
                }
              >
                查看全部
              </Button>
            }
          >
            <Table
              columns={pendingColumns}
              dataSource={pendingList}
              rowKey="id"
              size="small"
              loading={loading}
              pagination={false}
              locale={{
                emptyText: (
                  <Empty
                    description="暂无待办"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                ),
              }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={24}>
        <Col xs={24} lg={12}>
          <Card title="🏛️ 按区域统计" style={{ borderRadius: 12 }}>
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              {byArea.length > 0 ? (
                byArea.map((a) => (
                  <div key={a.area}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <span>{areaLabel[a.area] || a.area}</span>
                      <span style={{ color: "#6b7280" }}>
                        共 <strong>{a.total}</strong> 件 · 办结{" "}
                        <strong style={{ color: "#52c41a" }}>{a.closed}</strong>{" "}
                        件 · 办结率{" "}
                        <strong style={{ color: "#1677ff" }}>
                          {a.close_rate}%
                        </strong>
                      </span>
                    </div>
                    <Progress
                      percent={a.close_rate}
                      size="small"
                      showInfo={false}
                    />
                  </div>
                ))
              ) : (
                <Empty
                  description="暂无数据"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              )}
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="⚠️ 按隐患类型统计" style={{ borderRadius: 12 }}>
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              {byHazard.length > 0 ? (
                byHazard.map((h) => (
                  <div key={h.hazard_type}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <Tag>{hzLabel[h.hazard_type] || h.hazard_type}</Tag>
                      <span style={{ color: "#6b7280" }}>
                        共 <strong>{h.total}</strong> 件 · 办结率{" "}
                        <strong style={{ color: "#1677ff" }}>
                          {h.close_rate}%
                        </strong>
                      </span>
                    </div>
                    <Progress
                      percent={h.close_rate}
                      size="small"
                      status="active"
                      showInfo={false}
                    />
                  </div>
                ))
              ) : (
                <Empty
                  description="暂无数据"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              )}
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
}

export default DashboardPage;
