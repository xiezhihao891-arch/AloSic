import { describe, expect, it } from "vitest";
import { isTransientNetworkError, mapAiNetworkError, runWithRetries } from "./aiNetwork.ts";
import {
  dnsErrorMessage,
  isDnsFailure,
  isUnusableResolvedAddress,
  mergeResolvedAddresses,
  parseDoHJson,
  preferIpv4,
  tlsConnectionTarget,
} from "./dnsResolve.ts";

describe("DNS failure mapping", () => {
  it("treats the Android UnknownHost message as a DNS failure", () => {
    const error = new Error('Unable to resolve host "api.deepseek.com": No address associated with hostname');
    expect(isDnsFailure(error)).toBe(true);
    expect(isTransientNetworkError(error)).toBe(true);
    const message = mapAiNetworkError(error, "https://api.deepseek.com");
    expect(message).toBe(
      "当前网络解析不到 api.deepseek.com（DNS）。应用已尝试用阿里/腾讯 DNS 再连。若仍失败，请换网络或关闭可能污染 DNS 的代理/小众 Private DNS。",
    );
    expect(message).not.toMatch(/Unable to resolve host|UnknownHost|No address associated/i);
  });

  it("treats EAI_AGAIN and UnknownHostException as retryable DNS errors", () => {
    expect(isDnsFailure(new Error("getaddrinfo EAI_AGAIN api.deepseek.com"))).toBe(true);
    expect(isDnsFailure(Object.assign(new Error("getaddrinfo failed"), { code: "ENOTFOUND" }))).toBe(true);
    expect(isDnsFailure(new Error("java.net.UnknownHostException"))).toBe(true);
    expect(isTransientNetworkError(new Error("getaddrinfo EAI_AGAIN api.deepseek.com"))).toBe(true);
  });
});

describe("parseDoHJson", () => {
  it("follows a CNAME and keeps IPv4 A records", () => {
    const parsed = parseDoHJson({
      Status: 0,
      Answer: [
        { name: "api.deepseek.com.", TTL: 600, type: 5, data: "d3bbv8sr76az5s.cloudfront.net." },
        { name: "d3bbv8sr76az5s.cloudfront.net.", TTL: 60, type: 1, data: "3.173.21.63" },
      ],
    });
    expect(parsed.ips).toEqual(["3.173.21.63"]);
    expect(parsed.ttlSec).toBe(60);
  });

  it("prefers A records over AAAA when both exist", () => {
    expect(
      preferIpv4(
        parseDoHJson({
          Answer: [
            { type: 28, data: "2606:4700:10::6800:0", TTL: 120 },
            { type: 1, data: "1.2.3.4", TTL: 120 },
          ],
        }).ips,
      )[0],
    ).toBe("1.2.3.4");
  });
});

describe("mergeResolvedAddresses", () => {
  it("uses alternate DoH addresses when system DNS is empty", () => {
    expect(mergeResolvedAddresses([], ["3.173.21.63"])).toEqual(["3.173.21.63"]);
  });

  it("skips fake-ip / bogon system answers when DoH has a public A record", () => {
    expect(isUnusableResolvedAddress("198.18.0.1")).toBe(true);
    expect(mergeResolvedAddresses(["198.18.0.1"], ["3.173.21.63"])).toEqual(["3.173.21.63"]);
  });

  it("keeps public system addresses and appends extra DoH IPs", () => {
    expect(mergeResolvedAddresses(["1.1.1.1"], ["1.1.1.1", "2.2.2.2"])).toEqual(["1.1.1.1", "2.2.2.2"]);
  });
});

describe("retry uses alternate resolve, not only the failed system lookup", () => {
  it("retries a DNS failure with DoH addresses", async () => {
    const lookups = [
      { system: [] as string[], doh: [] as string[] },
      { system: [] as string[], doh: ["3.173.21.63"] },
    ];
    let attempt = 0;
    const used: string[][] = [];
    const result = await runWithRetries(
      async () => {
        const round = lookups[attempt] ?? lookups[lookups.length - 1]!;
        attempt += 1;
        const ips = mergeResolvedAddresses(round.system, round.doh);
        used.push(ips);
        if (!ips.length) throw new Error('Unable to resolve host "api.deepseek.com": No address associated with hostname');
        return ips;
      },
      { retries: 2, backoffMs: 1, isRetryable: isTransientNetworkError },
    );
    expect(attempt).toBe(2);
    expect(used[0]).toEqual([]);
    expect(result).toEqual(["3.173.21.63"]);
  });
});

describe("TLS / SNI policy", () => {
  it("requires the real hostname for SNI and certificate verification when connecting by IP", () => {
    const target = tlsConnectionTarget("api.deepseek.com", "3.173.21.63");
    expect(target.connectIp).toBe("3.173.21.63");
    expect(target.requestHost).toBe("api.deepseek.com");
    expect(target.sni).toBe("api.deepseek.com");
    expect(target.certificateHost).toBe("api.deepseek.com");
    expect(target.rejectUnauthorized).toBe(true);
    expect(() => tlsConnectionTarget("3.173.21.63", "3.173.21.63")).toThrow(/SNI/);
  });

  it("does not expose a way to disable TLS verification", () => {
    const target = tlsConnectionTarget("api.deepseek.com", "3.173.21.63");
    expect(Object.keys(target)).not.toContain("insecure");
    expect(dnsErrorMessage("https://api.deepseek.com/v1")).toMatch(/api\.deepseek\.com/);
  });
});
