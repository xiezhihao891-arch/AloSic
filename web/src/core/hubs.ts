import {
  applyCheckResult,
  computeMastery,
  emptyProgress,
  parseCurriculum,
  type CheckRecord,
  type Hub,
  type LessonModule,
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
    sources: [],
    modules: [],
    progress: emptyProgress(),
  };
  await idbSet("hubs", hub);
  return hub;
}

function curriculumPrompt(topic: string, sourceText: string, retrieved: boolean): string {
  return `你是学习路径设计师。根据用户给的学习主题，以及下面检索到的公开资料（可能为空），整理一条由易到难、循序渐进的学习路径，引导学习者逐步走向熟练。不要写成百科全书，每一步只讲一个核心问题。

要求：
- 输出 JSON 对象，不要用 Markdown 围栏以外的解释。字段：title, summary, modules。
- modules 有 6 到 12 项，按由易到难排序。
- 每项包含：title, goal（本步学完应能做到什么）, body（400-800 字中文讲解，分段，面向初学者，具体、准确）, check, sources。
- check 为小测验：type 是 single、fill 或 short 之一（约三分之一用 short，以「你能说说……」提问）；single 必须有 3-4 个 options 和 answer；fill/short 也要给 answer 作为评分参考，但讲解里不要先写出答案。
- sources 只能引用下面给出的资料标题。不要编造 URL，不要引用未出现的文献。若没有可用资料，sources 请用空数组。
- 使用中文（除非主题本身明显要求外语原文术语，术语可保留原文）。
- 这是应用内练习路径，不是证书或官方认证。

学习主题：${topic}
是否检索到公开资料：${retrieved ? "是" : "否"}

公开资料：
${sourceText}`;
}

export async function buildHub(hubId: string): Promise<Hub> {
  let hub = await getHub(hubId);
  try {
    hub = await saveHub({ ...hub, status: "retrieving", errorMessage: undefined });
    const retrieval = await retrieveTopic(hub.topic);
    hub = await saveHub({
      ...hub,
      status: "building",
      sources: retrieval.sources,
      retrievalNote: retrieval.note,
    });
    const content = await chatCompletions(
      [
        { role: "system", content: "你只输出一个 JSON 对象，不要附加说明。" },
        { role: "user", content: curriculumPrompt(hub.topic, sourcesToPrompt(retrieval.sources), retrieval.sources.length > 0) },
      ],
      { temperature: 0.3, timeoutMs: 180_000 },
    );
    const parsed = parseCurriculum(parseJsonFromModel(content), hub.topic, retrieval.sources);
    const modules: LessonModule[] = parsed.modules.map((mod, index) => ({
      id: id("mod"),
      order: index,
      title: mod.title,
      goal: mod.goal,
      body: mod.body,
      check: mod.check,
      sources: mod.sources,
    }));
    hub = await saveHub({
      ...hub,
      title: parsed.title || hub.topic,
      summary: parsed.summary,
      modules,
      status: "ready",
      errorMessage: undefined,
      progress: emptyProgress(),
    });
    return hub;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await saveHub({ ...hub, status: "error", errorMessage: message });
    throw error;
  }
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
