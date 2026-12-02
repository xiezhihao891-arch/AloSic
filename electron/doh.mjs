import dns from "node:dns/promises";
import https from "node:https";
import http from "node:http";

const BOOTSTRAP = {
  "dns.alidns.com": ["223.5.5.5", "223.6.6.6"],
  "doh.pub": ["1.12.12.12", "120.53.53.53"],
};

const DOH_ENDPOINTS = [
  { hostname: "dns.alidns.com", path: "/resolve" },
  { hostname: "doh.pub", path: "/resolve" },
];

const cache = new Map();

function isIpv4Address(value) {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
}

function isIpv6Address(value) {
  return value.includes(":") && !value.includes(".") && /^[0-9a-f:]+$/i.test(value);
}

function isUnusableResolvedAddress(ip) {
  if (isIpv4Address(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    return a >= 224;
  }
  const lower = ip.toLowerCase();
  if (!isIpv6Address(lower)) return true;
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true;
  return lower.startsWith("ff");
}

function preferIpv4(addresses) {
  const unique = [];
  for (const item of addresses) {
    const ip = item.trim();
    if (!ip || unique.includes(ip)) continue;
    unique.push(ip);
  }
  const v4 = unique.filter(isIpv4Address);
  const v6 = unique.filter(isIpv6Address);
  return v4.length ? [...v4, ...v6] : v6;
}

export function mergeResolvedAddresses(system, doh) {
  const usableSystem = preferIpv4(system.filter((ip) => !isUnusableResolvedAddress(ip)));
  const usableDoh = preferIpv4(doh.filter((ip) => !isUnusableResolvedAddress(ip)));
  const merged = preferIpv4([...usableSystem, ...usableDoh]);
  if (merged.length) return merged;
  return preferIpv4(system.filter(isUnusableResolvedAddress));
}

function parseDoHJson(raw) {
  const answers = Array.isArray(raw?.Answer) ? raw.Answer : [];
  const ips = [];
  let ttl = 300;
  for (const answer of answers) {
    const type = typeof answer.type === "string" ? answer.type.toUpperCase() : answer.type;
    const record = String(answer.data ?? "").trim().replace(/\.$/, "");
    if ((type === 1 || type === "A") && isIpv4Address(record)) {
      ips.push(record);
      const answerTtl = Number(answer.TTL ?? answer.ttl);
      if (Number.isFinite(answerTtl) && answerTtl > 0) ttl = Math.min(ttl, answerTtl);
    } else if ((type === 28 || type === "AAAA") && isIpv6Address(record)) {
      ips.push(record);
      const answerTtl = Number(answer.TTL ?? answer.ttl);
      if (Number.isFinite(answerTtl) && answerTtl > 0) ttl = Math.min(ttl, answerTtl);
    }
  }
  return { ips: preferIpv4(ips), ttlSec: Math.max(30, Math.min(300, ttl)) };
}

function lookupFunction(ip) {
  const family = ip.includes(":") ? 6 : 4;
  return (hostname, options, callback) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "function" ? {} : options || {};
    if (opts.all) {
      cb(null, [{ address: ip, family }]);
      return;
    }
    cb(null, ip, family);
  };
}

function requestJson(hostname, path, query, timeoutMs = 4000) {
  const bootstrap = BOOTSTRAP[hostname] || [];
  const ip = bootstrap[0];
  if (!ip) return Promise.reject(new Error(`no bootstrap for ${hostname}`));
  const url = `https://${hostname}${path}?${query}`;
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        hostname,
        servername: hostname,
        lookup: lookupFunction(ip),
        rejectUnauthorized: true,
        headers: { Accept: "application/dns-json", "User-Agent": "AloSic/0.4.5" },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
          } catch (error) {
            reject(error);
          }
        });
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error("DoH timeout"));
    });
    req.on("error", reject);
    req.end();
  });
}

async function systemAddresses(hostname) {
  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    return records.map((row) => row.address);
  } catch {
    return [];
  }
}

async function dohAddresses(hostname) {
  const lists = await Promise.all(
    DOH_ENDPOINTS.map(async (endpoint) => {
      try {
        const json = await requestJson(endpoint.hostname, endpoint.path, `name=${encodeURIComponent(hostname)}&type=A`);
        return parseDoHJson(json);
      } catch {
        return { ips: [], ttlSec: 60 };
      }
    }),
  );
  const ips = lists.flatMap((item) => item.ips);
  const ttlSec = Math.min(300, ...lists.map((item) => item.ttlSec || 300));
  return { ips, ttlSec };
}

export async function resolveHostname(hostname) {
  if (isIpv4Address(hostname) || isIpv6Address(hostname)) return [hostname];
  const boot = BOOTSTRAP[hostname.toLowerCase()];
  if (boot) return boot;
  const now = Date.now();
  const hit = cache.get(hostname.toLowerCase());
  if (hit && hit.expiresAt > now && hit.ips.length) return hit.ips;
  const [system, doh] = await Promise.all([systemAddresses(hostname), dohAddresses(hostname)]);
  const ips = mergeResolvedAddresses(system, doh.ips || []);
  if (ips.length) {
    cache.set(hostname.toLowerCase(), { ips, expiresAt: now + Math.max(30_000, Math.min(300_000, (doh.ttlSec || 60) * 1000)) });
  }
  return ips;
}

function isRetryableConnectError(error) {
  const message = `${error?.code ?? ""} ${error?.message ?? ""}`;
  return /econnreset|etimedout|ehostunreach|enetunreach|econnrefused|epipe|socket|timeout|timed out|aborted|eai_again|enotfound/i.test(
    message,
  );
}

export function nativeRequest(urlString, { method = "GET", headers = {}, body, timeoutMs = 30_000 } = {}) {
  const parsed = new URL(urlString);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return Promise.reject(new Error("only http(s) is allowed"));
  }
  return (async () => {
    const ips = await resolveHostname(parsed.hostname);
    if (!ips.length) {
      const error = new Error(`Unable to resolve host "${parsed.hostname}": No address associated with hostname`);
      error.code = "ENOTFOUND";
      throw error;
    }
    let lastError;
    for (const ip of ips) {
      try {
        return await new Promise((resolve, reject) => {
          const lib = parsed.protocol === "https:" ? https : http;
          const requestOptions = {
            protocol: parsed.protocol,
            hostname: parsed.hostname,
            port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
            path: `${parsed.pathname}${parsed.search}`,
            method,
            headers,
            lookup: lookupFunction(ip),
            servername: parsed.hostname,
            rejectUnauthorized: true,
          };
          const req = lib.request(requestOptions, (res) => {
            const chunks = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", () => {
              resolve({
                ok: res.statusCode >= 200 && res.statusCode < 300,
                status: res.statusCode || 0,
                body: Buffer.concat(chunks).toString("utf8"),
              });
            });
          });
          req.setTimeout(timeoutMs, () => {
            req.destroy();
            const error = new Error("请求超时，请稍后重试。");
            error.name = "AbortError";
            reject(error);
          });
          req.on("error", reject);
          if (typeof body === "string") req.write(body);
          req.end();
        });
      } catch (error) {
        lastError = error;
        if (error?.name === "AbortError") throw error;
        if (!isRetryableConnectError(error)) throw error;
      }
    }
    throw lastError;
  })();
}
