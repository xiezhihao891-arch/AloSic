/// <reference types="vite/client" />

interface AlosicNativeFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

interface AlosicNativeFetchResult {
  ok: boolean;
  status: number;
  body: string;
  aborted?: boolean;
  network?: boolean;
}

interface AlosicNative {
  platform: string;
  fetch: (url: string, init?: AlosicNativeFetchInit) => Promise<AlosicNativeFetchResult>;
}

interface Window {
  alosicNative?: AlosicNative;
}
