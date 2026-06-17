import { useEffect, useState } from "react";
import { Button, Tag, Card, Empty, Row, Col, Image, Spin } from "antd";
import {
  PlusOutlined,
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

function HomePage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Record<string, Incident[]>>({});

  useEffect(() => {
    api
      .get("/incidents/home")
      .then((res) => {
        setData(res.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const sections: Array<{
    key: string;
    title: string;
    icon: string;
    color: string;
  }> = [
    { key: "pending_assign", title: "待派单", icon: "📋", color: "#fa8c16" },
    { key: "processing", title: "处置中", icon: "🔧", color: "#1677ff" },
    { key: "pending_verify", title: "待核实", icon: "🔍", color: "#722ed1" },
    { key: "closed", title: "已办结", icon: "✅", color: "#52c41a" },
  ];

  const goDetail = (id: string) => navigate(`/incident/${id}`);

  const renderCard = (inc: Incident) => {
    const photos = parsePhotos(inc.photos);
    return (
      <Card
        key={inc.id}
        hoverable
        onClick={() => goDetail(inc.id)}
        style={{ marginBottom: 12, borderRadius: 10 }}
        bodyStyle={{ padding: 16 }}
      >
        <Row gutter={12} align="middle">
          {photos[0] ? (
            <Col span={5}>
              <Image
                width="100%"
                height={80}
                src={photos[0]}
                style={{ borderRadius: 8, objectFit: "cover" }}
                preview
              />
            </Col>
          ) : null}
          <Col flex="auto">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 6,
              }}
            >
              <span style={{ fontWeight: 600, fontSize: 15, color: "#1f2937" }}>
                {inc.title}
              </span>
              <Tag color={STATUS_COLOR[inc.status]}>
                {STATUS_LABEL[inc.status]}
              </Tag>
            </div>
            <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 6 }}>
              <EnvironmentOutlined style={{ marginRight: 4 }} />
              {AREA_LABEL[inc.area] || inc.area} ·{" "}
              {HAZARD_TYPE_LABEL[inc.hazard_type] || inc.hazard_type}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "#9ca3af",
                display: "flex",
                gap: 16,
              }}
            >
              <span>📍 {inc.location}</span>
              <span>🕒 {formatTime(inc.created_at)}</span>
            </div>
          </Col>
        </Row>
      </Card>
    );
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "80px 0" }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div>
      <div className="home-hero">
        <Row gutter={24} align="middle">
          <Col xs={24} md={16}>
            <h2>🚸 随手拍隐患，共建安全斑马线</h2>
            <p>
              看到哪条斑马线积水打滑、标线磨没了？
              <br />
              掏出手机随手拍一张，问题描述一句话，我们立即处理！
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Button
                type="primary"
                size="large"
                icon={<PlusOutlined />}
                onClick={() => navigate("/report")}
              >
                我要上报隐患
              </Button>
              <Button
                size="large"
                icon={<EyeOutlined />}
                onClick={() => navigate("/my-reports")}
              >
                查看我的上报
              </Button>
            </div>
          </Col>
          <Col xs={0} md={8} style={{ textAlign: "center" }}>
            <div style={{ fontSize: 120, lineHeight: 1 }}>📸</div>
          </Col>
        </Row>
      </div>

      {sections.map((sec) => (
        <div className="status-section" key={sec.key}>
          <h3 style={{ borderLeftColor: sec.color }}>
            <span style={{ marginRight: 6 }}>{sec.icon}</span>
            {sec.title}
            <span
              style={{
                fontSize: 13,
                fontWeight: 400,
                color: "#9ca3af",
                marginLeft: 8,
              }}
            >
              （{data[sec.key]?.length || 0}条）
            </span>
          </h3>
          {data[sec.key]?.length > 0 ? (
            <div className="card-grid">{data[sec.key].map(renderCard)}</div>
          ) : (
            <Empty
              description="暂无数据"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default HomePage;
