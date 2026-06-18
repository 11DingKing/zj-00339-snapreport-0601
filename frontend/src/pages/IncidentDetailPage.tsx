import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  Card,
  Tag,
  Descriptions,
  Image,
  Timeline,
  Row,
  Col,
  Button,
  Form,
  Rate,
  Input,
  Modal,
  Spin,
  Empty,
  App,
  Space,
  List,
  Avatar,
  Tooltip,
} from "antd";
import {
  EnvironmentOutlined,
  UserOutlined,
  PhoneOutlined,
  ClockCircleOutlined,
  ArrowLeftOutlined,
  CheckCircleOutlined,
  MergeOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import api from "../api/client";
import {
  Incident,
  STATUS_LABEL,
  STATUS_COLOR,
  HAZARD_TYPE_LABEL,
  AREA_LABEL,
} from "../types";
import { formatTime, parsePhotos, ROLE_LABEL } from "../utils";

const { TextArea } = Input;

function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<Incident | null>(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [rateForm] = Form.useForm();
  const [rateLoading, setRateLoading] = useState(false);
  const [related, setRelated] = useState<Incident[]>([]);
  const [similar, setSimilar] = useState<Incident[]>([]);
  const isAdmin =
    location.pathname.startsWith("/admin/") || (location.state as any)?.admin;

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      api.get(`/incidents/${id}`),
      api.get(`/incidents/${id}/related`),
    ])
      .then(([d, r]) => {
        setDetail(d.data);
        setRelated(r.data.related || []);
        setSimilar(r.data.similar || []);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const submitRate = async () => {
    try {
      const values = await rateForm.validateFields();
      setRateLoading(true);
      await api.post(`/incidents/${id}/rate`, values);
      message.success("感谢您的评价！");
      setRateOpen(false);
      rateForm.resetFields();
      const d = await api.get(`/incidents/${id}`);
      setDetail(d.data);
    } finally {
      setRateLoading(false);
    }
  };

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectLoading, setRejectLoading] = useState(false);

  const confirmReject = () => {
    setRejectNote("");
    setRejectOpen(true);
  };

  const doReject = async () => {
    if (!rejectNote.trim()) {
      message.warning("请填写驳回原因");
      return;
    }
    setRejectLoading(true);
    try {
      await api.post(`/incidents/${id}/reject`, {
        operator: "系统管理员",
        note: rejectNote.trim(),
      });
      message.success("已驳回");
      setRejectOpen(false);
      const d = await api.get(`/incidents/${id}`);
      setDetail(d.data);
    } catch (e: any) {
      message.error(e.response?.data?.error || "操作失败");
    } finally {
      setRejectLoading(false);
    }
  };

  const closeIncident = async () => {
    try {
      await api.post(`/incidents/${id}/close`, { operator: "系统管理员" });
      message.success("已办结");
      const d = await api.get(`/incidents/${id}`);
      setDetail(d.data);
    } catch (e: any) {
      message.error(e.response?.data?.error || "操作失败");
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }
  if (!detail) {
    return <Empty description="找不到该隐患记录" />;
  }

  const reportPhotos = parsePhotos(detail.photos);
  const rectPhotos = parsePhotos(detail.rectification_photos);
  const logs = detail.logs || [];

  return (
    <div>
      <div
        style={{
          marginBottom: 20,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
            返回
          </Button>
          <h2 className="page-title" style={{ margin: 0 }}>
            隐患详情
          </h2>
          <Tag
            color={STATUS_COLOR[detail.status]}
            style={{ fontSize: 14, padding: "4px 12px" }}
          >
            {STATUS_LABEL[detail.status]}
          </Tag>
          {detail.merged_into && (
            <Tooltip title="点击查看合并后的主单">
              <Tag
                color="default"
                icon={<MergeOutlined />}
                style={{ cursor: "pointer" }}
                onClick={() => navigate(`/incident/${detail.merged_into}`)}
              >
                已合并至 #{detail.merged_into.slice(0, 8)}
              </Tag>
            </Tooltip>
          )}
        </Space>
        <Space>
          {isAdmin && detail.status === "pending_verify" && (
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={closeIncident}
            >
              通过核实并办结
            </Button>
          )}
          {isAdmin &&
            ["pending_assign", "processing", "pending_verify"].includes(
              detail.status,
            ) && (
              <Button
                danger
                icon={<ExclamationCircleOutlined />}
                onClick={confirmReject}
              >
                驳回
              </Button>
            )}
          {detail.status === "closed" && !detail.rating && (
            <Button type="primary" onClick={() => setRateOpen(true)}>
              ⭐ 我要评价
            </Button>
          )}
        </Space>
      </div>

      <Row gutter={24}>
        <Col xs={24} lg={16}>
          <Card
            title="📝 基本信息"
            style={{ borderRadius: 12, marginBottom: 20 }}
            className="tabs-spaced"
          >
            <Descriptions
              column={1}
              labelStyle={{ width: 100, color: "#6b7280" }}
            >
              <Descriptions.Item label="标题">
                <span style={{ fontSize: 16, fontWeight: 600 }}>
                  {detail.title}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="详细描述">
                <div
                  style={{
                    background: "#f5f7fa",
                    padding: 12,
                    borderRadius: 8,
                    lineHeight: 1.8,
                  }}
                >
                  {detail.description}
                </div>
              </Descriptions.Item>
              <Descriptions.Item label="隐患类型">
                <Tag color="blue">
                  {HAZARD_TYPE_LABEL[detail.hazard_type] || detail.hazard_type}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="所在区域">
                <span>🏛️ {AREA_LABEL[detail.area] || detail.area}</span>
              </Descriptions.Item>
              <Descriptions.Item label="具体位置">
                <span>
                  <EnvironmentOutlined style={{ marginRight: 6 }} />
                  {detail.location}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="上报人">
                <Space>
                  <span>
                    <UserOutlined style={{ marginRight: 4 }} />
                    {detail.reporter_name}
                  </span>
                  <span>
                    <PhoneOutlined style={{ marginRight: 4 }} />
                    {detail.reporter_phone.replace(
                      /(\d{3})\d{4}(\d{4})/,
                      "$1****$2",
                    )}
                  </span>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="上报时间">
                <span>
                  <ClockCircleOutlined style={{ marginRight: 4 }} />
                  {formatTime(detail.created_at)}
                </span>
              </Descriptions.Item>
              {detail.handler_name && (
                <Descriptions.Item label="处置人员">
                  <Tag color="purple">{detail.handler_name}</Tag>
                  {detail.assigned_at && (
                    <span
                      style={{ marginLeft: 12, color: "#6b7280", fontSize: 13 }}
                    >
                      派单时间：{formatTime(detail.assigned_at)}
                    </span>
                  )}
                </Descriptions.Item>
              )}
            </Descriptions>

            {reportPhotos.length > 0 && (
              <div className="detail-section" style={{ marginTop: 24 }}>
                <h4>📸 现场照片</h4>
                <Image.PreviewGroup>
                  <Space size={12} wrap>
                    {reportPhotos.map((p, i) => (
                      <Image
                        key={i}
                        width={120}
                        height={120}
                        src={p}
                        style={{ borderRadius: 8, objectFit: "cover" }}
                      />
                    ))}
                  </Space>
                </Image.PreviewGroup>
              </div>
            )}
          </Card>

          {(detail.verify_result ||
            rectPhotos.length > 0 ||
            detail.rectification_note) && (
            <Card
              title="✅ 处置结果"
              style={{ borderRadius: 12, marginBottom: 20 }}
              styles={{
                header: {
                  background: "#f6ffed",
                  borderRadius: "12px 12px 0 0",
                },
              }}
            >
              {detail.verify_result && (
                <div className="detail-section">
                  <h4>核实结果</h4>
                  <div
                    style={{
                      background: "#f0f9ff",
                      padding: 12,
                      borderRadius: 8,
                      lineHeight: 1.8,
                    }}
                  >
                    {detail.verify_result}
                  </div>
                </div>
              )}
              {detail.rectification_note && (
                <div className="detail-section">
                  <h4>整改说明</h4>
                  <div
                    style={{
                      background: "#f0f9ff",
                      padding: 12,
                      borderRadius: 8,
                      lineHeight: 1.8,
                    }}
                  >
                    {detail.rectification_note}
                  </div>
                </div>
              )}
              {rectPhotos.length > 0 && (
                <div className="detail-section">
                  <h4>整改后照片</h4>
                  <Image.PreviewGroup>
                    <Space size={12} wrap>
                      {rectPhotos.map((p, i) => (
                        <Image
                          key={i}
                          width={120}
                          height={120}
                          src={p}
                          style={{ borderRadius: 8, objectFit: "cover" }}
                        />
                      ))}
                    </Space>
                  </Image.PreviewGroup>
                </div>
              )}
            </Card>
          )}

          {detail.rating && (
            <Card
              title="⭐ 市民评价"
              style={{ borderRadius: 12, marginBottom: 20 }}
              styles={{
                header: {
                  background: "#fffbe6",
                  borderRadius: "12px 12px 0 0",
                },
              }}
            >
              <Row gutter={16} align="middle">
                <Col>
                  <Rate
                    disabled
                    value={detail.rating}
                    style={{ fontSize: 24 }}
                  />
                </Col>
                <Col>
                  <span
                    style={{ fontSize: 24, fontWeight: 700, color: "#faad14" }}
                  >
                    {detail.rating}.0
                  </span>
                  <span style={{ marginLeft: 8, color: "#6b7280" }}>分</span>
                </Col>
              </Row>
              {detail.rating_comment && (
                <div
                  style={{
                    marginTop: 12,
                    background: "#fffbe6",
                    padding: 12,
                    borderRadius: 8,
                  }}
                >
                  {detail.rating_comment}
                </div>
              )}
            </Card>
          )}
        </Col>

        <Col xs={24} lg={8}>
          <Card
            title="🔄 处理进度"
            style={{ borderRadius: 12, marginBottom: 20 }}
          >
            {logs.length > 0 ? (
              <Timeline
                items={logs.map((log, idx) => ({
                  color: idx === logs.length - 1 ? "blue" : undefined,
                  children: (
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: 4,
                        }}
                      >
                        <Tag
                          color={STATUS_COLOR[log.to_status] || "default"}
                          style={{ fontSize: 12 }}
                        >
                          {STATUS_LABEL[log.to_status] || log.to_status}
                        </Tag>
                        <Tag
                          color={
                            log.operator_role === "citizen"
                              ? "green"
                              : log.operator_role === "handler"
                                ? "purple"
                                : "blue"
                          }
                          style={{ fontSize: 12 }}
                        >
                          {ROLE_LABEL[log.operator_role] || log.operator_role}
                        </Tag>
                      </div>
                      <div className="timeline-item-note">{log.note}</div>
                      <div className="timeline-item-meta">
                        👤 {log.operator} · 🕒 {formatTime(log.created_at)}
                      </div>
                    </div>
                  ),
                }))}
              />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          {(related.length > 0 || similar.length > 0) && (
            <Card title="🔗 相关隐患" style={{ borderRadius: 12 }}>
              {related.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <div
                    style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}
                  >
                    已关联合并
                  </div>
                  <List
                    size="small"
                    dataSource={related}
                    renderItem={(item) => (
                      <List.Item
                        style={{ cursor: "pointer", padding: "8px 0" }}
                        onClick={() => navigate(`/incident/${item.id}`)}
                      >
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              icon={<MergeOutlined />}
                              style={{
                                background: "#e6f4ff",
                                color: "#1677ff",
                              }}
                            />
                          }
                          title={
                            <Space>
                              <span style={{ fontSize: 13 }}>{item.title}</span>
                              <Tag
                                color={STATUS_COLOR[item.status]}
                                style={{ margin: 0 }}
                              >
                                {STATUS_LABEL[item.status]}
                              </Tag>
                            </Space>
                          }
                          description={
                            <span style={{ fontSize: 12 }}>
                              {formatTime(item.created_at)}
                            </span>
                          }
                        />
                      </List.Item>
                    )}
                  />
                </div>
              )}
              {similar.length > 0 && (
                <div>
                  <div
                    style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}
                  >
                    疑似重复（同类型同区域30天内）
                  </div>
                  <List
                    size="small"
                    dataSource={similar}
                    renderItem={(item) => (
                      <List.Item
                        style={{ cursor: "pointer", padding: "8px 0" }}
                        onClick={() => navigate(`/incident/${item.id}`)}
                      >
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              icon={<ExclamationCircleOutlined />}
                              style={{
                                background: "#fff7e6",
                                color: "#fa8c16",
                              }}
                            />
                          }
                          title={
                            <Space>
                              <span style={{ fontSize: 13 }}>{item.title}</span>
                              <Tag
                                color={STATUS_COLOR[item.status]}
                                style={{ margin: 0 }}
                              >
                                {STATUS_LABEL[item.status]}
                              </Tag>
                            </Space>
                          }
                          description={
                            <span style={{ fontSize: 12 }}>
                              {item.location} · {formatTime(item.created_at)}
                            </span>
                          }
                        />
                      </List.Item>
                    )}
                  />
                </div>
              )}
            </Card>
          )}
        </Col>
      </Row>

      <Modal
        title="⭐ 评价本次处置"
        open={rateOpen}
        onCancel={() => setRateOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setRateOpen(false)}>
            取消
          </Button>,
          <Button
            key="ok"
            type="primary"
            loading={rateLoading}
            onClick={submitRate}
          >
            提交评价
          </Button>,
        ]}
        onOk={submitRate}
      >
        <Form form={rateForm} layout="vertical">
          <Form.Item
            label="整体满意度"
            name="rating"
            rules={[{ required: true, message: "请选择星级" }]}
          >
            <Rate style={{ fontSize: 32 }} />
          </Form.Item>
          <Form.Item label="评价内容（可选）" name="rating_comment">
            <TextArea
              rows={4}
              placeholder="对我们的工作有什么建议？欢迎留言告诉我们~"
              maxLength={300}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="确认驳回"
        open={rejectOpen}
        onCancel={() => setRejectOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setRejectOpen(false)}>
            取消
          </Button>,
          <Button
            key="ok"
            type="primary"
            danger
            loading={rejectLoading}
            onClick={doReject}
          >
            确认驳回
          </Button>,
        ]}
      >
        <div style={{ marginBottom: 12, color: "#6b7280" }}>
          请填写驳回原因：
        </div>
        <TextArea
          rows={4}
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
          placeholder="请输入驳回原因"
          maxLength={300}
          showCount
        />
      </Modal>
    </div>
  );
}

export default IncidentDetailPage;
