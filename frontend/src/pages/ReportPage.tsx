import { useState, useEffect } from "react";
import { Form, Input, Select, Button, Card, Upload, message, App } from "antd";
import {
  UploadOutlined,
  EnvironmentOutlined,
  CameraOutlined,
  UserOutlined,
  PhoneOutlined,
} from "@ant-design/icons";
import type { UploadProps } from "antd";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { DictItem } from "../types";

const { TextArea } = Input;

function ReportPage() {
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { message: msg } = App.useApp();
  const [hazardTypes, setHazardTypes] = useState<DictItem[]>([]);
  const [areas, setAreas] = useState<DictItem[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get("/dict/hazard-types").then((r) => setHazardTypes(r.data));
    api.get("/dict/areas").then((r) => setAreas(r.data));
  }, []);

  const uploadProps: UploadProps = {
    multiple: true,
    listType: "picture",
    accept: "image/*",
    beforeUpload: (file) => {
      const isImage = file.type.startsWith("image/");
      if (!isImage) {
        msg.error("只能上传图片文件");
        return Upload.LIST_IGNORE;
      }
      const isLt10M = file.size / 1024 / 1024 < 10;
      if (!isLt10M) {
        msg.error("图片大小不能超过 10MB");
        return Upload.LIST_IGNORE;
      }
      return true;
    },
    customRequest: async ({ file, onSuccess, onError }) => {
      try {
        const fd = new FormData();
        fd.append("files", file as File);
        const res = await api.post("/upload", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        if (res.data?.files?.[0]) {
          setPhotos((prev) => [...prev, res.data.files[0]]);
          onSuccess?.(res.data);
        } else {
          onError?.(new Error("上传失败"));
        }
      } catch (e: any) {
        onError?.(e);
      }
    },
    onRemove: (file: any) => {
      const url = file.response?.files?.[0] || file.url;
      setPhotos((prev) => prev.filter((p) => p !== url));
    },
  };

  const onSubmit = async (values: any) => {
    if (photos.length === 0) {
      msg.warning("请至少上传一张现场照片");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/incidents", {
        ...values,
        photos: JSON.stringify(photos),
      });
      msg.success("上报成功！我们将尽快处理");
      form.resetFields();
      setPhotos([]);
      setTimeout(() => navigate("/my-reports"), 800);
    } catch (e: any) {
      msg.error("提交失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h2 className="page-title">📸 上报隐患</h2>
      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 32 }}>
        <Form
          form={form}
          layout="vertical"
          onFinish={onSubmit}
          initialValues={{ hazard_type: "water_pooling", area: "downtown" }}
        >
          <Form.Item
            label="隐患标题"
            name="title"
            rules={[{ required: true, message: "请简要描述隐患" }]}
          >
            <Input placeholder="例如：人民广场斑马线积水打滑" size="large" />
          </Form.Item>

          <Form.Item
            label="问题描述"
            name="description"
            rules={[{ required: true, message: "请填写详细描述" }]}
          >
            <TextArea
              rows={4}
              placeholder="请详细描述一下现场情况，比如：什么时候发现的？有什么安全隐患？"
              showCount
              maxLength={500}
            />
          </Form.Item>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px,1fr))",
              gap: 16,
            }}
          >
            <Form.Item
              label={
                <>
                  <CameraOutlined style={{ marginRight: 6 }} />
                  隐患类型
                </>
              }
              name="hazard_type"
              rules={[{ required: true }]}
            >
              <Select options={hazardTypes} />
            </Form.Item>
            <Form.Item
              label={
                <>
                  <EnvironmentOutlined style={{ marginRight: 6 }} />
                  所在区域
                </>
              }
              name="area"
              rules={[{ required: true }]}
            >
              <Select options={areas} />
            </Form.Item>
          </div>

          <Form.Item
            label={
              <>
                <EnvironmentOutlined style={{ marginRight: 6 }} />
                具体位置
              </>
            }
            name="location"
            rules={[{ required: true, message: "请填写详细地址" }]}
          >
            <Input
              placeholder="例如：人民广场东侧 解放大道100号前"
              size="large"
            />
          </Form.Item>

          <Form.Item label="现场照片（至少1张）" required>
            <Upload {...uploadProps} maxCount={9}>
              <Button icon={<UploadOutlined />}>选择图片</Button>
            </Upload>
            <div style={{ marginTop: 8, fontSize: 12, color: "#9ca3af" }}>
              💡 建议拍摄清晰的整体场景图 + 隐患细节图，最多上传9张
            </div>
          </Form.Item>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px,1fr))",
              gap: 16,
            }}
          >
            <Form.Item
              label={
                <>
                  <UserOutlined style={{ marginRight: 6 }} />
                  您的称呼
                </>
              }
              name="reporter_name"
              rules={[{ required: true, message: "请填写称呼" }]}
            >
              <Input placeholder="例如：王阿姨" size="large" />
            </Form.Item>
            <Form.Item
              label={
                <>
                  <PhoneOutlined style={{ marginRight: 6 }} />
                  联系电话
                </>
              }
              name="reporter_phone"
              rules={[
                { required: true, message: "请填写联系电话" },
                { pattern: /^1[3-9]\d{9}$/, message: "请填写正确的手机号" },
              ]}
            >
              <Input placeholder="11位手机号，方便反馈处理结果" size="large" />
            </Form.Item>
          </div>

          <Form.Item style={{ marginTop: 16, marginBottom: 0 }}>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <Button
                size="large"
                onClick={() => navigate(-1)}
                style={{ minWidth: 120 }}
              >
                取消
              </Button>
              <Button
                type="primary"
                size="large"
                htmlType="submit"
                loading={submitting}
                style={{ minWidth: 160 }}
              >
                提交上报
              </Button>
            </div>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}

export default ReportPage;
