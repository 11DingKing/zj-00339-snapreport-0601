import dayjs from "dayjs";

export function formatTime(t?: string) {
  if (!t) return "-";
  return dayjs(t).format("YYYY-MM-DD HH:mm");
}

export function parsePhotos(str?: string): string[] {
  if (!str) return [];
  try {
    const arr = JSON.parse(str);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export const ROLE_LABEL: Record<string, string> = {
  citizen: "市民",
  staff: "工作人员",
  handler: "处置人员",
};
