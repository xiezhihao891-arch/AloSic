import { hasMainlandSources, type SourceRef } from "@shared/learn";
import { buildRetrievalNote, isTimeoutLike, parseBaiduLemmaCard, parseYoudaoJson } from "@shared/retrieveParse";
import { appFetchJsonLimited } from "./http";

const UA = "AloSic/0.4.5 (https://github.com/xiezhihao891-arch/AloSic; exploratory learning app)";
const headers = { Accept: "application/json", "User-Agent": UA };
const REQUEST_MS = 8_000;

/** Public app id documented for Baidu's historical Baike Lemma Card OpenAPI. Not a user secret. */
const BAIKE_OPENAPI_APPID = "379020";

function hasHan(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

interface WikiSearch {
  query?: { search?: Array<{ title: string; snippet?: string }> };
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

async function fetchJson<T>(url: string): Promise<T> {
  return appFetchJsonLimited<T>(url, { headers, timeoutMs: REQUEST_MS });
}

export async function fetchBaiduLemma(topic: string): Promise<SourceRef | null> {
  const url = `https://baike.baidu.com/api/openapi/BaikeLemmaCardApi?scope=103&format=json&appid=${BAIKE_OPENAPI_APPID}&bk_key=${encodeURIComponent(topic)}&bk_version=2`;
  return parseBaiduLemmaCard(await fetchJson(url));
}

export async function fetchYoudao(topic: string): Promise<SourceRef | null> {
  const url = `https://dict.youdao.com/jsonapi?q=${encodeURIComponent(topic)}`;
  return parseYoudaoJson(await fetchJson(url), topic);
}

async function searchWiki(lang: "zh" | "en", topic: string, limit = 3): Promise<Array<{ title: string; snippet: string }>> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&srlimit=${limit}&srprop=snippet&format=json&origin=*`;
  const data = await fetchJson<WikiSearch>(url);
  return (data.query?.search ?? [])
    .map((row) => ({
      title: row.title,
      snippet: (row.snippet ?? "").replace(/<[^>]+>/g, "").trim(),
    }))
    .filter((row) => row.title);
}

async function extractWiki(lang: "zh" | "en", title: string): Promise<SourceRef | null> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|info&exintro=0&explaintext=1&exchars=3500&inprop=url&redirects=1&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const data = await fetchJson<WikiExtract>(url);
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
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(topic)}&language=${language}&uselang=${language}&type=item&limit=3&format=json&origin=*`;
  const data = await fetchJson<WikidataSearch>(url);
  return (data.search ?? [])
    .map((row) => {
      const title = row.label?.trim();
      const id = row.id;
      const page = row.concepturi || (id ? `https://www.wikidata.org/wiki/${id}` : "");
      const snippet = row.description?.trim();
      if (!title || !page || !snippet) return null;
      const httpsPage = page.startsWith("http://") ? `https://${page.slice("http://".length)}` : page;
      return {
        title: `${title}${id ? `（${id}）` : ""}`,
        url: httpsPage,
        snippet,
        lang: language,
        provider: "wikidata" as const,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);
}

export interface RetrievalResult {
  sources: SourceRef[];
  note?: string;
  tried: string[];
  failures: string[];
}

async function attempt(label: string, tried: string[], failures: string[], run: () => Promise<void>): Promise<void> {
  tried.push(label);
  try {
    await run();
  } catch (error) {
    const detail = isTimeoutLike(error) ? "连接超时或无法访问" : (error as Error).message || String(error);
    failures.push(`${label}：${detail}`);
  }
}

export async function retrieveTopic(topic: string): Promise<RetrievalResult> {
  const trimmed = topic.trim();
  const tried: string[] = [];
  const failures: string[] = [];
  const sources: SourceRef[] = [];
  const seen = new Set<string>();

  const push = (item: SourceRef | null | undefined) => {
    if (!item || seen.has(item.url)) return;
    seen.add(item.url);
    sources.push(item);
  };

  // Mainland-first: Baidu Baike and Youdao are typically reachable without a VPN.
  // Wikipedia / Wikidata stay as fallback, but each request is capped so a blocked
  // site cannot hang the phone for a long time.
  await Promise.all([
    attempt("百度百科", tried, failures, async () => {
      push(await fetchBaiduLemma(trimmed));
    }),
    attempt("有道词典", tried, failures, async () => {
      push(await fetchYoudao(trimmed));
    }),
  ]);

  // If a mainland-reachable source already succeeded, do not wait on Wikipedia
  // or Wikidata — they often hang or abort on networks in China.
  if (!hasMainlandSources(sources)) {
    const wikiLang: "zh" | "en" = hasHan(trimmed) ? "zh" : "en";
    await Promise.all([
      attempt(`wikipedia:${wikiLang}`, tried, failures, async () => {
        const hits = await searchWiki(wikiLang, trimmed, 2);
        const pages = await Promise.all(hits.slice(0, 2).map((hit) => extractWiki(wikiLang, hit.title)));
        for (const page of pages) push(page);
      }),
      attempt("wikidata", tried, failures, async () => {
        const language = hasHan(trimmed) ? "zh" : "en";
        const items = await searchWikidata(trimmed, language);
        if (items[0]) push(items[0]);
      }),
    ]);
  }

  return {
    sources,
    note: buildRetrievalNote(sources, failures),
    tried,
    failures,
  };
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
