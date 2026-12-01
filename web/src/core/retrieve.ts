import type { SourceRef } from "@shared/learn";
import { appFetchJson } from "./http";

const UA = "AloSic/0.4.0 (https://github.com/xiezhihao891-arch/AloSic; exploratory learning app)";
const headers = { Accept: "application/json", "User-Agent": UA };

function hasHan(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

interface WikiSearch {
  query?: { search?: Array<{ title: string; snippet?: string; pageid?: number }> };
}

interface WikiExtract {
  query?: {
    pages?: Record<
      string,
      { title?: string; extract?: string; missing?: boolean; fullurl?: string; canonicalurl?: string }
    >;
  };
}

interface WikidataSearch {
  search?: Array<{ label?: string; description?: string; concepturi?: string; id?: string }>;
}

async function searchWiki(lang: "zh" | "en", topic: string, limit = 5): Promise<Array<{ title: string; snippet: string }>> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&srlimit=${limit}&srprop=snippet&format=json&origin=*`;
  const data = await appFetchJson<WikiSearch>(url, { headers, timeoutMs: 20_000 });
  return (data.query?.search ?? [])
    .map((row) => ({
      title: row.title,
      snippet: (row.snippet ?? "").replace(/<[^>]+>/g, "").trim(),
    }))
    .filter((row) => row.title);
}

async function extractWiki(lang: "zh" | "en", title: string): Promise<SourceRef | null> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|info&exintro=0&explaintext=1&exchars=3500&inprop=url&redirects=1&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const data = await appFetchJson<WikiExtract>(url, { headers, timeoutMs: 20_000 });
  const page = Object.values(data.query?.pages ?? {})[0];
  if (!page || page.missing || !page.extract?.trim()) return null;
  const pageUrl = page.canonicalurl || page.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title || title)}`;
  return {
    title: page.title || title,
    url: pageUrl,
    snippet: page.extract.trim(),
    lang,
    provider: "wikipedia",
  };
}

async function searchWikidata(topic: string, language: "zh" | "en"): Promise<SourceRef[]> {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(topic)}&language=${language}&uselang=${language}&type=item&limit=4&format=json&origin=*`;
  const data = await appFetchJson<WikidataSearch>(url, { headers, timeoutMs: 20_000 });
  return (data.search ?? [])
    .map((row) => {
      const title = row.label?.trim();
      const id = row.id;
      const page = row.concepturi || (id ? `https://www.wikidata.org/wiki/${id}` : "");
      const snippet = row.description?.trim();
      if (!title || !page || !snippet) return null;
      return {
        title: `${title}${id ? `（${id}）` : ""}`,
        url: page,
        snippet,
        lang: language,
        provider: "wikidata" as const,
      };
    })
    .filter((row): row is SourceRef => row !== null);
}

export interface RetrievalResult {
  sources: SourceRef[];
  note?: string;
  tried: string[];
  failures: string[];
}

export async function retrieveTopic(topic: string): Promise<RetrievalResult> {
  const trimmed = topic.trim();
  const langs: Array<"zh" | "en"> = hasHan(trimmed) ? ["zh", "en"] : ["en", "zh"];
  const tried: string[] = [];
  const failures: string[] = [];
  const sources: SourceRef[] = [];
  const seen = new Set<string>();

  const push = (item: SourceRef | null) => {
    if (!item || seen.has(item.url)) return;
    seen.add(item.url);
    sources.push(item);
  };

  for (const lang of langs) {
    tried.push(`wikipedia:${lang}`);
    try {
      const hits = await searchWiki(lang, trimmed, 4);
      for (const hit of hits.slice(0, 3)) {
        try {
          push(await extractWiki(lang, hit.title));
        } catch (error) {
          failures.push(`${lang} Wikipedia 条目「${hit.title}」：${(error as Error).message}`);
        }
        if (sources.length >= 6) break;
      }
    } catch (error) {
      failures.push(`${lang} Wikipedia 检索失败：${(error as Error).message}`);
    }
    if (sources.length >= 6) break;
  }

  tried.push("wikidata");
  try {
    const wdLang = hasHan(trimmed) ? "zh" : "en";
    for (const item of await searchWikidata(trimmed, wdLang)) push(item);
  } catch (error) {
    failures.push(`Wikidata 检索失败：${(error as Error).message}`);
  }

  let note: string | undefined;
  if (sources.length === 0) {
    note = "未能从维基百科、Wikidata 等公开来源检索到可用资料，已改用模型本身的知识整理学习路径。下列内容没有外部出处，请审慎对待。";
  } else if (failures.length) {
    note = `已检索到 ${sources.length} 条公开资料，但有部分来源未能打开。未打开的来源不会编造为引用。`;
  }

  return { sources, note, tried, failures };
}

export function sourcesToPrompt(sources: SourceRef[], maxChars = 9000): string {
  if (!sources.length) return "（没有检索到可引用的公开资料。）";
  const parts: string[] = [];
  let used = 0;
  for (const [index, source] of sources.entries()) {
    const block = `[${index + 1}] ${source.title}\n来源：${source.url}\n${source.snippet}`;
    if (used + block.length > maxChars) break;
    parts.push(block);
    used += block.length;
  }
  return parts.join("\n\n");
}
