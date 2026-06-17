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
} from "antd";
import {
  SearchOutlined,
  PhoneOutlined,
  EyeOutlined,
  EnvironmentOutlined,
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

function MyReportsPage() {
  const navigate = useNavigate();
  const { message } = App.useApp();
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
      width: 120,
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
      width: 100,
      render: (_: any, record: Incident) => (
        <Button
          type="link"
          icon={<EyeOutlined />}
          onClick={() => navigate(`/incident/${record.id}`)}
        >
          查看
        </Button>
      ),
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
