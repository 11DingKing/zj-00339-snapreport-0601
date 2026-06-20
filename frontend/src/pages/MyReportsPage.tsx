import { useEffect, useState } from "react";
import {
  Table,
  Tag,
  Input,
  Button,
  Form,
  Card,
  Empty,
  Space,
  Image,
  App,
  Tooltip,
  Modal,
} from "antd";
import {
  SearchOutlined,
  PhoneOutlined,
  EyeOutlined,
  EnvironmentOutlined,
  BellOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import {
  Incident,
  STATUS_LABEL,
  STATUS_COLOR,
  HAZARD_TYPE_LABEL,
  AREA_LABEL,
} from "../types";
import { formatTime, parsePhotos } from "../utils";

const PROMISE_HOURS = 72;

function isOverdue(incident: Incident): boolean {
  if (["closed", "rejected", "merged"].includes(incident.status)) return false;
  const hours =
    (Date.now() - new Date(incident.created_at).getTime()) / (1000 * 3600);
  return hours >= PROMISE_HOURS;
}

function MyReportsPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const [form] = Form.useForm();
  const [phone, setPhone] = useState(
    () => localStorage.getItem("report_phone") || "",
  );
  const [verified, setVerified] = useState(
    () => !!localStorage.getItem("report_phone"),
  );
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Incident[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [urgingId, setUrgingId] = useState<string | null>(null);

  const doSearch = (p = 1, ph: string) => {
    if (!ph) return;
    setLoading(true);
    api
      .get("/incidents", { params: { reporter_phone: ph, page: p, pageSize } })
      .then((res) => {
        setData(res.data.list || []);
        setTotal(res.data.total || 0);
        setPage(p);
      })
      .finally(() => setLoading(false));
  };

  const handleUrge = (record: Incident) => {
    const overdue = isOverdue(record);
    if (!overdue) {
      const hoursLeft =
        PROMISE_HOURS -
        (Date.now() - new Date(record.created_at).getTime()) / (1000 * 3600);
      message.warning(
        `承诺处置时限为 ${PROMISE_HOURS} 小时，当前还剩 ${Math.ceil(
          hoursLeft,
        )} 小时，请耐心等待`,
      );
      return;
    }
    let urgeNote = "";
    modal.confirm({
      title: "确认催办？",
      icon: <ExclamationCircleOutlined />,
      content: (
        <div>
          <p>您即将对隐患「{record.title}」发起催办。</p>
          <p style={{ fontSize: 13, color: "#6b7280" }}>
            催办后，该隐患将在管理后台标记并优先排序。
          </p>
          <p style={{ marginBottom: 8 }}>补充说明（可选）：</p>
          <Input.TextArea
            rows={3}
            placeholder="例如：此处老人小孩多，盼尽快处理"
            maxLength={200}
            showCount
            onChange={(e) => (urgeNote = e.target.value)}
          />
        </div>
      ),
      okText: "确认催办",
      okButtonProps: { danger: true },
      onOk: async () => {
        setUrgingId(record.id);
        try {
          await api.post(`/incidents/${record.id}/urge`, {
            reporter_phone: phone,
            note: urgeNote,
          });
          message.success("催办已提交，后台将优先处理");
          doSearch(page, phone);
        } catch (e: any) {
          message.error(e?.response?.data?.error || "催办失败，请稍后再试");
        } finally {
          setUrgingId(null);
        }
      },
    });
  };

  useEffect(() => {
    if (verified && phone) doSearch(1, phone);
  }, []);

  const onVerify = (values: any) => {
    localStorage.setItem("report_phone", values.phone);
    setPhone(values.phone);
    setVerified(true);
    message.success("查询成功");
    doSearch(1, values.phone);
  };

  const changePhone = () => {
    localStorage.removeItem("report_phone");
    setVerified(false);
    setPhone("");
    setData([]);
    setTotal(0);
  };

  if (!verified) {
    return (
      <div>
        <h2 className="page-title">🔍 我的上报</h2>
        <Card
          style={{ borderRadius: 12, maxWidth: 560, margin: "40px auto" }}
          bodyStyle={{ padding: 40 }}
        >
          <div style={{ textAlign: "center", marginBottom: 24 }}>
            <div style={{ fontSize: 60, marginBottom: 12 }}>📱</div>
            <h3 style={{ margin: 0 }}>请输入您上报时使用的手机号</h3>
            <p style={{ color: "#6b7280", marginTop: 6 }}>
              通过手机号查询您的所有上报记录
            </p>
          </div>
          <Form
            form={form}
            layout="vertical"
            onFinish={onVerify}
            initialValues={{ phone }}
          >
            <Form.Item
              name="phone"
              rules={[
                { required: true, message: "请填写手机号" },
                { pattern: /^1[3-9]\d{9}$/, message: "请填写正确的手机号" },
              ]}
            >
              <Input
                size="large"
                prefix={<PhoneOutlined />}
                placeholder="请输入11位手机号"
              />
            </Form.Item>
            <Button
              type="primary"
              size="large"
              htmlType="submit"
              block
              icon={<SearchOutlined />}
            >
              查询我的上报
            </Button>
          </Form>
          <div
            style={{
              marginTop: 20,
              padding: 12,
              background: "#f6ffed",
              borderRadius: 8,
              fontSize: 13,
              color: "#389e0d",
            }}
          >
            💡 试试示例手机号：<strong>13912345678</strong> /{" "}
            <strong>13811112222</strong> / <strong>13987654321</strong>
          </div>
        </Card>
      </div>
    );
  }

  const columns = [
    {
      title: "隐患信息",
      dataIndex: "title",
      render: (_: any, record: Incident) => {
        const photos = parsePhotos(record.photos);
        const overdue = isOverdue(record);
        return (
          <Space align="start" size={12}>
            {photos[0] ? (
              <Image
                width={64}
                height={64}
                src={photos[0]}
                style={{ borderRadius: 6, objectFit: "cover" }}
                preview
              />
            ) : (
              <div
                style={{
                  width: 64,
                  height: 64,
                  background: "#f5f5f5",
                  borderRadius: 6,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#ccc",
                  fontSize: 24,
                }}
              >
                📷
              </div>
            )}
            <div>
              <div style={{ fontWeight: 600, color: "#1f2937" }}>
                {record.title}
                {overdue && (
                  <Tag color="red" style={{ marginLeft: 8 }}>
                    已超时
                  </Tag>
                )}
                {(record.urge_count || 0) > 0 && (
                  <Tag color="orange" style={{ marginLeft: 4 }}>
                    已催办 {record.urge_count} 次
                  </Tag>
                )}
              </div>
              <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>
                <EnvironmentOutlined style={{ marginRight: 4 }} />
                {record.location}
              </div>
            </div>
          </Space>
        );
      },
    },
    {
      title: "类型/区域",
      width: 160,
      render: (_: any, record: Incident) => (
        <div>
          <Tag>
            {HAZARD_TYPE_LABEL[record.hazard_type] || record.hazard_type}
          </Tag>
          <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>
            {AREA_LABEL[record.area] || record.area}
          </div>
        </div>
      ),
    },
    {
      title: "当前状态",
      dataIndex: "status",
      width: 140,
      render: (s: string, record: Incident) => {
        const overdue = isOverdue(record);
        return (
          <Space direction="vertical" size={4}>
            <Tag color={overdue ? "red" : STATUS_COLOR[s]}>
              {STATUS_LABEL[s]}
            </Tag>
            {overdue && (
              <span style={{ fontSize: 11, color: "#ff4d4f" }}>
                ⚠ 超过承诺时限
              </span>
            )}
          </Space>
        );
      },
    },
    {
      title: "上报时间",
      dataIndex: "created_at",
      width: 160,
      render: (t: string, record: Incident) => {
        const overdue = isOverdue(record);
        return (
          <div>
            <div>{formatTime(t)}</div>
            {overdue && (
              <div style={{ fontSize: 11, color: "#ff4d4f", marginTop: 2 }}>
                超时{" "}
                {Math.floor(
                  (Date.now() - new Date(t).getTime()) / (1000 * 3600) -
                    PROMISE_HOURS,
                )}{" "}
                小时
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: "操作",
      width: 180,
      render: (_: any, record: Incident) => {
        const overdue = isOverdue(record);
        const canUrge =
          overdue && !["closed", "rejected", "merged"].includes(record.status);
        return (
          <Space size={0} wrap>
            <Button
              type="link"
              icon={<EyeOutlined />}
              onClick={() => navigate(`/incident/${record.id}`)}
            >
              查看
            </Button>
            {canUrge && (
              <Tooltip
                title={
                  overdue
                    ? "发起催办，后台优先处理"
                    : `承诺时限${PROMISE_HOURS}小时内，请耐心等待`
                }
              >
                <Button
                  type="link"
                  danger
                  icon={<BellOutlined />}
                  loading={urgingId === record.id}
                  disabled={!overdue}
                  onClick={() => handleUrge(record)}
                >
                  催办
                </Button>
              </Tooltip>
            )}
          </Space>
        );
      },
    },
  ];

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
          🔍 我的上报
          <span
            style={{
              fontSize: 14,
              color: "#6b7280",
              fontWeight: 400,
              marginLeft: 12,
            }}
          >
            手机号：{phone.replace(/(\d{3})\d{4}(\d{4})/, "$1****$2")}
          </span>
        </h2>
        <Space>
          <Button onClick={changePhone}>切换手机号</Button>
          <Button type="primary" onClick={() => navigate("/report")}>
            继续上报
          </Button>
        </Space>
      </div>
      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 0 }}>
        <Table
          columns={columns}
          dataSource={data}
          rowKey="id"
          loading={loading}
          locale={{ emptyText: <Empty description="暂无上报记录" /> }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: false,
            showTotal: (t) => `共 ${t} 条记录`,
            onChange: (p) => doSearch(p, phone),
          }}
          scroll={{ x: 720 }}
        />
      </Card>
    </div>
  );
}

export default MyReportsPage;
