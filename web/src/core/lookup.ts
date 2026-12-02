import { AiConfigError, chatCompletions, getSettingsPublic, parseJsonFromModel } from "./ai";
import { listHubs } from "./hubs";
import { listNotes } from "./notes";
import { retrieveTopic, sourcesToPrompt } from "./retrieve";
import {
  findHubTermLinks,
  hubsToCatalog,
  mergeLookupLinks,
  suggestRelatedHubs,
  type HubTermLink,
} from "@shared/lookup";
import type { SourceRef } from "@shared/learn";

export interface TermLookupResult {
  term: string;
  definition: string;
  phonetic?: string;
  pos?: string;
  retrievalNote?: string;
  sources: SourceRef[];
  links: HubTermLink[];
  unmatched: boolean;
}

const KEY_HINT = "查词需要先在「设置」里填写你自己的 API 密钥，才能检索释义并对照学习枢纽。密钥只保存在这台设备上。";

export async function lookupTerm(term: string): Promise<TermLookupResult> {
  const trimmed = term.trim();
  if (!trimmed) throw new Error("请先输入一个词语。");
  if (trimmed.length > 80) throw new Error("词语请控制在 80 字以内。");
  const settings = await getSettingsPublic();
  if (!settings.hasKey) throw new AiConfigError(KEY_HINT);

  const retrieval = await retrieveTopic(trimmed);
  const hubs = hubsToCatalog(await listHubs());
  const notes = (await listNotes()).map((note) => ({ hubId: note.hubId, text: note.text, moduleId: note.moduleId }));
  const lexical = findHubTermLinks(trimmed, hubs, notes);
  const related = lexical.length ? [] : suggestRelatedHubs(trimmed, hubs, lexical);

  const catalogBrief = hubs.map((hub) => ({
    hubId: hub.id,
    title: hub.title,
    topic: hub.topic,
    modules: hub.modules.map((mod) => ({ moduleId: mod.id, order: mod.order + 1, title: mod.title, goal: mod.goal })),
  }));

  const content = await chatCompletions(
    [
      { role: "system", content: "你只输出一个 JSON 对象，不要附加说明。" },
      {
        role: "user",
        content: `你是学习助手。根据检索到的公开资料，为用户查询的词语写简明中文释义，并说明它与用户已有学习枢纽的关系。

要求：
- 只输出 JSON：definition, phonetic?, pos?, links。
- definition 用中文，准确、好懂，不要编造资料里没有的关键事实。若没有公开资料，可依据通用知识作简短说明，并在 definition 开头写「未检索到公开资料，以下仅供参考。」
- phonetic、pos 仅在资料中确实出现时填写（如拼音、音标、词性）。
- links 是数组，每项：hubId, moduleId?, role。role 用一两句中文说明这个词在该枢纽或该步骤里的作用。
- hubId / moduleId 必须来自下面的枢纽目录，严禁编造。若词语尚未出现在任何枢纽中，links 用空数组。
- 若目录里有相关领域但路径里还没写到这个词，可以把该枢纽放进 links，moduleId 可省略，role 说明它可能用在何处。

查询词语：${trimmed}

公开资料：
${sourcesToPrompt(retrieval.sources, 6000)}

用户的学习枢纽目录：
${JSON.stringify(catalogBrief).slice(0, 8000)}

系统已初步匹配到的位置（供参考，请核验后写入 links）：
${JSON.stringify([...lexical, ...related].map((item) => ({ hubId: item.hubId, moduleId: item.moduleId, title: item.moduleTitle || item.hubTitle, excerpt: item.excerpt })).slice(0, 12))}
`,
      },
    ],
    { temperature: 0.2, timeoutMs: 60_000 },
  );

  const parsed = parseJsonFromModel<{
    definition?: string;
    phonetic?: string;
    pos?: string;
    links?: Array<{ hubId?: string; moduleId?: string; role?: string }>;
  }>(content);

  const definition = (parsed.definition || "").trim();
  if (!definition) throw new Error("模型没有给出可用的释义，请重试。");

  const modelLinks = Array.isArray(parsed.links)
    ? parsed.links
        .filter((row) => row && typeof row.hubId === "string")
        .map((row) => ({ hubId: row.hubId as string, moduleId: row.moduleId, role: row.role }))
    : [];

  const links = mergeLookupLinks([...lexical, ...related], modelLinks, hubs);
  return {
    term: trimmed,
    definition,
    phonetic: parsed.phonetic?.trim() || undefined,
    pos: parsed.pos?.trim() || undefined,
    retrievalNote: retrieval.note,
    sources: retrieval.sources,
    links,
    unmatched: links.length === 0,
  };
}
