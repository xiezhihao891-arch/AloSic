import { PROVIDERS, type ProviderPreset, type SettingsPublic } from "@shared/types";
import { idbGet, idbSet } from "./idb";

export interface SettingsRecord {
  preset: ProviderPreset;
  baseUrl: string;
  model: string;
  apiKey: string;
}

const emptySettings = (): SettingsRecord => ({
  preset: "deepseek",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-chat",
  apiKey: "",
});

export class AiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiConfigError";
  }
}

export class AiRequestError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "AiRequestError";
    this.status = status;
  }
}

export async function getSettingsRecord(): Promise<SettingsRecord> {
  const saved = await idbGet<SettingsRecord>("kv", "settings");
  return { ...emptySettings(), ...(saved ?? {}) };
}

export function toPublicSettings(s: SettingsRecord): SettingsPublic {
  const key = s.apiKey ?? "";
  return {
    preset: s.preset,
    baseUrl: s.baseUrl,
    model: s.model,
    hasKey: key.length > 0,
    keyHint: key ? `已保存 · 末四位 ${key.slice(-4)}` : "未填写",
  };
}

export async function getSettingsPublic(): Promise<SettingsPublic> {
  return toPublicSettings(await getSettingsRecord());
}

export async function updateSettings(patch: Partial<SettingsRecord>): Promise<SettingsPublic> {
  const current = await getSettingsRecord();
  const next = { ...current };
  if (patch.preset) next.preset = patch.preset;
  if (typeof patch.baseUrl === "string") next.baseUrl = patch.baseUrl.trim().replace(/\/+$/, "");
  if (typeof patch.model === "string") next.model = patch.model.trim();
  if (typeof patch.apiKey === "string" && patch.apiKey.trim()) next.apiKey = patch.apiKey.trim();
  await idbSet("kv", next, "settings");
  return toPublicSettings(next);
}

export function providers() {
  return PROVIDERS;
}

function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) throw new AiConfigError("请先在设置中填写 Base URL。");
  if (trimmed.endsWith("/v1")) return trimmed;
  return `${trimmed}/v1`;
}

export async function requireAiConfig(): Promise<{ baseUrl: string; apiKey: string; model: string }> {
  const settings = await getSettingsRecord();
  if (!settings.apiKey) {
    throw new AiConfigError("请先在「设置」中填写你自己的 API 密钥。密钥只保存在本机，不会上传或写入安装包。");
  }
  if (!settings.model.trim()) throw new AiConfigError("请先在设置中填写模型名称。");
  return {
    baseUrl: normalizeBaseUrl(settings.baseUrl || "https://api.deepseek.com"),
    apiKey: settings.apiKey,
    model: settings.model.trim(),
  };
}

export type ChatContent =
  | string
  | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: ChatContent;
}


interface PlatformFetchResult {
  ok: boolean;
  status: number;
  body: string;
}

/**
 * In the packaged desktop app, API calls go through the main process so
 * model providers are not subject to browser CORS. The Android and browser
 * builds keep using window.fetch (CapacitorHttp is enabled on device).
 */
async function platformFetch(
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
  timeoutMs: number,
): Promise<PlatformFetchResult> {
  const native = typeof window !== "undefined" ? window.alosicNative : undefined;
  if (native?.fetch) {
    const result = await native.fetch(url, { ...init, timeoutMs });
    if (result.aborted) {
      const error = new Error("模型请求超时，请稍后重试。");
      error.name = "AbortError";
      throw error;
    }
    if (result.network) {
      throw new Error(result.body || "network error");
    }
    return { ok: result.ok, status: result.status, body: result.body };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return { ok: response.ok, status: response.status, body: await response.text() };
  } finally {
    clearTimeout(timer);
  }
}

export async function chatCompletions(
  messages: ChatMessage[],
  options: { temperature?: number; timeoutMs?: number } = {},
): Promise<string> {
  const { baseUrl, apiKey, model } = await requireAiConfig();
  const url = `${baseUrl}/chat/completions`;
  const timeoutMs = options.timeoutMs ?? 120_000;
  const requestInit = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: options.temperature ?? 0.2,
      messages,
    }),
  };
  let response: { ok: boolean; status: number };
  let raw: string;
  try {
    const result = await platformFetch(url, requestInit, timeoutMs);
    response = result;
    raw = result.body;
  } catch (error) {
    if ((error as Error).name === "AbortError") {
      throw new AiRequestError("模型请求超时，请稍后重试。", 504);
    }
    const message = (error as Error).message || String(error);
    if (/failed to fetch|networkerror|cors|load failed/i.test(message)) {
      throw new AiRequestError(
        "无法连接模型服务。若你在浏览器里调试，部分服务商不允许网页跨域访问，请改用已安装的 AloSic 应用（应用内走系统网络，不受浏览器跨域限制）。也请检查 Base URL 与网络。",
        502,
      );
    }
    throw new AiRequestError(`无法连接模型服务：${message}`, 502);
  }

  if (!response.ok) {
    let detail = raw.slice(0, 400);
    try {
      const json = JSON.parse(raw) as { error?: { message?: string } };
      if (json.error?.message) detail = json.error.message;
    } catch {
      /* keep */
    }
    throw new AiRequestError(`模型服务返回 ${response.status}：${detail}`, response.status);
  }
  let data: { choices?: { message?: { content?: string | Array<{ text?: string }> } }[] };
  try {
    data = JSON.parse(raw) as typeof data;
  } catch {
    throw new AiRequestError("模型服务返回了无法解析的内容。", 502);
  }
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) return content.map((part) => part.text ?? "").join("").trim();
  throw new AiRequestError("模型没有返回文本。", 502);
}

export function parseJsonFromModel<T>(text: string): T {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1]!.trim() : trimmed;
  const start = candidate.search(/[\[{]/);
  const body = start >= 0 ? candidate.slice(start) : candidate;
  return JSON.parse(body) as T;
}
