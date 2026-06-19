import { useEffect, useState } from "react";
import {
  Card,
  Table,
  Tag,
  Select,
  Button,
  Space,
  Form,
  Input,
  Upload,
  Image,
  Row,
  Col,
  Statistic,
  Progress,
  Empty,
  App,
  Divider,
  Badge,
  Tooltip,
  Rate,
  Tabs,
  Pagination,
  Radio,
} from "antd";
import {
  UserOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  UploadOutlined,
  StarOutlined,
  ThunderboltOutlined,
  SafetyCertificateOutlined,
  FieldTimeOutlined,
  EyeOutlined,
  FilterOutlined,
  SortAscendingOutlined,
  SortDescendingOutlined,
  EnvironmentOutlined,
  RocketOutlined,
} from "@ant-design/icons";
import type { TabsProps } from "antd";
import { useNavigate } from "react-router-dom";
import api from "../../api/client";
import {
  Incident,
  Handler,
  STATUS_LABEL,
  STATUS_COLOR,
  HAZARD_TYPE_LABEL,
  AREA_LABEL,
  PRIORITY_LABEL,
  PRIORITY_COLOR,
} from "../../types";
import { formatTime, parsePhotos } from "../../utils";

const { TextArea } = Input;

interface TodoData {
  handler: Handler;
  list: Incident[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    processing_count: number;
    pending_verify_count: number;
    closed_count: number;
    rejected_count: number;
    total_count: number;
  };
}

interface PerformanceData {
  handler: Handler;
  total_assigned: number;
  total_closed: number;
  this_month_closed: number;
  close_rate: number;
  avg_rating: number;
  rating_count: number;
  rating_distribution: any[];
  on_time_rate: number;
  on_time_count: number;
  on_time_total: number;
  on_time_threshold_hours: number;
  avg_process_hours: number;
  min_process_hours: number;
  max_process_hours: number;
  process_time_detail: any[];
  by_hazard_type: any[];
  by_area: any[];
  recent_ratings: any[];
}

function HandlerWorkbenchPage() {
  const navigate = useNavigate();
  const { message } = App.useApp();

  const [handlers, setHandlers] = useState<Handler[]>([]);
  const [selectedHandlerId, setSelectedHandlerId] = useState<string>("");
  const [todoData, setTodoData] = useState<TodoData | null>(null);
  const [performance, setPerformance] = useState<PerformanceData | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("todo");

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("priority");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [processTarget, setProcessTarget] = useState<Incident | null>(null);
  const [processForm] = Form.useForm();
  const [processPhotos, setProcessPhotos] = useState<string[]>([]);
  const [processLoading, setProcessLoading] = useState(false);

  useEffect(() => {
    api.get("/handlers").then((r) => {
      setHandlers(r.data);
      if (r.data.length > 0) {
        setSelectedHandlerId(r.data[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedHandlerId) return;
    fetchTodoData();
    if (activeTab === "performance") {
      fetchPerformance();
    }
  }, [selectedHandlerId, statusFilter, sortBy, currentPage, pageSize]);

  useEffect(() => {
    if (!selectedHandlerId) return;
    if (activeTab === "performance") {
      fetchPerformance();
    }
  }, [activeTab, selectedHandlerId]);

  const fetchTodoData = () => {
    if (!selectedHandlerId) return;
    setLoading(true);
    const params: Record<string, any> = {
      page: currentPage,
      pageSize,
      sort_by: sortBy,
    };
    if (statusFilter) {
      params.status = statusFilter;
    }
    api
      .get(`/handlers/${selectedHandlerId}/todos`, { params })
      .then((r) => {
        setTodoData(r.data);
      })
      .finally(() => setLoading(false));
  };

  const fetchPerformance = () => {
    if (!selectedHandlerId) return;
    api.get(`/handlers/${selectedHandlerId}/performance`).then((r) => {
      setPerformance(r.data);
    });
  };

  const fetchData = () => {
    fetchTodoData();
    if (activeTab === "performance") {
      fetchPerformance();
    }
  };

  const openProcess = (r: Incident) => {
    setProcessTarget(r);
    processForm.resetFields();
    setProcessPhotos([]);
  };

  const cancelProcess = () => {
    setProcessTarget(null);
    processForm.resetFields();
    setProcessPhotos([]);
  };

  const submitProcess = async () => {
    try {
      const values = await processForm.validateFields();
      setProcessLoading(true);
      await api.post(`/incidents/${processTarget!.id}/process`, {
        verify_result: values.verify_result,
        rectification_note: values.rectification_note,
        rectification_photos: JSON.stringify(processPhotos),
        operator: processTarget?.handler_name || "处置人",
      });
      message.success("处置结果已提交，等待核实");
      setProcessTarget(null);
      fetchTodoData();
    } finally {
      setProcessLoading(false);
    }
  };

  const processUploadProps = {
    multiple: true,
    listType: "picture" as const,
    accept: "image/*",
    customRequest: async ({ file, onSuccess, onError }: any) => {
      try {
        const fd = new FormData();
        fd.append("files", file);
        const res = await api.post("/upload", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        if (res.data?.files?.[0]) {
          setProcessPhotos((prev) => [...prev, res.data.files[0]]);
          onSuccess?.(res.data);
        } else onError?.(new Error("上传失败"));
      } catch (e) {
        onError?.(e);
      }
    },
    onRemove: (file: any) => {
      const url = file.response?.files?.[0] || file.url;
      setProcessPhotos((prev) => prev.filter((p) => p !== url));
    },
  };

  const renderIncidentCard = (r: Incident, showAction: boolean = true) => {
    const photos = parsePhotos(r.photos);
    const isProcessing = processTarget?.id === r.id;
    const isOverdue = checkOverdue(r);

    return (
      <div
        key={r.id}
        style={{
          background: "#fff",
          border: `1px solid ${isProcessing ? "#1677ff" : "#e5e7eb"}`,
          borderRadius: 10,
          padding: 16,
          marginBottom: 12,
          borderLeft: `4px solid ${r.priority === "high" ? "#ff4d4f" : r.priority === "medium" ? "#fa8c16" : "#d9d9d9"}`,
          position: "relative",
        }}
      >
        {isOverdue && (
          <Badge.Ribbon text="超时预警" color="red">
            <></>
          </Badge.Ribbon>
        )}
        <Row gutter={16} align="top">
          <Col flex="none">
            {photos[0] ? (
              <Image
                width={72}
                height={72}
                src={photos[0]}
                style={{ borderRadius: 8, objectFit: "cover" }}
                preview
              />
            ) : (
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 8,
                  background: "#f0f5ff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 28,
                }}
              >
                <WarningOutlined style={{ color: "#1677ff" }} />
              </div>
            )}
          </Col>
          <Col flex="auto">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: 8,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <Space size={8} wrap>
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: 15,
                      cursor: "pointer",
                    }}
                    onClick={() => navigate(`/incident/${r.id}`)}
                  >
                    {r.title}
                  </span>
                  <Tag color={PRIORITY_COLOR[r.priority] || "default"}>
                    {PRIORITY_LABEL[r.priority] || r.priority}
                  </Tag>
                  <Tag color={STATUS_COLOR[r.status]}>
                    {STATUS_LABEL[r.status]}
                  </Tag>
                  {isOverdue && (
                    <Tag color="red" icon={<ClockCircleOutlined />}>
                      超时
                    </Tag>
                  )}
                </Space>
                <div
                  style={{
                    fontSize: 13,
                    color: "#6b7280",
                    marginTop: 4,
                    display: "flex",
                    gap: 16,
                    flexWrap: "wrap",
                  }}
                >
                  <span>{HAZARD_TYPE_LABEL[r.hazard_type]}</span>
                  <span>
                    <EnvironmentOutlined style={{ marginRight: 2 }} />
                    {AREA_LABEL[r.area]}
                  </span>
                  <span>{r.location}</span>
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0, marginLeft: 12 }}>
                <div
                  style={{ fontSize: 12, color: "#9ca3af", marginBottom: 4 }}
                >
                  上报：{formatTime(r.created_at)}
                </div>
                {r.assigned_at && (
                  <div style={{ fontSize: 12, color: "#9ca3af" }}>
                    派单：{formatTime(r.assigned_at)}
                  </div>
                )}
              </div>
            </div>
            <div
              style={{
                fontSize: 13,
                color: "#4b5563",
                marginBottom: 8,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {r.description}
            </div>
            <div style={{ fontSize: 12, color: "#9ca3af" }}>
              上报人：{r.reporter_name}{" "}
              {r.reporter_phone.replace(/(\d{3})\d{4}(\d{4})/, "$1****$2")}
            </div>

            {showAction && r.status === "processing" && !isProcessing && (
              <div style={{ marginTop: 12 }}>
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  onClick={() => openProcess(r)}
                >
                  提交处置
                </Button>
                <Button
                  type="link"
                  icon={<EyeOutlined />}
                  onClick={() => navigate(`/incident/${r.id}`)}
                >
                  查看详情
                </Button>
              </div>
            )}

            {r.status === "pending_verify" && (
              <div style={{ marginTop: 12 }}>
                <Button
                  icon={<EyeOutlined />}
                  onClick={() => navigate(`/incident/${r.id}`)}
                >
                  查看核实状态
                </Button>
              </div>
            )}

            {isProcessing && (
              <div
                style={{
                  marginTop: 16,
                  padding: 16,
                  background: "#f0f5ff",
                  borderRadius: 8,
                  border: "1px solid #d6e4ff",
                }}
              >
                <div
                  style={{
                    fontWeight: 600,
                    marginBottom: 12,
                    color: "#1677ff",
                    fontSize: 15,
                  }}
                >
                  📝 填写处置结果
                </div>
                <Form form={processForm} layout="vertical">
                  <Form.Item
                    label="核实结果"
                    name="verify_result"
                    rules={[{ required: true, message: "请填写核实结果" }]}
                  >
                    <TextArea
                      rows={2}
                      placeholder="例如：已实地核实，积水是因排水口堵塞，已安排处理"
                      maxLength={500}
                      showCount
                    />
                  </Form.Item>
                  <Form.Item
                    label="整改说明"
                    name="rectification_note"
                    rules={[{ required: true, message: "请填写整改说明" }]}
                  >
                    <TextArea
                      rows={2}
                      placeholder="例如：清理排水口淤泥，现场排水恢复正常"
                      maxLength={500}
                      showCount
                    />
                  </Form.Item>
                  <Form.Item label="整改后照片" required>
                    <Upload {...processUploadProps} maxCount={9}>
                      <Button icon={<UploadOutlined />}>选择图片</Button>
                    </Upload>
                  </Form.Item>
                  <Space>
                    <Button
                      type="primary"
                      loading={processLoading}
                      onClick={submitProcess}
                      icon={<CheckCircleOutlined />}
                    >
                      提交核实
                    </Button>
                    <Button onClick={cancelProcess}>取消</Button>
                  </Space>
                </Form>
              </div>
            )}
          </Col>
        </Row>
      </div>
    );
  };

  const checkOverdue = (incident: Incident) => {
    if (!incident.assigned_at || incident.status === "closed") return false;
    const ON_TIME_HOURS = 48;
    const assigned = new Date(incident.assigned_at).getTime();
    const now = Date.now();
    const hours = (now - assigned) / (1000 * 60 * 60);
    return hours > ON_TIME_HOURS;
  };

  const handlerName = todoData?.handler?.name || "";
  const handlerDept = todoData?.handler?.department || "";

  const summary = todoData?.summary || {
    processing_count: 0,
    pending_verify_count: 0,
    closed_count: 0,
    rejected_count: 0,
    total_count: 0,
  };

  const todoTotal = summary.processing_count + summary.pending_verify_count;

  const statCards = [
    {
      label: "待处置",
      value: summary.processing_count,
      color: "#1677ff",
      bg: "#e6f4ff",
      icon: <ClockCircleOutlined />,
      key: "processing",
    },
    {
      label: "待核实",
      value: summary.pending_verify_count,
      color: "#722ed1",
      bg: "#f9f0ff",
      icon: <SafetyCertificateOutlined />,
      key: "pending_verify",
    },
    {
      label: "已办结",
      value: summary.closed_count,
      color: "#52c41a",
      bg: "#f6ffed",
      icon: <CheckCircleOutlined />,
      key: "closed",
    },
    {
      label: "已驳回",
      value: summary.rejected_count,
      color: "#ff4d4f",
      bg: "#fff1f0",
      icon: <WarningOutlined />,
      key: "rejected",
    },
    {
      label: "平均满意度",
      value: performance?.avg_rating || "-",
      color: "#faad14",
      bg: "#fffbe6",
      icon: <StarOutlined />,
      suffix: performance?.rating_count
        ? `(${performance.rating_count}条评价)`
        : "",
      key: "rating",
    },
    {
      label: "按时处置率",
      value: `${performance?.on_time_rate || 0}%`,
      color: "#13c2c2",
      bg: "#e6fffb",
      icon: <FieldTimeOutlined />,
      suffix: performance?.on_time_total
        ? `${performance.on_time_count}/${performance.on_time_total} ≤${performance.on_time_threshold_hours}h`
        : "",
      key: "ontime",
    },
  ];

  const statusFilterOptions = [
    { value: "", label: "全部状态" },
    { value: "processing", label: "处置中" },
    { value: "pending_verify", label: "待核实" },
    { value: "closed", label: "已办结" },
    { value: "rejected", label: "已驳回" },
  ];

  const sortOptions = [
    { value: "priority", label: "按紧急程度" },
    { value: "time_desc", label: "最新上报" },
    { value: "time_asc", label: "最早上报" },
  ];

  const renderTodoList = () => {
    const list = todoData?.list || [];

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
          <Space size={12} wrap>
            <span style={{ color: "#6b7280", fontSize: 13 }}>
              <FilterOutlined style={{ marginRight: 4 }} />
              状态筛选：
            </span>
            <Radio.Group
              size="small"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              buttonStyle="solid"
            >
              <Radio.Button value="">全部</Radio.Button>
              <Radio.Button value="processing">处置中</Radio.Button>
              <Radio.Button value="pending_verify">待核实</Radio.Button>
              <Radio.Button value="closed">已办结</Radio.Button>
              <Radio.Button value="rejected">已驳回</Radio.Button>
            </Radio.Group>
          </Space>
          <Space size={12}>
            <span style={{ color: "#6b7280", fontSize: 13 }}>
              <SortDescendingOutlined style={{ marginRight: 4 }} />
              排序：
            </span>
            <Select
              size="small"
              value={sortBy}
              onChange={(v) => setSortBy(v)}
              style={{ width: 140 }}
              options={sortOptions}
            />
          </Space>
        </div>

        {list.length > 0 ? (
          <>
            {list.map((r) => renderIncidentCard(r, true))}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                marginTop: 20,
              }}
            >
              <Pagination
                current={currentPage}
                pageSize={pageSize}
                total={todoData?.total || 0}
                showSizeChanger
                pageSizeOptions={[5, 10, 20, 50]}
                showTotal={(t) => `共 ${t} 条记录`}
                onChange={(p, ps) => {
                  setCurrentPage(p);
                  setPageSize(ps);
                }}
              />
            </div>
          </>
        ) : (
          <Empty
            description="暂无隐患记录"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            style={{ padding: 40 }}
          />
        )}
      </div>
    );
  };

  const renderClosedList = () => {
    const closedList = todoData?.list?.filter(
      (r) => r.status === "closed",
    ) || [];

    return (
      <div>
        {closedList.length > 0 ? (
          closedList.map((r) => {
            const rectPhotos = parsePhotos(r.rectification_photos);
            return (
              <div
                key={r.id}
                style={{
                  background: "#fff",
                  borderRadius: 10,
                  padding: 16,
                  marginBottom: 12,
                  border: "1px solid #e5e7eb",
                }}
              >
                <Row gutter={16} align="top">
                  <Col flex="auto">
                    <Space size={8} style={{ marginBottom: 6 }} wrap>
                      <span
                        style={{
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        onClick={() => navigate(`/incident/${r.id}`)}
                      >
                        {r.title}
                      </span>
                      <Tag color={PRIORITY_COLOR[r.priority] || "default"}>
                        {PRIORITY_LABEL[r.priority]}
                      </Tag>
                      <Tag color="green">已办结</Tag>
                    </Space>
                    <div
                      style={{
                        fontSize: 13,
                        color: "#6b7280",
                        display: "flex",
                        gap: 16,
                        marginBottom: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      <span>{HAZARD_TYPE_LABEL[r.hazard_type]}</span>
                      <span>{AREA_LABEL[r.area]}</span>
                      <span>{r.location}</span>
                    </div>
                    {r.verify_result && (
                      <div
                        style={{
                          fontSize: 13,
                          color: "#4b5563",
                          marginBottom: 4,
                        }}
                      >
                        <strong>核实结果：</strong>
                        {r.verify_result}
                      </div>
                    )}
                    {r.rectification_note && (
                      <div
                        style={{
                          fontSize: 13,
                          color: "#4b5563",
                          marginBottom: 4,
                        }}
                      >
                        <strong>整改说明：</strong>
                        {r.rectification_note}
                      </div>
                    )}
                    {rectPhotos.length > 0 && (
                      <div style={{ marginTop: 6 }}>
                        <Image.PreviewGroup>
                          <Space size={8} wrap>
                            {rectPhotos.map((p, i) => (
                              <Image
                                key={i}
                                width={48}
                                height={48}
                                src={p}
                                style={{
                                  borderRadius: 4,
                                  objectFit: "cover",
                                }}
                              />
                            ))}
                          </Space>
                        </Image.PreviewGroup>
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: 12,
                        color: "#9ca3af",
                        marginTop: 6,
                        display: "flex",
                        gap: 16,
                        flexWrap: "wrap",
                      }}
                    >
                      <span>上报：{formatTime(r.created_at)}</span>
                      <span>办结：{formatTime(r.closed_at)}</span>
                    </div>
                  </Col>
                  <Col flex="none">
                    {r.rating ? (
                      <Tooltip title={r.rating_comment || "无评价内容"}>
                        <div
                          style={{
                            textAlign: "center",
                            padding: "8px 12px",
                            background: "#fffbe6",
                            borderRadius: 8,
                            cursor: "pointer",
                          }}
                        >
                          <Rate
                            disabled
                            value={r.rating}
                            style={{ fontSize: 14 }}
                          />
                          <div
                            style={{
                              fontSize: 18,
                              fontWeight: 700,
                              color: "#faad14",
                            }}
                          >
                            {r.rating}.0
                          </div>
                        </div>
                      </Tooltip>
                    ) : (
                      <div
                        style={{
                          textAlign: "center",
                          padding: "8px 12px",
                          background: "#f5f5f5",
                          borderRadius: 8,
                          fontSize: 12,
                          color: "#9ca3af",
                        }}
                      >
                        未评价
                      </div>
                    )}
                  </Col>
                </Row>
              </div>
            );
          })
        ) : (
          <Empty
            description="暂无办结记录"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            style={{ padding: 40 }}
          />
        )}
      </div>
    );
  };

  const renderPerformance = () => {
    if (!performance) {
      return (
        <Empty description="请选择处置人" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      );
    }

    const ratingDist = [5, 4, 3, 2, 1].map((star) => {
      const found = performance.rating_distribution.find(
        (d: any) => d.rating === star,
      );
      return { star, count: found?.count || 0 };
    });

    return (
      <div>
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col xs={24} sm={12} lg={8}>
            <Card
              style={{
                borderRadius: 10,
                textAlign: "center",
                height: "100%",
              }}
              styles={{ body: { padding: 20 } }}
            >
              <div
                style={{
                  fontSize: 48,
                  fontWeight: 700,
                  color: "#faad14",
                  lineHeight: 1.2,
                }}
              >
                {performance.avg_rating}
              </div>
              <div style={{ color: "#6b7280", marginTop: 4 }}>平均满意度</div>
              <Rate
                disabled
                value={Math.round(performance.avg_rating)}
                style={{ fontSize: 16, marginTop: 4 }}
              />
              <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
                共 {performance.rating_count} 条评价
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card
              style={{
                borderRadius: 10,
                textAlign: "center",
                height: "100%",
              }}
              styles={{ body: { padding: 20 } }}
            >
              <div
                style={{
                  fontSize: 48,
                  fontWeight: 700,
                  color: "#13c2c2",
                  lineHeight: 1.2,
                }}
              >
                {performance.on_time_rate}%
              </div>
              <div style={{ color: "#6b7280", marginTop: 4 }}>按时处置率</div>
              <Progress
                type="circle"
                percent={performance.on_time_rate}
                size={56}
                style={{ marginTop: 4 }}
                strokeColor={
                  performance.on_time_rate >= 80 ? "#52c41a" : "#fa8c16"
                }
              />
              <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
                ≤{performance.on_time_threshold_hours}h 内办结：
                {performance.on_time_count}/{performance.on_time_total}
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card
              style={{
                borderRadius: 10,
                textAlign: "center",
                height: "100%",
              }}
              styles={{ body: { padding: 20 } }}
            >
              <div
                style={{
                  fontSize: 48,
                  fontWeight: 700,
                  color: "#1677ff",
                  lineHeight: 1.2,
                }}
              >
                {performance.avg_process_hours}h
              </div>
              <div style={{ color: "#6b7280", marginTop: 4 }}>
                平均处置耗时
              </div>
              <Progress
                type="circle"
                percent={Math.min(
                  100,
                  Math.round(
                    (performance.avg_process_hours /
                      performance.on_time_threshold_hours) *
                      100,
                  ),
                )}
                size={56}
                style={{ marginTop: 4 }}
                strokeColor={
                  performance.avg_process_hours <= 48
                    ? "#52c41a"
                    : performance.avg_process_hours <= 72
                      ? "#fa8c16"
                      : "#ff4d4f"
                }
              />
              <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
                最快 {performance.min_process_hours}h · 最慢{" "}
                {performance.max_process_hours}h
              </div>
            </Card>
          </Col>
        </Row>

        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col xs={24} sm={12} lg={6}>
            <Card
              title="📊 工作总量"
              style={{ borderRadius: 10, height: "100%" }}
              size="small"
            >
              <Statistic
                title="累计派单"
                value={performance.total_assigned}
                prefix={<RocketOutlined />}
                valueStyle={{ color: "#1677ff" }}
              />
              <Divider style={{ margin: "12px 0" }} />
              <Statistic
                title="已办结"
                value={performance.total_closed}
                prefix={<CheckCircleOutlined />}
                valueStyle={{ color: "#52c41a" }}
              />
              <Divider style={{ margin: "12px 0" }} />
              <Statistic
                title="本月办结"
                value={performance.this_month_closed}
                prefix={<ThunderboltOutlined />}
                valueStyle={{ color: "#722ed1" }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card
              title="⭐ 评分分布"
              style={{ borderRadius: 10, height: "100%" }}
              size="small"
            >
              <Space direction="vertical" size={8} style={{ width: "100%" }}>
                {ratingDist.map((d) => (
                  <div key={d.star}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 2,
                      }}
                    >
                      <span>
                        <Rate
                          disabled
                          value={d.star}
                          style={{ fontSize: 12 }}
                        />
                      </span>
                      <span style={{ fontSize: 12, color: "#6b7280" }}>
                        {d.count} 条
                      </span>
                    </div>
                    <Progress
                      percent={
                        performance.rating_count > 0
                          ? Math.round(
                              (d.count / performance.rating_count) * 100,
                            )
                          : 0
                      }
                      size="small"
                      showInfo={false}
                      strokeColor="#faad14"
                    />
                  </div>
                ))}
              </Space>
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card
              title="⚠️ 按隐患类型"
              style={{ borderRadius: 10, height: "100%" }}
              size="small"
            >
              <Space direction="vertical" size={8} style={{ width: "100%" }}>
                {performance.by_hazard_type.map((h: any) => (
                  <div key={h.hazard_type}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 2,
                      }}
                    >
                      <span style={{ fontSize: 13 }}>
                        {HAZARD_TYPE_LABEL[h.hazard_type] || h.hazard_type}
                      </span>
                      <span style={{ fontSize: 12, color: "#6b7280" }}>
                        {h.closed}/{h.total}
                      </span>
                    </div>
                    <Progress
                      percent={
                        h.total > 0
                          ? Math.round((h.closed / h.total) * 100)
                          : 0
                      }
                      size="small"
                      showInfo={false}
                    />
                  </div>
                ))}
              </Space>
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card
              title="🏛️ 按负责区域"
              style={{ borderRadius: 10, height: "100%" }}
              size="small"
            >
              <Space direction="vertical" size={8} style={{ width: "100%" }}>
                {performance.by_area.map((a: any) => (
                  <div key={a.area}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 2,
                      }}
                    >
                      <span style={{ fontSize: 13 }}>
                        {AREA_LABEL[a.area] || a.area}
                      </span>
                      <span style={{ fontSize: 12, color: "#6b7280" }}>
                        {a.closed}/{a.total}
                      </span>
                    </div>
                    <Progress
                      percent={
                        a.total > 0
                          ? Math.round((a.closed / a.total) * 100)
                          : 0
                      }
                      size="small"
                      showInfo={false}
                      strokeColor="#13c2c2"
                    />
                  </div>
                ))}
              </Space>
            </Card>
          </Col>
        </Row>

        <Card
          title="📝 近期市民评价"
          style={{ borderRadius: 10, marginBottom: 24 }}
        >
          {performance.recent_ratings.length > 0 ? (
            <Table
              dataSource={performance.recent_ratings}
              rowKey="id"
              size="small"
              pagination={{ pageSize: 5 }}
              columns={[
                {
                  title: "隐患",
                  dataIndex: "title",
                  render: (v: string, record: any) => (
                    <span
                      style={{
                        fontWeight: 500,
                        cursor: "pointer",
                        color: "#1677ff",
                      }}
                      onClick={() => navigate(`/incident/${record.id}`)}
                    >
                      {v}
                    </span>
                  ),
                },
                {
                  title: "类型",
                  dataIndex: "hazard_type",
                  width: 100,
                  render: (v: string) => HAZARD_TYPE_LABEL[v] || v,
                },
                {
                  title: "区域",
                  dataIndex: "area",
                  width: 100,
                  render: (v: string) => AREA_LABEL[v] || v,
                },
                {
                  title: "满意度",
                  dataIndex: "rating",
                  width: 160,
                  render: (v: number) => (
                    <Space>
                      <Rate disabled value={v} style={{ fontSize: 14 }} />
                      <span
                        style={{
                          fontWeight: 600,
                          color: "#faad14",
                        }}
                      >
                        {v}.0
                      </span>
                    </Space>
                  ),
                },
                {
                  title: "评价内容",
                  dataIndex: "rating_comment",
                  ellipsis: true,
                  render: (v: string) =>
                    v ? (
                      <span style={{ color: "#4b5563" }}>{v}</span>
                    ) : (
                      <span style={{ color: "#d9d9d9" }}>无</span>
                    ),
                },
                {
                  title: "办结时间",
                  dataIndex: "closed_at",
                  width: 160,
                  render: formatTime,
                },
              ]}
            />
          ) : (
            <Empty
              description="暂无市民评价"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          )}
        </Card>

        <Card title="⏱️ 处置时长明细" style={{ borderRadius: 10 }}>
          {performance.process_time_detail.length > 0 ? (
            <Table
              dataSource={performance.process_time_detail}
              rowKey="id"
              size="small"
              pagination={{ pageSize: 5 }}
              columns={[
                {
                  title: "隐患标题",
                  dataIndex: "title",
                  render: (v: string, record: any) => (
                    <span
                      style={{
                        cursor: "pointer",
                        color: "#1677ff",
                      }}
                      onClick={() => navigate(`/incident/${record.id}`)}
                    >
                      {v}
                    </span>
                  ),
                },
                {
                  title: "类型",
                  dataIndex: "hazard_type",
                  width: 100,
                  render: (v: string) => HAZARD_TYPE_LABEL[v] || v,
                },
                {
                  title: "区域",
                  dataIndex: "area",
                  width: 100,
                  render: (v: string) => AREA_LABEL[v] || v,
                },
                {
                  title: "处置时长",
                  dataIndex: "process_hours",
                  width: 120,
                  render: (v: number) => (
                    <span
                      style={{
                        color:
                          v <= 24
                            ? "#52c41a"
                            : v <= 48
                              ? "#fa8c16"
                              : "#ff4d4f",
                        fontWeight: 600,
                      }}
                    >
                      {v.toFixed(2)} h
                    </span>
                  ),
                },
                {
                  title: "是否按时",
                  dataIndex: "process_hours",
                  width: 100,
                  render: (v: number) =>
                    v <= 48 ? (
                      <Tag color="green">按时</Tag>
                    ) : (
                      <Tag color="red">超时</Tag>
                    ),
                },
                {
                  title: "办结时间",
                  dataIndex: "closed_at",
                  width: 160,
                  render: formatTime,
                },
              ]}
            />
          ) : (
            <Empty
              description="暂无处置时长数据"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          )}
        </Card>
      </div>
    );
  };

  const tabItems: TabsProps["items"] = [
    {
      key: "todo",
      label: (
        <span>
          <Badge
            count={todoTotal}
            size="small"
            offset={[6, -2]}
          >
            📋 我的待办
          </Badge>
        </span>
      ),
      children: renderTodoList(),
    },
    {
      key: "closed",
      label: (
        <span>
          ✅ 已办结
          {summary.closed_count > 0 && (
            <Tag color="green" style={{ marginLeft: 6, borderRadius: 10 }}>
              {summary.closed_count}
            </Tag>
          )}
        </span>
      ),
      children: renderClosedList(),
    },
    {
      key: "performance",
      label: "📊 考核看板",
      children: renderPerformance(),
    },
  ];

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <h2 className="page-title" style={{ margin: 0 }}>
          🛠️ 处置人工作台
        </h2>
        <Space size={16} wrap>
          <span style={{ color: "#6b7280", fontSize: 14 }}>
            <UserOutlined style={{ marginRight: 4 }} />
            选择处置人：
          </span>
          <Select
            value={selectedHandlerId || undefined}
            onChange={(v) => {
              setSelectedHandlerId(v);
              setCurrentPage(1);
              setStatusFilter("");
            }}
            style={{ width: 220 }}
            placeholder="请选择处置人"
            showSearch
            optionFilterProp="children"
          >
            {handlers.map((h) => (
              <Select.Option key={h.id} value={h.id}>
                <Space>
                  <strong>{h.name}</strong>
                  <span style={{ color: "#6b7280", fontSize: 12 }}>
                    {h.department}
                  </span>
                </Space>
              </Select.Option>
            ))}
          </Select>
        </Space>
      </div>

      {selectedHandlerId && (
        <>
          {handlerName && (
            <div
              style={{
                background:
                  "linear-gradient(135deg, #e6f4ff 0%, #f0f7ff 100%)",
                borderRadius: 10,
                padding: "16px 20px",
                marginBottom: 20,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                border: "1px solid #bae0ff",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <Space size={12}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "50%",
                      background: "#1677ff",
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 20,
                    }}
                  >
                    <UserOutlined />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 16 }}>
                      {handlerName}
                    </div>
                    <div style={{ fontSize: 13, color: "#6b7280" }}>
                      {handlerDept}
                      {todoData?.handler?.responsible_areas && (
                        <span style={{ marginLeft: 8 }}>
                          负责：
                          {todoData.handler.responsible_areas
                            .split(",")
                            .filter(Boolean)
                            .map((a) => AREA_LABEL[a] || a)
                            .join(" / ")}
                        </span>
                      )}
                    </div>
                  </div>
                </Space>
              </div>
              <Space size={8} wrap>
                <Tag color="blue" style={{ fontSize: 13, padding: "4px 12px" }}>
                  待办 {todoTotal}
                </Tag>
                <Tag
                  color="green"
                  style={{ fontSize: 13, padding: "4px 12px" }}
                >
                  已办结 {summary.closed_count}
                </Tag>
                {performance && (
                  <Tag
                    color="gold"
                    style={{ fontSize: 13, padding: "4px 12px" }}
                  >
                    满意度 {performance.avg_rating}⭐
                  </Tag>
                )}
              </Space>
            </div>
          )}

          <div className="dashboard-grid" style={{ marginBottom: 20 }}>
            {statCards.map((c) => (
              <div key={c.key} className="dashboard-stat">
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
                        color: c.color,
                      }}
                    >
                      {c.icon}
                    </div>
                  </Col>
                  <Col flex="auto">
                    <div className="label">{c.label}</div>
                    <div className="value" style={{ color: c.color }}>
                      {c.value}
                    </div>
                    {c.suffix && (
                      <div
                        style={{
                          fontSize: 11,
                          color: "#9ca3af",
                          marginTop: 2,
                        }}
                      >
                        {c.suffix}
                      </div>
                    )}
                  </Col>
                </Row>
              </div>
            ))}
          </div>

          <Card
            style={{ borderRadius: 12 }}
            styles={{ body: { padding: 0 } }}
            loading={loading}
          >
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={tabItems}
              style={{ padding: "0 24px" }}
              className="tabs-spaced"
            />
          </Card>
        </>
      )}

      {!selectedHandlerId && (
        <Card
          style={{ borderRadius: 12, textAlign: "center", padding: 60 }}
        >
          <Empty
            description="请先选择一位处置人查看工作台"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        </Card>
      )}
    </div>
  );
}

export default HandlerWorkbenchPage;
