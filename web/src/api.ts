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
