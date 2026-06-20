export const PRIORITY_LABEL: Record<string, string> = {
  high: "紧急",
  medium: "一般",
  low: "低优先",
};

export const PRIORITY_COLOR: Record<string, string> = {
  high: "error",
  medium: "warning",
  low: "default",
};

export const STATUS_LABEL: Record<string, string> = {
  pending_assign: "待派单",
  processing: "处置中",
  pending_verify: "待核实",
  closed: "已办结",
  rejected: "已驳回",
  merged: "已合并",
};

export const STATUS_COLOR: Record<string, string> = {
  pending_assign: "orange",
  processing: "processing",
  pending_verify: "purple",
  closed: "success",
  rejected: "error",
  merged: "default",
};

export const HAZARD_TYPE_LABEL: Record<string, string> = {
  water_pooling: "积水打滑",
  worn_marking: "标线磨损",
  damage: "路面损坏",
  blocked: "占道堵塞",
  other: "其他隐患",
};

export const AREA_LABEL: Record<string, string> = {
  downtown: "市中心区",
  east_district: "东城区",
  west_district: "西城区",
  south_district: "南城区",
  north_district: "北城区",
  new_district: "新城区",
};

export interface Incident {
  id: string;
  title: string;
  description: string;
  hazard_type: string;
  area: string;
  location: string;
  latitude?: number;
  longitude?: number;
  reporter_name: string;
  reporter_phone: string;
  status: string;
  priority: string;
  photos?: string;
  handler_id?: string;
  handler_name?: string;
  verify_result?: string;
  rectification_photos?: string;
  rectification_note?: string;
  rating?: number;
  rating_comment?: string;
  merged_into?: string;
  urge_count: number;
  last_urged_at?: string;
  created_at: string;
  updated_at: string;
  assigned_at?: string;
  verified_at?: string;
  closed_at?: string;
  logs?: StatusLog[];
}

export interface UrgeRecord {
  id?: number;
  incident_id: string;
  reporter_phone: string;
  note?: string;
  created_at: string;
}

export interface HeatmapPoint {
  area: string;
  hazard_type?: string;
  total: number;
  closed: number;
  active: number;
  close_rate: number;
  avg_lat?: number;
  avg_lng?: number;
}

export interface AreaDetail {
  summary: {
    total: number;
    pending_assign: number;
    processing: number;
    pending_verify: number;
    closed: number;
    rejected: number;
    close_rate: number;
  };
  by_type: Array<{
    hazard_type: string;
    total: number;
    closed: number;
    active: number;
    close_rate: number;
  }>;
  list: Incident[];
}

export interface StatusLog {
  id?: number;
  incident_id: string;
  from_status?: string;
  to_status: string;
  operator: string;
  operator_role: string;
  note?: string;
  created_at: string;
}

export interface Handler {
  id: string;
  name: string;
  phone?: string;
  department?: string;
  responsible_areas?: string;
  created_at: string;
}

export interface DictItem {
  value: string;
  label: string;
}
