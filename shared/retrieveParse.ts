import type { SourceRef } from "./learn.ts";

export type SourceProvider = SourceRef["provider"];

export const SOURCE_PROVIDER_LABEL: Record<SourceProvider, string> = {
  baidu_baike: "百度百科",
  youdao: "有道词典",
  wikipedia: "维基百科",
  wikidata: "Wikidata",
};

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function toHttps(url: string): string {
  if (url.startsWith("http://")) return `https://${url.slice("http://".length)}`;
  return url;
}

export function baiduLemmaUrl(title: string, newLemmaId?: unknown): string | null {
  const name = title.trim();
  if (!name) return null;
  if (typeof newLemmaId === "number" || (typeof newLemmaId === "string" && /^\d+$/.test(newLemmaId))) {
    return `https://baike.baidu.com/item/${encodeURIComponent(name)}/${newLemmaId}`;
  }
  return `https://baike.baidu.com/item/${encodeURIComponent(name)}`;
}

export function parseBaiduLemmaCard(raw: unknown): SourceRef | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  if (data.errno != null && Number(data.errno) !== 0) return null;
  const title = asText(data.title) || asText(data.key);
  const snippet = asText(data.abstract) || asText(data.desc);
  if (!title || !snippet) return null;
  const constructed = baiduLemmaUrl(title, data.newLemmaId);
  const given = asText(data.wapUrl) || asText(data.url) || asText(data.totalUrl);
  const url = constructed || (given ? toHttps(given) : "");
  if (!url.startsWith("https://baike.baidu.com/")) return null;
  return {
    title,
    url,
    snippet: snippet.slice(0, 3500),
    lang: "zh",
    provider: "baidu_baike",
  };
}

function collectYoudaoDefs(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  const data = raw as Record<string, unknown>;
  const defs: string[] = [];
  const newhh = data.newhh as { dataList?: Array<{ sense?: Array<{ def?: string[] }>; word?: string }> } | undefined;
  for (const row of newhh?.dataList ?? []) {
    for (const sense of row.sense ?? []) {
      for (const item of sense.def ?? []) {
        const text = asText(item);
        if (text) defs.push(text);
      }
    }
  }
  return defs;
}

export function parseYoudaoJson(raw: unknown, query: string): SourceRef | null {
  const topic = query.trim();
  if (!topic) return null;
  const defs = collectYoudaoDefs(raw);
  if (!defs.length) return null;
  return {
    title: `${topic}（有道词典）`,
    url: `https://www.youdao.com/result?word=${encodeURIComponent(topic)}&lang=zh-zh`,
    snippet: defs.join("；").slice(0, 2000),
    lang: "zh",
    provider: "youdao",
  };
}

export function isTimeoutLike(error: unknown): boolean {
  if (!error) return false;
  const err = error as { name?: string; message?: string };
  return err.name === "AbortError" || /超时|timeout|aborted|network error/i.test(err.message ?? "");
}

export function buildRetrievalNote(sources: SourceRef[], failures: string[]): string | undefined {
  const wikiFailed = failures.some((item) => /wikipedia|wikidata|维基/i.test(item));
  const timedOut = failures.some((item) => /超时|无法访问|timeout/i.test(item));
  if (sources.length === 0) {
    if (timedOut || wikiFailed) {
      return "公开资料源当前都无法访问。查询已在短时间内结束，没有长时间等待。已改用模型本身的知识整理学习路径。下列内容没有外部出处，请审慎对待。";
    }
    return "未能检索到可用的公开资料，已改用模型本身的知识整理学习路径。下列内容没有外部出处，请审慎对待。";
  }
  const usedLabels = [...new Set(sources.map((item) => SOURCE_PROVIDER_LABEL[item.provider]))].join("、");
  if (wikiFailed && timedOut) {
    return `维基百科、Wikidata 当前无法访问（在部分中国大陆网络上较常见），已跳过且未编造这些出处。已使用可访问的来源：${usedLabels}。`;
  }
  if (failures.length) {
    return `已检索到 ${sources.length} 条公开资料（${usedLabels}），但有部分来源未能打开。未打开的来源不会编造为引用。`;
  }
  return undefined;
}
