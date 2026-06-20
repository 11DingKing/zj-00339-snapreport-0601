import { useEffect, useState, useMemo } from "react";
import {
  Card,
  Row,
  Col,
  Select,
  Tag,
  Statistic,
  Progress,
  Table,
  Space,
  Button,
  Drawer,
  Empty,
  Tabs,
  Tooltip,
  Image,
  App,
} from "antd";
import {
  EnvironmentOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  ArrowLeftOutlined,
  EyeOutlined,
  FireOutlined,
  BellOutlined,
} from "@ant-design/icons";
import type { TabsProps } from "antd";
import { useNavigate } from "react-router-dom";
import api from "../../api/client";
import {
  HeatmapPoint,
  AreaDetail,
  Incident,
  AREA_LABEL,
  HAZARD_TYPE_LABEL,
  STATUS_LABEL,
  STATUS_COLOR,
  DictItem,
} from "../../types";
import { formatTime, parsePhotos } from "../../utils";

const { Option } = Select;

const AREA_POSITIONS: Record<
  string,
  { row: number; col: number; label: string }
> = {
  north_district: { row: 0, col: 1, label: "北城区" },
  west_district: { row: 1, col: 0, label: "西城区" },
  downtown: { row: 1, col: 1, label: "市中心" },
  east_district: { row: 1, col: 2, label: "东城区" },
  south_district: { row: 2, col: 1, label: "南城区" },
  new_district: { row: 0, col: 2, label: "新城区" },
};

function getHeatColor(count: number, max: number): string {
  if (max === 0) return "#f5f5f5";
  const ratio = count / max;
  if (ratio < 0.2) return "#e6f7ff";
  if (ratio < 0.4) return "#91d5ff";
  if (ratio < 0.6) return "#ffa940";
  if (ratio < 0.8) return "#ff7a45";
  return "#ff4d4f";
}

function HeatmapPage() {
  const navigate = useNavigate();
  const { message } = App.useApp();

  const [hazardTypes, setHazardTypes] = useState<DictItem[]>([]);
  const [filterType, setFilterType] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [byAreaData, setByAreaData] = useState<HeatmapPoint[]>([]);
  const [byAreaTypeData, setByAreaTypeData] = useState<HeatmapPoint[]>([]);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailArea, setDetailArea] = useState<string>("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<AreaDetail | null>(null);
  const [detailStatus, setDetailStatus] = useState<string>("all");

  useEffect(() => {
    api.get("/dict/hazard-types").then((r) => setHazardTypes(r.data));
  }, []);

  const loadHeatmap = () => {
    setLoading(true);
    const params: any = {};
    if (filterType) params.hazard_type = filterType;
    api
      .get("/stats/heatmap", { params })
      .then((res) => {
        setByAreaData(res.data.by_area || []);
        setByAreaTypeData(res.data.by_area_and_type || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadHeatmap();
  }, [filterType]);

  const maxCount = useMemo(() => {
    return Math.max(0, ...byAreaData.map((d) => d.total));
  }, [byAreaData]);

  const areaDataMap = useMemo(() => {
    const map: Record<string, HeatmapPoint> = {};
    byAreaData.forEach((d) => (map[d.area] = d));
    return map;
  }, [byAreaData]);

  const openAreaDetail = (area: string) => {
    setDetailArea(area);
    setDetailOpen(true);
    loadAreaDetail(area, "all");
  };

  const loadAreaDetail = (area: string, status: string) => {
    setDetailLoading(true);
    const params: any = {};
    if (filterType) params.hazard_type = filterType;
    if (status && status !== "all") params.status = status;
    api
      .get(`/stats/area/${area}/detail`, { params })
      .then((res) => setDetailData(res.data))
      .finally(() => setDetailLoading(false));
  };

  useEffect(() => {
    if (detailArea && detailOpen) {
      loadAreaDetail(detailArea, detailStatus);
    }
  }, [detailStatus, filterType]);

  const detailColumns = [
    {
      title: "隐患信息",
      dataIndex: "title",
      render: (_: any, r: Incident) => {
        const photos = parsePhotos(r.photos);
        return (
          <Space align="start" size={8}>
            {photos[0] ? (
              <Image
                width={40}
                height={40}
                src={photos[0]}
                style={{ borderRadius: 4, objectFit: "cover" }}
                preview
              />
            ) : null}
            <div>
              <div style={{ fontWeight: 600 }}>{r.title}</div>
              <div style={{ fontSize: 12, color: "#9ca3af" }}>{r.location}</div>
              {(r.urge_count || 0) > 0 && (
                <Tag color="red" icon={<BellOutlined />} style={{ marginTop: 2 }}>
                  催办 {r.urge_count}
                </Tag>
              )}
            </div>
          </Space>
        );
      },
    },
    {
      title: "类型",
      dataIndex: "hazard_type",
      width: 110,
      render: (v: string) => (
        <Tag>{HAZARD_TYPE_LABEL[v] || v}</Tag>
      ),
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 100,
      render: (s: string) => (
        <Tag color={STATUS_COLOR[s]}>{STATUS_LABEL[s]}</Tag>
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
      width: 80,
      render: (_: any, r: Incident) => (
        <Button
          type="link"
          size="small"
          icon={<EyeOutlined />}
          onClick={() =>
            navigate(`/incident/${r.id}`, { state: { admin: true } })
          }
        >
          详情
        </Button>
      ),
    },
  ];

  const detailTabItems: TabsProps["items"] = [
    { key: "all", label: "全部" },
    { key: "pending_assign", label: "待派单" },
    { key: "processing", label: "处置中" },
    { key: "pending_verify", label: "待核实" },
    { key: "closed", label: "已办结" },
  ];

  const gridCells = Object.entries(AREA_POSITIONS).map(([area, pos]) => {
    const data = areaDataMap[area];
    const count = data?.total || 0;
    const active = data?.active || 0;
    const closed = data?.closed || 0;
    const rate = data?.close_rate || 0;
    const bg = getHeatColor(count, maxCount);
    return (
      <div
        key={area}
        style={{
          gridRowStart: pos.row + 1,
          gridColumnStart: pos.col + 1,
          background: bg,
          borderRadius: 12,
          padding: "20px 16px",
          cursor: "pointer",
          border: "1px solid rgba(0,0,0,0.06)",
          transition: "all 0.2s",
          minHeight: 140,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
        onClick={() => openAreaDetail(area)}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = "translateY(-2px)";
          e.currentTarget.style.boxShadow = "0 6px 16px rgba(0,0,0,0.08)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = "translateY(0)";
          e.currentTarget.style.boxShadow = "none";
        }}
      >
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#1f2937" }}>
            <EnvironmentOutlined style={{ marginRight: 4 }} />
            {pos.label}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 32, fontWeight: 700, lineHeight: 1 }}>
            {count}
            <span style={{ fontSize: 13, fontWeight: 400, color: "#6b7280", marginLeft: 4 }}>
              件
            </span>
          </div>
          <div style={{ fontSize: 12, color: "#6b7280", marginTop: 10 }}>
            <Space split={<span style={{ color: "#d1d5db" }}>|</span>}>
              <span>
                <WarningOutlined style={{ color: "#fa8c16" }} /> 处理中{" "}
                <strong style={{ color: "#1f2937" }}>{active}</strong>
              </span>
              <span>
                <CheckCircleOutlined style={{ color: "#52c41a" }} /> 办结{" "}
                <strong style={{ color: "#1f2937" }}>{closed}</strong>
              </span>
            </Space>
          </div>
          <div style={{ marginTop: 8 }}>
            <Progress
              percent={rate}
              size="small"
              showInfo={false}
              strokeColor={rate >= 80 ? "#52c41a" : "#fa8c16"}
            />
            <div style={{ fontSize: 11, color: "#6b7280", textAlign: "right", marginTop: 2 }}>
              办结率 {rate}%
            </div>
          </div>
        </div>
      </div>
    );
  });

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <h2 className="page-title" style={{ margin: 0 }}>
          <FireOutlined style={{ color: "#ff4d4f", marginRight: 6 }} />
          隐患分布热力图
        </h2>
        <Space>
          <span style={{ color: "#6b7280", fontSize: 13 }}>隐患类型：</span>
          <Select
            value={filterType || undefined}
            onChange={(v) => setFilterType(v || "")}
            allowClear
            style={{ width: 160 }}
            placeholder="全部类型"
          >
            {hazardTypes.map((h) => (
              <Option key={h.value} value={h.value}>
                {h.label}
              </Option>
            ))}
          </Select>
          <Button onClick={loadHeatmap}>刷新</Button>
        </Space>
      </div>

      <Row gutter={24} style={{ marginBottom: 24 }}>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10, background: "#f0f9ff" }}>
            <Statistic
              title={<span style={{ fontSize: 12 }}>区域总数</span>}
              value={byAreaData.length}
              suffix="个"
              valueStyle={{ fontSize: 22, color: "#1677ff" }}
              prefix={<EnvironmentOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10, background: "#fff7e6" }}>
            <Statistic
              title={<span style={{ fontSize: 12 }}>隐患总数</span>}
              value={byAreaData.reduce((a, b) => a + b.total, 0)}
              suffix="件"
              valueStyle={{ fontSize: 22, color: "#fa8c16" }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10, background: "#f6ffed" }}>
            <Statistic
              title={<span style={{ fontSize: 12 }}>已办结</span>}
              value={byAreaData.reduce((a, b) => a + b.closed, 0)}
              suffix="件"
              valueStyle={{ fontSize: 22, color: "#52c41a" }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" style={{ borderRadius: 10, background: "#fff1f0" }}>
            <Statistic
              title={<span style={{ fontSize: 12 }}>处理中</span>}
              value={byAreaData.reduce((a, b) => a + b.active, 0)}
              suffix="件"
              valueStyle={{ fontSize: 22, color: "#ff4d4f" }}
              prefix={<FireOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title="区域分布（点击区域下钻查看明细）"
        style={{ borderRadius: 12 }}
        loading={loading}
        extra={
          <Space size={16} style={{ fontSize: 12 }}>
            <span style={{ color: "#6b7280" }}>密度图例：</span>
            <Space size={4}>
              {[
                { c: "#e6f7ff", l: "低" },
                { c: "#91d5ff", l: "较低" },
                { c: "#ffa940", l: "中" },
                { c: "#ff7a45", l: "较高" },
                { c: "#ff4d4f", l: "高" },
              ].map((it) => (
                <span key={it.l} style={{ display: "inline-flex", alignItems: "center" }}>
                  <span
                    style={{
                      display: "inline-block",
                      width: 16,
                      height: 16,
                      background: it.c,
                      borderRadius: 3,
                      border: "1px solid rgba(0,0,0,0.06)",
                      marginRight: 2,
                    }}
                  />
                  <span style={{ color: "#6b7280" }}>{it.l}</span>
                </span>
              ))}
            </Space>
          </Space>
        }
      >
        {byAreaData.length > 0 ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gridTemplateRows: "repeat(3, auto)",
              gap: 16,
              padding: 8,
            }}
          >
            {gridCells}
          </div>
        ) : (
          <Empty description="暂无数据" />
        )}
      </Card>

      {byAreaTypeData.length > 0 && (
        <Card
          title="各区域 × 隐患类型明细"
          style={{ borderRadius: 12, marginTop: 24 }}
        >
          <Row gutter={16}>
            {Object.keys(AREA_POSITIONS).map((area) => {
              const typeStats = byAreaTypeData.filter((d) => d.area === area);
              if (typeStats.length === 0) return null;
              return (
                <Col xs={24} md={12} lg={8} key={area} style={{ marginBottom: 16 }}>
                  <div
                    style={{
                      border: "1px solid #f0f0f0",
                      borderRadius: 8,
                      padding: 12,
                      height: "100%",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 600,
                        marginBottom: 10,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>
                        <EnvironmentOutlined style={{ color: "#1677ff", marginRight: 4 }} />
                        {AREA_LABEL[area]}
                      </span>
                      <Button
                        type="link"
                        size="small"
                        onClick={() => openAreaDetail(area)}
                      >
                        查看明细
                      </Button>
                    </div>
                    {typeStats.map((t) => (
                      <div key={t.hazard_type!} style={{ marginBottom: 8 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 12,
                            marginBottom: 2,
                          }}
                        >
                          <Tag style={{ margin: 0 }}>
                            {HAZARD_TYPE_LABEL[t.hazard_type!] || t.hazard_type}
                          </Tag>
                          <span style={{ color: "#6b7280" }}>
                            共 <strong>{t.total}</strong> · 办结{" "}
                            <strong style={{ color: "#52c41a" }}>{t.closed}</strong>
                          </span>
                        </div>
                        <Progress
                          percent={t.close_rate}
                          size="small"
                          showInfo={false}
                        />
                      </div>
                    ))}
                  </div>
                </Col>
              );
            })}
          </Row>
        </Card>
      )}

      <Drawer
        title={
          <Space>
            <Button
              type="text"
              icon={<ArrowLeftOutlined />}
              onClick={() => setDetailOpen(false)}
              style={{ marginRight: -8 }}
            />
            <EnvironmentOutlined style={{ color: "#1677ff" }} />
            {AREA_LABEL[detailArea]} - 隐患明细
          </Space>
        }
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        width={900}
        loading={detailLoading}
      >
        {detailData && (
          <div>
            <Row gutter={16} style={{ marginBottom: 20 }}>
              <Col span={6}>
                <Card size="small" style={{ background: "#f0f9ff", borderRadius: 8 }}>
                  <Statistic
                    title={<span style={{ fontSize: 12 }}>总隐患</span>}
                    value={detailData.summary.total}
                    valueStyle={{ fontSize: 20, color: "#1677ff" }}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small" style={{ background: "#fff7e6", borderRadius: 8 }}>
                  <Statistic
                    title={<span style={{ fontSize: 12 }}>待派单</span>}
                    value={detailData.summary.pending_assign}
                    valueStyle={{ fontSize: 20, color: "#fa8c16" }}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small" style={{ background: "#e6fffb", borderRadius: 8 }}>
                  <Statistic
                    title={<span style={{ fontSize: 12 }}>处置中</span>}
                    value={detailData.summary.processing}
                    valueStyle={{ fontSize: 20, color: "#13c2c2" }}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small" style={{ background: "#f6ffed", borderRadius: 8 }}>
                  <Statistic
                    title={<span style={{ fontSize: 12 }}>办结率</span>}
                    value={detailData.summary.close_rate}
                    suffix="%"
                    valueStyle={{ fontSize: 20, color: "#52c41a" }}
                  />
                </Card>
              </Col>
            </Row>

            <Card
              size="small"
              title="按隐患类型统计"
              style={{ marginBottom: 20, borderRadius: 8 }}
            >
              {detailData.by_type.length > 0 ? (
                <Space direction="vertical" size={10} style={{ width: "100%" }}>
                  {detailData.by_type.map((t) => (
                    <div key={t.hazard_type}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: 4,
                          fontSize: 13,
                        }}
                      >
                        <Tag>{HAZARD_TYPE_LABEL[t.hazard_type]}</Tag>
                        <span style={{ color: "#6b7280" }}>
                          共 <strong>{t.total}</strong> 件 · 办结{" "}
                          <strong style={{ color: "#52c41a" }}>{t.closed}</strong> 件
                          <span style={{ color: "#1677ff", marginLeft: 8, fontWeight: 600 }}>
                            {t.close_rate}%
                          </span>
                        </span>
                      </div>
                      <Progress percent={t.close_rate} size="small" showInfo={false} />
                    </div>
                  ))}
                </Space>
              ) : (
                <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              )}
            </Card>

            <Tabs
              activeKey={detailStatus}
              onChange={setDetailStatus}
              items={detailTabItems}
              style={{ marginBottom: 16 }}
            />

            <Table
              columns={detailColumns}
              dataSource={detailData.list}
              rowKey="id"
              size="small"
              pagination={{
                pageSize: 10,
                showTotal: (t) => `共 ${t} 条`,
              }}
              scroll={{ x: 700 }}
              locale={{ emptyText: <Empty description="暂无数据" /> }}
            />
          </div>
        )}
      </Drawer>
    </div>
  );
}

export default HeatmapPage;
