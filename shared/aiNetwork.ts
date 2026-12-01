import { dnsErrorMessage, isDnsFailure } from "./dnsResolve";

export function looksLikeOpenAI(baseUrl: string): boolean {
  return /openai\.com/i.test(baseUrl);
}

export function isTransientNetworkError(error: unknown): boolean {
  if (!error) return false;
  const err = error as { name?: string; message?: string };
  if (err.name === "AbortError") return false;
  if (isDnsFailure(error)) return true;
  const message = `${err.message ?? ""}`;
  return /software caused connection abort|failed to fetch|networkerror|network request failed|connection abort|connection reset|connection closed|econnreset|err_internet|load failed|broken pipe|cleartext|socket|ssl handshake|timed out|timeout/i.test(
    message,
  );
}

export function mapAiNetworkError(error: unknown, baseUrl: string): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const name = error instanceof Error ? error.name : "";
  if (name === "AbortError" || /请求超时/.test(message)) {
    return "模型请求超时，请稍后重试。";
  }
  if (isDnsFailure(error)) {
    return dnsErrorMessage(baseUrl, error);
  }
  if (looksLikeOpenAI(baseUrl) && (isTransientNetworkError(error) || /无法连接|connection|abort|reset|failed to fetch/i.test(message))) {
    return "无法连接模型服务。国内通常连不上 OpenAI，请在设置里改成 DeepSeek（https://api.deepseek.com ，模型 deepseek-flash）。";
  }
  if (isTransientNetworkError(error) || /software caused connection abort/i.test(message)) {
    return "无法连接模型服务，网络连接被中断。请检查网络后重试。";
  }
  if (/failed to fetch|networkerror|cors|load failed/i.test(message)) {
    return "无法连接模型服务。请检查 Base URL 与网络；若在浏览器里调试，请改用已安装的 AloSic 应用。";
  }
  return `无法连接模型服务：${message}`;
}

export async function runWithRetries<T>(
  fn: () => Promise<T>,
  options: { retries?: number; backoffMs?: number; isRetryable?: (error: unknown) => boolean } = {},
): Promise<T> {
  const retries = options.retries ?? 3;
  const backoffMs = options.backoffMs ?? 700;
  const isRetryable = options.isRetryable ?? isTransientNetworkError;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt >= retries || !isRetryable(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, backoffMs * (attempt + 1)));
    }
  }
  throw lastError;
}
