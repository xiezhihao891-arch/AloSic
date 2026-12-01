import {
  applyCheckResult,
  computeMastery,
  emptyProgress,
  parseOutline,
  parseWrittenModules,
  planHubResume,
  type CheckRecord,
  type Hub,
  type LessonModule,
  type OutlineItem,
} from "@shared/learn";
import { chatCompletions, parseJsonFromModel } from "./ai";
import { id, nowIso } from "./util";
import { idbAll, idbDelete, idbGet, idbSet } from "./idb";
import { retrieveTopic, sourcesToPrompt } from "./retrieve";
import { bestExamScore } from "./exams";

export async function listHubs(): Promise<Hub[]> {
  const hubs = await idbAll<Hub>("hubs");
  return hubs.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function getHub(idValue: string): Promise<Hub> {
  const hub = await idbGet<Hub>("hubs", idValue);
  if (!hub) throw new Error("找不到这个学习枢纽。");
  return hub;
}

export async function saveHub(hub: Hub): Promise<Hub> {
  const next = { ...hub, updatedAt: nowIso() };
  await idbSet("hubs", next);
  return next;
}

export async function deleteHub(idValue: string): Promise<void> {
  await idbDelete("hubs", idValue);
}

export async function createHub(topic: string): Promise<Hub> {
  const trimmed = topic.trim();
  if (!trimmed) throw new Error("请先填写一个学习主题。");
  if (trimmed.length > 80) throw new Error("主题请控制在 80 字以内。");
  const hub: Hub = {
    id: id("hub"),
    topic: trimmed,
    title: trimmed,
    summary: "",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    status: "retrieving",
    buildStage: "retrieving",
    buildDetail: "正在检索公开资料",
    sources: [],
    modules: [],
    progress: emptyProgress(),
  };
  await idbSet("hubs", hub);
  return hub;
}

const inflight = new Map<string, Promise<Hub>>();

export function isBuildInFlight(hubId: string): boolean {
  return inflight.has(hubId);
}

export { planHubResume };

function outlinePrompt(topic: string, sourceText: string, retrieved: boolean): string {
  return `你是学习路径设计师。根据学习主题和公开资料（可能为空），列出一条由易到难的大纲，不要写正文。

要求：
- 只输出 JSON 对象：title, summary, modules。
- modules 有 6 到 12 项，按由易到难排序。
- 每项只有 title 和 goal（本步学完应能做到什么）。不要写 body，不要写测验。
- 使用中文（专有名词可保留原文）。这是应用内练习路径，不是证书。

学习主题：${topic}
是否检索到公开资料：${retrieved ? "是" : "否"}

公开资料：
${sourceText}`;
}

function moduleBatchPrompt(hub: Hub, batch: OutlineItem[], startIndex: number, total: number): string {
  const list = batch
    .map((item, index) => `${startIndex + index + 1}. ${item.title}\n目标：${item.goal}`)
    .join("\n");
  return `为学习枢纽「${hub.title}」（主题：${hub.topic}）撰写下列步骤的讲解和小测验。一步只讲一个核心问题，面向初学者，具体、准确，不要写成百科全书堆砌。

请输出 JSON：{"modules":[{"title":"...","goal":"...","body":"...","check":{...},"sources":[{"title":"..."}]}]}
- modules 必须按下面给出的顺序，共 ${batch.length} 项，title 与大纲一致。
- body 为 400-800 字中文讲解，分段。
- check：type 是 single、fill 或 short 之一（约三分之一用 short，以「你能说说……」提问）；single 必须有 3-4 个 options 和 answer；fill/short 也要给 answer 作为评分参考，但讲解里不要先写出答案。
- sources 只能引用下面资料的标题，不要编造 URL。若没有可用资料，sources 用空数组。

当前是第 ${startIndex + 1} 到第 ${startIndex + batch.length} 步，共 ${total} 步。

步骤：
${list}

公开资料：
${sourcesToPrompt(hub.sources)}`;
}

async function generateOutline(hub: Hub): Promise<{ title: string; summary: string; items: OutlineItem[] }> {
  const content = await chatCompletions(
    [
      { role: "system", content: "你只输出一个 JSON 对象，不要附加说明。" },
      {
        role: "user",
        content: outlinePrompt(hub.topic, sourcesToPrompt(hub.sources), hub.sources.length > 0),
      },
    ],
    { temperature: 0.3, timeoutMs: 60_000 },
  );
  return parseOutline(parseJsonFromModel(content), hub.topic);
}

async function generateModuleBatch(hub: Hub, batch: OutlineItem[], startIndex: number): Promise<LessonModule[]> {
  const content = await chatCompletions(
    [
      { role: "system", content: "你只输出一个 JSON 对象，不要附加说明。" },
      { role: "user", content: moduleBatchPrompt(hub, batch, startIndex, hub.outline?.length ?? startIndex + batch.length) },
    ],
    { temperature: 0.3, timeoutMs: 60_000 },
  );
  const written = parseWrittenModules(parseJsonFromModel(content), batch, hub.sources);
  return written.map((mod) => ({
    ...mod,
    id: id("mod"),
    order: startIndex + mod.order,
    title: batch[mod.order]?.title ?? mod.title,
    goal: batch[mod.order]?.goal ?? mod.goal,
  }));
}

async function buildHubOnce(hubId: string): Promise<Hub> {
  let hub = await getHub(hubId);
  try {
    const needsRetrieve = hub.sources.length === 0 || hub.status === "retrieving";
    if (needsRetrieve) {
      hub = await saveHub({
        ...hub,
        status: "retrieving",
        buildStage: "retrieving",
        buildDetail: "正在检索公开资料",
        errorMessage: undefined,
      });
      const retrieval = await retrieveTopic(hub.topic);
      hub = await saveHub({
        ...hub,
        status: "building",
        buildStage: "outlining",
        buildDetail: "正在整理大纲",
        sources: retrieval.sources,
        retrievalNote: retrieval.note,
      });
    }

    if (!hub.outline?.length) {
      hub = await saveHub({
        ...hub,
        status: "building",
        buildStage: "outlining",
        buildDetail: "正在整理大纲",
        errorMessage: undefined,
      });
      const parsed = await generateOutline(hub);
      hub = await saveHub({
        ...hub,
        title: parsed.title || hub.topic,
        summary: parsed.summary,
        outline: parsed.items,
        buildStage: "writing",
        buildDetail: `正在写第 1 / ${parsed.items.length} 步`,
      });
    }

    const outline = hub.outline ?? [];
    while (hub.modules.length < outline.length) {
      const start = hub.modules.length;
      const batch = outline.slice(start, start + 2);
      hub = await saveHub({
        ...hub,
        status: "building",
        buildStage: "writing",
        buildDetail: `正在写第 ${start + 1} / ${outline.length} 步`,
        errorMessage: undefined,
      });
      const written = await generateModuleBatch(hub, batch, start);
      if (!written.length) throw new Error("模型没有写出可用的步骤讲解，请重试。");
      hub = await saveHub({
        ...hub,
        modules: [...hub.modules, ...written],
        buildDetail:
          start + written.length < outline.length
            ? `正在写第 ${start + written.length + 1} / ${outline.length} 步`
            : `已写完 ${outline.length} 步`,
      });
    }

    if (hub.modules.length < 4) {
      throw new Error("学习路径过短，请重试。");
    }

    return saveHub({
      ...hub,
      status: "ready",
      buildStage: undefined,
      buildDetail: undefined,
      errorMessage: undefined,
      progress: hub.progress.completed.length ? hub.progress : emptyProgress(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const latest = await getHub(hubId).catch(() => hub);
    await saveHub({
      ...latest,
      status: "error",
      errorMessage: message,
    });
    throw error;
  }
}

/** Starts or resumes a hub build. Concurrent calls for the same hub share one run. */
export function buildHub(hubId: string): Promise<Hub> {
  const existing = inflight.get(hubId);
  if (existing) return existing;
  const run = buildHubOnce(hubId).finally(() => {
    if (inflight.get(hubId) === run) inflight.delete(hubId);
  });
  inflight.set(hubId, run);
  return run;
}

export async function recordModuleCheck(
  hubId: string,
  moduleId: string,
  passed: boolean,
  userAnswer: string,
  comment?: string,
): Promise<{ hub: Hub; record: CheckRecord }> {
  const hub = await getHub(hubId);
  const mod = hub.modules.find((item) => item.id === moduleId);
  if (!mod) throw new Error("找不到这一步。");
  const examBest = await bestExamScore(hubId);
  const record: CheckRecord = {
    moduleId,
    passed,
    userAnswer,
    at: nowIso(),
    comment,
  };
  const progress = applyCheckResult(hub.progress, mod, hub.modules.length, passed, userAnswer, record.at, comment, examBest);
  const saved = await saveHub({ ...hub, progress });
  return { hub: saved, record };
}

export async function refreshMastery(hub: Hub): Promise<Hub> {
  const examBest = await bestExamScore(hub.id);
  const mastery = computeMastery(hub.progress, hub.modules.length, examBest);
  if (mastery === hub.progress.mastery) return hub;
  return saveHub({ ...hub, progress: { ...hub.progress, mastery } });
}

export async function openModule(hub: Hub, moduleId: string): Promise<LessonModule> {
  const mod = hub.modules.find((item) => item.id === moduleId);
  if (!mod) throw new Error("找不到这一步。");
  if (mod.order > hub.progress.unlockedIndex) {
    throw new Error("请先完成前面的步骤，再继续往下。");
  }
  return mod;
}
