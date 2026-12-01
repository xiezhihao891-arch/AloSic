import { Capacitor, registerPlugin } from "@capacitor/core";

export interface AppFetchResult {
  ok: boolean;
  status: number;
  body: string;
}

interface NativeFetchResult {
  ok: boolean;
  status: number;
  body: string;
  aborted?: boolean;
  network?: boolean;
}

const AlosicHttp = registerPlugin<{
  fetch: (options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }) => Promise<NativeFetchResult>;
}>("AlosicHttp");

function throwIfNativeFailed(result: NativeFetchResult): AppFetchResult {
  if (result.aborted) {
    const error = new Error("请求超时，请稍后重试。");
    error.name = "AbortError";
    throw error;
  }
  if (result.network) {
    throw new Error(result.body || "network error");
  }
  return { ok: result.ok, status: result.status, body: result.body };
}

export async function appFetch(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {},
): Promise<AppFetchResult> {
  const timeoutMs = init.timeoutMs ?? 30_000;
  const method = init.method ?? "GET";
  const headers = init.headers ?? {};
  const native = typeof window !== "undefined" ? window.alosicNative : undefined;
  if (native?.fetch) {
    return throwIfNativeFailed(
      await native.fetch(url, {
        method,
        headers,
        body: init.body,
        timeoutMs,
      }),
    );
  }

  // Android WebView / CapacitorHttp cannot set SNI when connecting by IP.
  // The native OkHttp plugin resolves via Ali/Tencent DoH and keeps the
  // original hostname for TLS verification.
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android") {
    return throwIfNativeFailed(
      await AlosicHttp.fetch({
        url,
        method,
        headers,
        body: init.body,
        timeoutMs,
      }),
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers,
      body: init.body,
      signal: controller.signal,
    });
    return { ok: response.ok, status: response.status, body: await response.text() };
  } finally {
    clearTimeout(timer);
  }
}

export async function appFetchJson<T>(url: string, init?: Parameters<typeof appFetch>[1]): Promise<T> {
  const result = await appFetch(url, init);
  if (!result.ok) {
    throw new Error(`请求失败（${result.status}）`);
  }
  return JSON.parse(result.body) as T;
}

export async function appFetchLimited(
  url: string,
  init: Parameters<typeof appFetch>[1] = {},
): Promise<AppFetchResult> {
  const timeoutMs = init.timeoutMs ?? 8_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error("请求超时，请稍后重试。");
      error.name = "AbortError";
      reject(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([appFetch(url, { ...init, timeoutMs }), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function appFetchJsonLimited<T>(url: string, init?: Parameters<typeof appFetch>[1]): Promise<T> {
  const result = await appFetchLimited(url, init);
  if (!result.ok) {
    throw new Error(`请求失败（${result.status}）`);
  }
  return JSON.parse(result.body) as T;
}
