/** Official bootstrap IPs for mainland-reachable DoH hosts. Not API origin IPs. */
export const DOH_BOOTSTRAP: Record<string, string[]> = {
  "dns.alidns.com": ["223.5.5.5", "223.6.6.6"],
  "doh.pub": ["1.12.12.12", "120.53.53.53"],
};

export const DOH_ENDPOINTS = [
  { host: "dns.alidns.com", path: "/resolve" },
  { host: "doh.pub", path: "/resolve" },
] as const;

export function hostFromUrl(value: string): string {
  try {
    const trimmed = value.trim();
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    return url.hostname;
  } catch {
    return "";
  }
}

export function isIpv4Address(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

export function isIpv6Address(value: string): boolean {
  if (!value.includes(":")) return false;
  if (value.includes(".")) return false;
  return /^[0-9a-f:]+$/i.test(value);
}

function ipv4Bytes(value: string): number[] | null {
  if (!isIpv4Address(value)) return null;
  return value.split(".").map((part) => Number(part));
}

export function isUnusableResolvedAddress(ip: string): boolean {
  const v4 = ipv4Bytes(ip);
  if (v4) {
    const [a, b] = v4;
    if (a === 0) return true;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  if (!isIpv6Address(lower)) return true;
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true;
  if (lower.startsWith("ff")) return true;
  return false;
}

export function preferIpv4(addresses: string[]): string[] {
  const unique: string[] = [];
  for (const item of addresses) {
    const ip = item.trim();
    if (!ip || unique.includes(ip)) continue;
    unique.push(ip);
  }
  const v4 = unique.filter(isIpv4Address);
  const v6 = unique.filter(isIpv6Address);
  if (v4.length) return [...v4, ...v6];
  return v6;
}

export function mergeResolvedAddresses(system: string[], doh: string[]): string[] {
  const usableSystem = preferIpv4(system.filter((ip) => !isUnusableResolvedAddress(ip)));
  const usableDoh = preferIpv4(doh.filter((ip) => !isUnusableResolvedAddress(ip)));
  const bogonSystem = preferIpv4(system.filter(isUnusableResolvedAddress));
  const merged = preferIpv4([...usableSystem, ...usableDoh]);
  if (merged.length) return merged;
  return bogonSystem;
}

export interface DoHAnswer {
  name?: string;
  type?: number | string;
  TTL?: number;
  ttl?: number;
  data?: string;
}

export interface DoHResponse {
  Status?: number;
  Answer?: DoHAnswer[];
}

export function parseDoHJson(raw: unknown): { ips: string[]; ttlSec: number } {
  const data = (raw && typeof raw === "object" ? raw : {}) as DoHResponse;
  const answers = Array.isArray(data.Answer) ? data.Answer : [];
  const ips: string[] = [];
  let ttl = 300;
  for (const answer of answers) {
    const type = typeof answer.type === "string" ? answer.type.toUpperCase() : answer.type;
    const record = String(answer.data ?? "").trim().replace(/\.$/, "");
    const isA = type === 1 || type === "A";
    const isAAAA = type === 28 || type === "AAAA";
    if (!record) continue;
    if (isA && isIpv4Address(record)) {
      ips.push(record);
      const answerTtl = Number(answer.TTL ?? answer.ttl);
      if (Number.isFinite(answerTtl) && answerTtl > 0) ttl = Math.min(ttl, answerTtl);
    } else if (isAAAA && isIpv6Address(record)) {
      ips.push(record);
      const answerTtl = Number(answer.TTL ?? answer.ttl);
      if (Number.isFinite(answerTtl) && answerTtl > 0) ttl = Math.min(ttl, answerTtl);
    }
  }
  return { ips: preferIpv4(ips), ttlSec: Math.max(30, Math.min(300, ttl)) };
}

/**
 * Connecting by IP is only allowed when TLS still uses the real hostname
 * for SNI and certificate verification. Never disable verification.
 */
export function tlsConnectionTarget(hostname: string, ip: string): {
  connectIp: string;
  requestHost: string;
  sni: string;
  certificateHost: string;
  rejectUnauthorized: true;
} {
  if (!hostname || isIpv4Address(hostname) || isIpv6Address(hostname)) {
    throw new Error("TLS connections must use the original hostname for SNI.");
  }
  if (!ip) throw new Error("missing address");
  return {
    connectIp: ip,
    requestHost: hostname,
    sni: hostname,
    certificateHost: hostname,
    rejectUnauthorized: true,
  };
}

export function isDnsFailure(error: unknown): boolean {
  if (!error) return false;
  const err = error as { name?: string; message?: string; code?: string };
  const message = `${err.message ?? ""} ${err.name ?? ""} ${err.code ?? ""}`;
  return /unable to resolve host|unknownhostexception|no address associated with hostname|eai_again|enotfound|err_name_not_resolved|nodename nor servname|getaddrinfo|name not resolved|dns error|temporary failure in name resolution/i.test(
    message,
  );
}

export function dnsErrorMessage(baseUrl: string, error?: unknown): string {
  const host = hostFromUrl(baseUrl) || hostFromError(error) || "模型服务域名";
  return `当前网络解析不到 ${host}（DNS）。应用已尝试用阿里/腾讯 DNS 再连。若仍失败，请换网络或关闭可能污染 DNS 的代理/小众 Private DNS。`;
}

function hostFromError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const quoted = message.match(/unable to resolve host ["']([^"']+)["']/i);
  if (quoted?.[1]) return quoted[1];
  const host = message.match(/host[: ]+([\w.-]+)/i);
  return host?.[1] ?? "";
}
