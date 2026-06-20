import { useEffect, useState, useMemo } from "react";
import {
  Card,
  Table,
  Tag,
  Input,
  Select,
  Button,
  Space,
  Form,
  Modal,
  Upload,
  Image,
  Tabs,
  App,
  Divider,
  List,
  Avatar,
  Tooltip,
  Row,
  Col,
  Drawer,
  Descriptions,
} from "antd";
import {
  SearchOutlined,
  UserOutlined,
  EyeOutlined,
  SendOutlined,
  CheckCircleOutlined,
  MergeOutlined,
  UploadOutlined,
  FilterOutlined,
  EnvironmentOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  BellOutlined,
  DownOutlined,
} from "@ant-design/icons";
import type { TabsProps } from "antd";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../../api/client";
import {
  Incident,
  Handler,
  STATUS_LABEL,
  STATUS_COLOR,
  HAZARD_TYPE_LABEL,
  AREA_LABEL,
  DictItem,
} from "../../types";
import { formatTime, parsePhotos } from "../../utils";

const { TextArea } = Input;
const { Option } = Select;

function IncidentsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { message, modal } = App.useApp();

  const defaultStatus = (location.state as any)?.defaultStatus || "all";

  const [hazardTypes, setHazardTypes] = useState<DictItem[]>([]);
  const [areas, setAreas] = useState<DictItem[]>([]);
  const [handlers, setHandlers] = useState<Handler[]>([]);
  const [status, setStatus] = useState(defaultStatus);
  const [filters, setFilters] = useState<any>({
    keyword: "",
    area: "",
    hazard_type: "",
  });
  const [sortBy, setSortBy] = useState<string>("created_at");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Incident[]>([]);
  const [total, setTotal] = useState(0);

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm] = Form.useForm();
  const [assignTarget, setAssignTarget] = useState<Incident | null>(null);
  const [assignLoading, setAssignLoading] = useState(false);

  const [processOpen, setProcessOpen] = useState(false);
  const [processForm] = Form.useForm();
  const [processTarget, setProcessTarget] = useState<Incident | null>(null);
  const [processPhotos, setProcessPhotos] = useState<string[]>([]);
  const [processLoading, setProcessLoading] = useState(false);

  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeTarget, setMergeTarget] = useState<Incident | null>(null);
  const [mergeSearch, setMergeSearch] = useState("");
  const [mergeList, setMergeList] = useState<Incident[]>([]);
  const [mergeLoading, setMergeLoading] = useState(false);
  const [mergeChosen, setMergeChosen] = useState<Incident | null>(null);

  const [detailDrawer, setDetailDrawer] = useState(false);
  const [drawerData, setDrawerData] = useState<Incident | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  useEffect(() => {
    api.get("/dict/hazard-types").then((r) => setHazardTypes(r.data));
    api.get("/dict/areas").then((r) => setAreas(r.data));
    api.get("/handlers").then((r) => setHandlers(r.data));
  }, []);

  const fetchData = () => {
    setLoading(true);
    const params: any = { page, pageSize, ...filters, sort_by: sortBy };
    if (status && status !== "all") params.status = status;
    api
      .get("/incidents", { params })
      .then((res) => {
        setData(res.data.list || []);
        setTotal(res.data.total || 0);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, [page, status, filters, sortBy]);
  useEffect(() => {
    setPage(1);
  }, [status, filters, sortBy]);

  const openDetail = async (id: string) => {
    setDrawerLoading(true);
    try {
      const res = await api.get(`/incidents/${id}`);
      setDrawerData(res.data);
      setDetailDrawer(true);
    } finally {
      setDrawerLoading(false);
    }
  };

  const openAssign = (r: Incident) => {
    setAssignTarget(r);
    assignForm.resetFields();
    assignForm.setFieldsValue({
      handler_id: handlers.find((h) =>
        (h.responsible_areas || "").includes(r.area),
      )?.id,
    });
    setAssignOpen(true);
  };

  const submitAssign = async () => {
    try {
      const values = await assignForm.validateFields();
      const handler = handlers.find((h) => h.id === values.handler_id);
      setAssignLoading(true);
      await api.post(`/incidents/${assignTarget!.id}/assign`, {
        handler_id: values.handler_id,
        handler_name: handler?.name,
        operator: "系统管理员",
      });
      message.success("派单成功");
      setAssignOpen(false);
      fetchData();
    } finally {
      setAssignLoading(false);
    }
  };

  const openProcess = (r: Incident) => {
    setProcessTarget(r);
    processForm.resetFields();
    setProcessPhotos([]);
    setProcessOpen(true);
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
      setProcessOpen(false);
      fetchData();
    } finally {
      setProcessLoading(false);
    }
  };

  const searchMergeList = () => {
    if (!mergeTarget) return;
    setMergeLoading(true);
    api
      .get("/incidents", {
        params: { keyword: mergeSearch, pageSize: 20, status: undefined },
      })
      .then((res) => {
        setMergeList(
          (res.data.list || []).filter(
            (i: Incident) => i.id !== mergeTarget.id && i.status !== "merged",
          ),
        );
      })
      .finally(() => setMergeLoading(false));
  };

  const openMerge = (r: Incident) => {
    setMergeTarget(r);
    setMergeChosen(null);
    setMergeSearch(`${HAZARD_TYPE_LABEL[r.hazard_type]} ${r.area}`);
    setTimeout(searchMergeList, 50);
    setMergeOpen(true);
  };

  const submitMerge = async () => {
    if (!mergeChosen) {
      message.warning("请选择要合并到的主单");
      return;
    }
    try {
      setMergeLoading(true);
      await api.post(`/incidents/${mergeTarget!.id}/merge`, {
        target_id: mergeChosen.id,
        operator: "系统管理员",
      });
      message.success("关联合并成功");
      setMergeOpen(false);
      fetchData();
    } finally {
      setMergeLoading(false);
    }
  };

  const closeIncident = (r: Incident) => {
    modal.confirm({
      title: "确认办结？",
      content: `确认通过核实并办结隐患「${r.title}」？`,
      okText: "确认办结",
      onOk: async () => {
        await api.post(`/incidents/${r.id}/close`, { operator: "系统管理员" });
        message.success("已办结");
        fetchData();
      },
    });
  };

  const rejectIncident = (r: Incident) => {
    let rejectNote = "";
    modal.confirm({
      title: "确认驳回此隐患单？",
      content: (
        <div>
          <p>请填写驳回原因（市民将在详情中看到）：</p>
          <TextArea
            rows={3}
            onChange={(e) => (rejectNote = e.target.value)}
            placeholder="例如：此区域属其他部门管辖"
          />
        </div>
      ),
      okButtonProps: { danger: true },
      okText: "确认驳回",
      onOk: async () => {
        if (!rejectNote.trim()) throw new Error("请填写驳回原因");
        await api.post(`/incidents/${r.id}/reject`, {
          operator: "系统管理员",
          note: rejectNote,
        });
        message.success("已驳回");
        fetchData();
      },
    });
  };

  const columns = [
    {
      title: "隐患信息",
      dataIndex: "title",
      render: (_: any, r: Incident) => {
        const photos = parsePhotos(r.photos);
        return (
          <Space align="start">
            {photos[0] ? (
              <Image
                width={56}
                height={56}
                src={photos[0]}
                style={{ borderRadius: 6, objectFit: "cover" }}
                preview
              />
            ) : (
              <Avatar
                size={56}
                style={{ background: "#f0f5ff" }}
                icon={
                  <ExclamationCircleOutlined style={{ color: "#1677ff" }} />
                }
              />
            )}
            <div>
              <div
                style={{ fontWeight: 600, cursor: "pointer" }}
                onClick={() => openDetail(r.id)}
              >
                {r.title}
                {(r.urge_count || 0) > 0 && (
                  <Tag
                    color="red"
                    icon={<BellOutlined />}
                    style={{ marginLeft: 8 }}
                  >
                    催办 {r.urge_count}
                  </Tag>
                )}
              </div>
              <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>
                <EnvironmentOutlined /> {r.location}
                {r.last_urged_at && (
                  <span style={{ marginLeft: 12, color: "#ff4d4f" }}>
                    最近催办：{formatTime(r.last_urged_at)}
                  </span>
                )}
              </div>
            </div>
          </Space>
        );
      },
    },
    {
      title: "类型",
      dataIndex: "hazard_type",
      width: 100,
      render: (v: string) => (
        <Tag color="blue">{HAZARD_TYPE_LABEL[v] || v}</Tag>
      ),
    },
    {
      title: "区域",
      dataIndex: "area",
      width: 100,
      render: (v: string) => <span>{AREA_LABEL[v] || v}</span>,
    },
    {
      title: "上报人",
      width: 140,
      render: (_: any, r: Incident) => (
        <div>
          <div>
            <UserOutlined /> {r.reporter_name}
          </div>
          <div style={{ fontSize: 12, color: "#9ca3af" }}>
            {r.reporter_phone}
          </div>
        </div>
      ),
    },
    {
      title: "处置人",
      dataIndex: "handler_name",
      width: 100,
      render: (v?: string) =>
        v ? (
          <Tag color="purple">{v}</Tag>
        ) : (
          <span style={{ color: "#ccc" }}>未分配</span>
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
      width: 150,
      render: formatTime,
    },
    {
      title: "操作",
      width: 260,
      fixed: "right" as const,
      render: (_: any, r: Incident) => (
        <Space size={4} wrap>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => openDetail(r.id)}
          >
            详情
          </Button>
          {r.status === "pending_assign" && (
            <>
              <Button
                type="primary"
                size="small"
                icon={<SendOutlined />}
                onClick={() => openAssign(r)}
              >
                派单
              </Button>
              <Button
                type="link"
                size="small"
                danger
                onClick={() => rejectIncident(r)}
              >
                驳回
              </Button>
              <Button
                type="link"
                size="small"
                icon={<MergeOutlined />}
                onClick={() => openMerge(r)}
              >
                合并
              </Button>
            </>
          )}
          {r.status === "processing" && (
            <>
              <Button
                type="primary"
                size="small"
                icon={<CheckCircleOutlined />}
                onClick={() => openProcess(r)}
              >
                提交处置
              </Button>
              <Button
                type="link"
                size="small"
                danger
                onClick={() => rejectIncident(r)}
              >
                驳回
              </Button>
            </>
          )}
          {r.status === "pending_verify" && (
            <>
              <Button
                type="primary"
                size="small"
                icon={<CheckCircleOutlined />}
                onClick={() => closeIncident(r)}
              >
                办结
              </Button>
              <Button
                type="link"
                size="small"
                danger
                onClick={() => rejectIncident(r)}
              >
                驳回
              </Button>
            </>
          )}
          {["closed", "rejected", "merged"].includes(r.status) && (
            <Button
              type="link"
              size="small"
              icon={<MergeOutlined />}
              onClick={() => openMerge(r)}
            >
              关联
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const tabItems: TabsProps["items"] = useMemo(
    () => [
      { key: "all", label: `全部 (${total > 0 ? "..." : "0"})` },
      { key: "pending_assign", label: `待派单` },
      { key: "processing", label: `处置中` },
      { key: "pending_verify", label: `待核实` },
      { key: "closed", label: `已办结` },
      { key: "rejected", label: `已驳回` },
      { key: "merged", label: `已合并` },
    ],
    [total],
  );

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

  return (
    <div>
      <h2 className="page-title">📋 隐患管理</h2>
      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 0 }}>
        <div
          style={{
            padding: "16px 24px 0 24px",
            borderBottom: "1px solid #f0f0f0",
          }}
        >
          <Row
            gutter={12}
            align="middle"
            justify="space-between"
            style={{ marginBottom: 16 }}
          >
            <Col xs={24} sm={16} md={12}>
              <Space.Compact style={{ width: "100%" }}>
                <Input
                  prefix={<SearchOutlined />}
                  placeholder="搜索标题/描述/位置"
                  allowClear
                  value={filters.keyword}
                  onChange={(e) =>
                    setFilters({ ...filters, keyword: e.target.value })
                  }
                />
                <Select
                  style={{ width: 130 }}
                  placeholder="区域"
                  allowClear
                  value={filters.area || undefined}
                  onChange={(v) => setFilters({ ...filters, area: v || "" })}
                >
                  {areas.map((a) => (
                    <Option key={a.value} value={a.value}>
                      {a.label}
                    </Option>
                  ))}
                </Select>
                <Select
                  style={{ width: 130 }}
                  placeholder="隐患类型"
                  allowClear
                  value={filters.hazard_type || undefined}
                  onChange={(v) =>
                    setFilters({ ...filters, hazard_type: v || "" })
                  }
                >
                  {hazardTypes.map((h) => (
                    <Option key={h.value} value={h.value}>
                      {h.label}
                    </Option>
                  ))}
                </Select>
              </Space.Compact>
            </Col>
            <Col>
              <Space>
                <Select
                  value={sortBy}
                  onChange={setSortBy}
                  style={{ width: 180 }}
                  suffixIcon={<DownOutlined />}
                >
                  <Option value="created_at">按上报时间倒序</Option>
                  <Option value="urge_count">按催办次数优先</Option>
                  <Option value="priority_urge">优先级+催办优先</Option>
                </Select>
                <Tooltip title="刷新数据">
                  <Button icon={<ReloadOutlined />} onClick={fetchData}>
                    刷新
                  </Button>
                </Tooltip>
              </Space>
            </Col>
          </Row>
          <Tabs
            activeKey={status}
            onChange={setStatus}
            items={tabItems}
            className="tabs-spaced"
          />
        </div>

        <div style={{ padding: "0 24px 24px 24px" }}>
          <Table
            columns={columns}
            dataSource={data}
            rowKey="id"
            loading={loading}
            scroll={{ x: 1100 }}
            pagination={{
              current: page,
              pageSize,
              total,
              showTotal: (t) => `共 ${t} 条`,
              showSizeChanger: false,
              onChange: (p) => setPage(p),
            }}
          />
        </div>
      </Card>

      <Modal
        title={
          <>
            <SendOutlined /> 派单：{assignTarget?.title}
          </>
        }
        open={assignOpen}
        onCancel={() => setAssignOpen(false)}
        onOk={submitAssign}
        okText="确认派单"
        confirmLoading={assignLoading}
        width={480}
      >
        <Form form={assignForm} layout="vertical">
          <Form.Item
            label="选择处置人员"
            name="handler_id"
            rules={[{ required: true, message: "请选择处置人员" }]}
          >
            <Select placeholder="请选择负责该区域的处置人员">
              {handlers.map((h) => (
                <Option key={h.id} value={h.id}>
                  <Space>
                    <strong>{h.name}</strong>
                    <span style={{ color: "#6b7280", fontSize: 12 }}>
                      {h.department}
                    </span>
                    <Tag color="blue" style={{ marginLeft: "auto" }}>
                      负责：
                      {(h.responsible_areas || "")
                        .split(",")
                        .filter(Boolean)
                        .map((a) => AREA_LABEL[a] || a)
                        .join("/")}
                    </Tag>
                  </Space>
                </Option>
              ))}
            </Select>
          </Form.Item>
          {handlers.length === 0 && (
            <div
              style={{
                padding: 12,
                background: "#fffbe6",
                borderRadius: 8,
                fontSize: 13,
                color: "#d48806",
              }}
            >
              ⚠️ 系统暂无处置人员，请先联系管理员添加
            </div>
          )}
        </Form>
      </Modal>

      <Modal
        title={
          <>
            <CheckCircleOutlined /> 处置完成：{processTarget?.title}
          </>
        }
        open={processOpen}
        onCancel={() => setProcessOpen(false)}
        onOk={submitProcess}
        okText="提交核实"
        confirmLoading={processLoading}
        width={640}
      >
        <Form form={processForm} layout="vertical">
          <Form.Item
            label="核实结果"
            name="verify_result"
            rules={[{ required: true, message: "请填写核实结果" }]}
          >
            <TextArea
              rows={3}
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
              rows={3}
              placeholder="例如：清理排水口淤泥，现场排水恢复正常"
              maxLength={500}
              showCount
            />
          </Form.Item>
          <Form.Item label="整改后照片" required>
            <Upload {...processUploadProps} maxCount={9}>
              <Button icon={<UploadOutlined />}>选择图片</Button>
            </Upload>
            <div style={{ marginTop: 8, fontSize: 12, color: "#9ca3af" }}>
              建议上传整改前后对比照，至少1张
            </div>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          <>
            <MergeOutlined /> 关联合并隐患单：{mergeTarget?.title}
          </>
        }
        open={mergeOpen}
        onCancel={() => setMergeOpen(false)}
        onOk={submitMerge}
        okText={
          mergeChosen ? `合并到 #${mergeChosen.id.slice(0, 8)}` : "确认合并"
        }
        confirmLoading={mergeLoading}
        okButtonProps={{ disabled: !mergeChosen }}
        width={720}
      >
        <div style={{ marginBottom: 16 }}>
          <Space.Compact style={{ width: "100%" }}>
            <Input
              prefix={<SearchOutlined />}
              placeholder="输入关键词搜索隐患单（标题/位置等）"
              value={mergeSearch}
              onChange={(e) => setMergeSearch(e.target.value)}
              onPressEnter={searchMergeList}
            />
            <Button
              type="primary"
              icon={<SearchOutlined />}
              onClick={searchMergeList}
            >
              搜索
            </Button>
          </Space.Compact>
        </div>
        <div
          style={{
            background: "#e6f4ff",
            padding: 12,
            borderRadius: 8,
            marginBottom: 12,
            fontSize: 13,
          }}
        >
          <strong>来源单：</strong>
          {mergeTarget?.title}
          <Tag color="orange" style={{ marginLeft: 8 }}>
            {STATUS_LABEL[mergeTarget?.status || ""]}
          </Tag>
          <span style={{ marginLeft: 8, color: "#6b7280" }}>
            → 将被标记为「已合并」并关联到所选主单
          </span>
        </div>
        <List
          size="small"
          loading={mergeLoading}
          dataSource={mergeList}
          locale={{ emptyText: "暂无匹配的隐患单" }}
          renderItem={(item) => (
            <List.Item
              onClick={() => setMergeChosen(item)}
              style={{
                cursor: "pointer",
                background: mergeChosen?.id === item.id ? "#e6f4ff" : undefined,
                border:
                  mergeChosen?.id === item.id
                    ? "1px solid #91caff"
                    : "1px solid #f0f0f0",
                borderRadius: 8,
                marginBottom: 6,
                padding: 12,
              }}
            >
              <List.Item.Meta
                avatar={<Avatar icon={<ExclamationCircleOutlined />} />}
                title={
                  <Space>
                    <strong>{item.title}</strong>
                    <Tag color={STATUS_COLOR[item.status]}>
                      {STATUS_LABEL[item.status]}
                    </Tag>
                  </Space>
                }
                description={
                  <Space size={16}>
                    <span>{AREA_LABEL[item.area]}</span>
                    <span>{HAZARD_TYPE_LABEL[item.hazard_type]}</span>
                    <span style={{ color: "#9ca3af" }}>📍 {item.location}</span>
                    <span style={{ color: "#9ca3af" }}>
                      🕒 {formatTime(item.created_at)}
                    </span>
                  </Space>
                }
              />
              {mergeChosen?.id === item.id && (
                <Tag color="blue">✓ 选为主单</Tag>
              )}
            </List.Item>
          )}
          style={{ maxHeight: 400, overflowY: "auto", paddingRight: 8 }}
        />
      </Modal>

      <Drawer
        title="隐患详情"
        open={detailDrawer}
        onClose={() => setDetailDrawer(false)}
        width={640}
        loading={drawerLoading}
        extra={
          <Space>
            <Button onClick={() => setDetailDrawer(false)}>关闭</Button>
            <Button
              type="primary"
              onClick={() => {
                setDetailDrawer(false);
                navigate(`/incident/${drawerData?.id}`, {
                  state: { admin: true },
                });
              }}
            >
              完整页面查看
            </Button>
          </Space>
        }
      >
        {drawerData && (
          <div>
            <Space style={{ marginBottom: 16 }}>
              <Tag
                color={STATUS_COLOR[drawerData.status]}
                style={{ fontSize: 14, padding: "4px 12px" }}
              >
                {STATUS_LABEL[drawerData.status]}
              </Tag>
              {drawerData.handler_name && (
                <Tag color="purple">处置人：{drawerData.handler_name}</Tag>
              )}
            </Space>
            <Descriptions
              column={1}
              size="small"
              bordered
              style={{ marginBottom: 20 }}
            >
              <Descriptions.Item label="标题">
                {drawerData.title}
              </Descriptions.Item>
              <Descriptions.Item label="描述">
                <div style={{ whiteSpace: "pre-wrap" }}>
                  {drawerData.description}
                </div>
              </Descriptions.Item>
              <Descriptions.Item label="类型/区域">
                <Space>
                  <Tag>{HAZARD_TYPE_LABEL[drawerData.hazard_type]}</Tag>
                  <Tag color="blue">{AREA_LABEL[drawerData.area]}</Tag>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="位置">
                {drawerData.location}
              </Descriptions.Item>
              <Descriptions.Item label="上报人">
                {drawerData.reporter_name} / {drawerData.reporter_phone}
              </Descriptions.Item>
              <Descriptions.Item label="时间">
                上报：{formatTime(drawerData.created_at)}
                {drawerData.assigned_at && (
                  <>
                    <br />
                    派单：{formatTime(drawerData.assigned_at)}
                  </>
                )}
                {drawerData.closed_at && (
                  <>
                    <br />
                    办结：{formatTime(drawerData.closed_at)}
                  </>
                )}
              </Descriptions.Item>
            </Descriptions>
            {drawerData.verify_result && (
              <Card
                size="small"
                title="处置结果"
                style={{ marginBottom: 16 }}
                type="inner"
              >
                <p>
                  <strong>核实结果：</strong>
                  {drawerData.verify_result}
                </p>
                {drawerData.rectification_note && (
                  <p>
                    <strong>整改说明：</strong>
                    {drawerData.rectification_note}
                  </p>
                )}
                {parsePhotos(drawerData.rectification_photos).length > 0 && (
                  <div>
                    <strong>整改照片：</strong>
                    <Image.PreviewGroup>
                      <Space wrap style={{ marginTop: 8 }}>
                        {parsePhotos(drawerData.rectification_photos).map(
                          (p, i) => (
                            <Image
                              key={i}
                              width={96}
                              height={96}
                              src={p}
                              style={{ borderRadius: 4, objectFit: "cover" }}
                            />
                          ),
                        )}
                      </Space>
                    </Image.PreviewGroup>
                  </div>
                )}
              </Card>
            )}
            {drawerData.rating && (
              <Card size="small" title="市民评价" type="inner">
                <div>⭐ {drawerData.rating} 星</div>
                {drawerData.rating_comment && (
                  <div style={{ marginTop: 6 }}>
                    {drawerData.rating_comment}
                  </div>
                )}
              </Card>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}

export default IncidentsPage;
