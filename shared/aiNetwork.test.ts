import { describe, expect, it } from "vitest";
import { isTransientNetworkError, looksLikeOpenAI, mapAiNetworkError, runWithRetries } from "./aiNetwork.ts";
import { planHubResume } from "./learn.ts";

describe("mapAiNetworkError", () => {
  it("maps the Android connection-abort text to Chinese", () => {
    expect(mapAiNetworkError(new Error("Software caused connection abort"), "https://api.deepseek.com")).toBe(
      "无法连接模型服务，网络连接被中断。请检查网络后重试。",
    );
  });

  it("hints to switch off OpenAI when the base URL is openai.com", () => {
    const message = mapAiNetworkError(new Error("Software caused connection abort"), "https://api.openai.com/v1");
    expect(message).toMatch(/国内通常连不上 OpenAI/);
    expect(message).toMatch(/api\.deepseek\.com/);
    expect(message).toMatch(/deepseek-flash/);
    expect(message).not.toMatch(/Software caused connection abort/);
  });

  it("maps timeouts without leaking raw abort text", () => {
    const error = new Error("请求超时，请稍后重试。");
    error.name = "AbortError";
    expect(mapAiNetworkError(error, "https://api.deepseek.com")).toBe("模型请求超时，请稍后重试。");
  });
});

describe("isTransientNetworkError", () => {
  it("retries connection resets but not timeouts or HTTP 400s", () => {
    expect(isTransientNetworkError(new Error("Software caused connection abort"))).toBe(true);
    expect(isTransientNetworkError(new Error("Failed to fetch"))).toBe(true);
    expect(isTransientNetworkError(new Error("Connection reset"))).toBe(true);
    const timeout = new Error("请求超时，请稍后重试。");
    timeout.name = "AbortError";
    expect(isTransientNetworkError(timeout)).toBe(false);
    expect(isTransientNetworkError(new Error("模型服务返回 400：bad request"))).toBe(false);
  });
});

describe("runWithRetries", () => {
  it("retries transient failures and then succeeds", async () => {
    let count = 0;
    const value = await runWithRetries(
      async () => {
        count += 1;
        if (count < 3) throw new Error("Software caused connection abort");
        return "ok";
      },
      { retries: 2, backoffMs: 1 },
    );
    expect(value).toBe("ok");
    expect(count).toBe(3);
  });

  it("does not retry non-transient errors", async () => {
    let count = 0;
    await expect(
      runWithRetries(
        async () => {
          count += 1;
          throw new Error("模型服务返回 401：unauthorized");
        },
        { retries: 2, backoffMs: 1 },
      ),
    ).rejects.toThrow(/401/);
    expect(count).toBe(1);
  });
});

describe("planHubResume", () => {
  it("resumes a retrieving or building hub when no build is in flight", () => {
    expect(planHubResume({ status: "retrieving" }, false)).toBe("resume");
    expect(planHubResume({ status: "building" }, false)).toBe("resume");
  });

  it("does not start a second build while one is in flight", () => {
    expect(planHubResume({ status: "building" }, true)).toBe("idle");
    expect(planHubResume({ status: "retrieving" }, true)).toBe("idle");
  });

  it("offers retry after an error and stays idle when ready", () => {
    expect(planHubResume({ status: "error" }, false)).toBe("retry");
    expect(planHubResume({ status: "ready" }, false)).toBe("idle");
  });
});

describe("looksLikeOpenAI", () => {
  it("detects official OpenAI hosts only", () => {
    expect(looksLikeOpenAI("https://api.openai.com")).toBe(true);
    expect(looksLikeOpenAI("https://api.deepseek.com")).toBe(false);
  });
});
