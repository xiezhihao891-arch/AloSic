export { api, ApiError } from "./core/clientApi";
export type { SettingsPublic } from "@shared/types";

export function formatTime(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function typeLabel(type: string) {
  const map: Record<string, string> = {
    single: "单选",
    multiple: "多选",
    fill: "填空",
    short: "简答",
    essay: "作文",
    listening: "听力",
  };
  return map[type] ?? type;
}
