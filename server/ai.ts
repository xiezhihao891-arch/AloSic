import { getSettingsPrivate } from "./store.ts";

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

function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) throw new AiConfigError("请先在设置中填写 Base URL。");
  if (trimmed.endsWith("/v1")) return trimmed;
  // DeepSeek official root is https://api.deepseek.com (chat at /v1/chat/completions)
  return `${trimmed}/v1`;
}

export function requireAiConfig(): { baseUrl: string; apiKey: string; model: string } {
  const settings = getSettingsPrivate();
  if (!settings.apiKey) {
    throw new AiConfigError("请先在「设置」中填写你自己的 API 密钥。密钥只保存在本机数据目录，不会写入项目文件。");
  }
  if (!settings.model.trim()) {
    throw new AiConfigError("请先在设置中填写模型名称。");
  }
  return {
    baseUrl: normalizeBaseUrl(settings.baseUrl || "https://api.deepseek.com"),
    apiKey: settings.apiKey,
    model: settings.model.trim(),
  };
}

export type ChatContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: ChatContent;
}

export async function chatCompletions(
  messages: ChatMessage[],
  options: { temperature?: number; timeoutMs?: number } = {},
): Promise<string> {
  const { baseUrl, apiKey, model } = requireAiConfig();
  const url = `${baseUrl}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 120_000);
  let response: Response;
  try {
    response = await fetch(url, {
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
      signal: controller.signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") {
      throw new AiRequestError("模型请求超时，请稍后重试。", 504);
    }
    throw new AiRequestError(`无法连接模型服务：${(error as Error).message}`, 502);
  } finally {
    clearTimeout(timer);
  }

  const raw = await response.text();
  if (!response.ok) {
    let detail = raw.slice(0, 400);
    try {
      const json = JSON.parse(raw) as { error?: { message?: string } };
      if (json.error?.message) detail = json.error.message;
    } catch {
      /* keep slice */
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
  if (Array.isArray(content)) {
    return content.map((part) => part.text ?? "").join("").trim();
  }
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
