import { getSettingsPublic, providers, updateSettings, type SettingsRecord } from "./core/ai";
import type { SettingsPublic } from "@shared/types";

export type { SettingsPublic };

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

export const api = {
  providers: async () => ({ providers: providers() }),
  settings: async () => getSettingsPublic(),
  saveSettings: async (patch: Partial<SettingsRecord>) => updateSettings(patch),
};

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
