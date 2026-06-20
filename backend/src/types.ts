export const PRIORITY = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
} as const;

export const PRIORITY_LABEL: Record<string, string> = {
  high: "紧急",
  medium: "一般",
  low: "低优先",
};

export const PRIORITY_COLOR: Record<string, string> = {
  high: "red",
  medium: "orange",
  low: "default",
};

export const HAZARD_TYPE_PRIORITY: Record<string, string> = {
  damage: "high",
  blocked: "high",
  water_pooling: "medium",
  worn_marking: "low",
  other: "low",
};

export const STATUS = {
  PENDING_ASSIGN: "pending_assign",
  PROCESSING: "processing",
  PENDING_VERIFY: "pending_verify",
  CLOSED: "closed",
  REJECTED: "rejected",
  MERGED: "merged",
} as const;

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
  processing: "blue",
  pending_verify: "purple",
  closed: "green",
  rejected: "red",
  merged: "default",
};

export const HAZARD_TYPES = [
  { value: "water_pooling", label: "积水打滑" },
  { value: "worn_marking", label: "标线磨损" },
  { value: "damage", label: "路面损坏" },
  { value: "blocked", label: "占道堵塞" },
  { value: "other", label: "其他隐患" },
];

export const AREAS = [
  { value: "downtown", label: "市中心区" },
  { value: "east_district", label: "东城区" },
  { value: "west_district", label: "西城区" },
  { value: "south_district", label: "南城区" },
  { value: "north_district", label: "北城区" },
  { value: "new_district", label: "新城区" },
];

export type StatusType = (typeof STATUS)[keyof typeof STATUS];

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
  status: StatusType | string;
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
}

export interface UrgeRecord {
  id?: number;
  incident_id: string;
  reporter_phone: string;
  note?: string;
  created_at: string;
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
