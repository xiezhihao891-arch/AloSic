import type { AskMessage, AskThread, Hub, Note } from "@shared/learn";
import { chatCompletions } from "./ai";
import { id, nowIso } from "./util";
import { idbAll, idbSet } from "./idb";

export async function getThread(hubId: string): Promise<AskThread | undefined> {
  const threads = await idbAll<AskThread>("threads");
  const matches = threads.filter((thread) => thread.hubId === hubId).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return matches[0];
}

export async function saveThread(thread: AskThread): Promise<AskThread> {
  const next = { ...thread, updatedAt: nowIso() };
  await idbSet("threads", next);
  return next;
}

export async function askHubQuestion(hub: Hub, notes: Note[], question: string): Promise<AskThread> {
  const text = question.trim();
  if (!text) throw new Error("请先写下你的问题。");
  if (hub.status !== "ready") throw new Error("请先让这个枢纽完成学习路径整理，再提问。");
  const existing = (await getThread(hub.id)) ?? { id: id("ask"), hubId: hub.id, updatedAt: nowIso(), messages: [] };
  const userMsg: AskMessage = { id: id("msg"), role: "user", content: text, createdAt: nowIso() };
  const covered = hub.modules
    .map((mod) => {
      const done = hub.progress.completed.includes(mod.id);
      return `${mod.order + 1}. ${mod.title}${done ? "（已完成）" : mod.order <= hub.progress.unlockedIndex ? "（已解锁）" : "（未解锁）"}`;
    })
    .join("\n");
  const noteText = notes
    .slice(0, 12)
    .map((note) => `- ${note.text}`)
    .join("\n");
  const history = existing.messages.slice(-8).map((msg) => ({
    role: msg.role,
    content: msg.content,
  }));
  const answer = await chatCompletions(
    [
      {
        role: "system",
        content: `你是 AloSic 的解答助手。只围绕用户指定的学习枢纽来回答，不要跑题到无关领域。结合该枢纽的主题、学习路径、当前进度和笔记，用中文把问题讲清楚，必要时指出学习者可能还没学到的步骤，并建议先去学哪一步。这是学习辅导，不是官方鉴定。不要编造未提供的出处 URL。`,
      },
      {
        role: "user",
        content: `学习枢纽：${hub.title}\n主题：${hub.topic}\n简介：${hub.summary}\n练习进度（应用内，不是证书）：${hub.progress.mastery}\n薄弱点：${hub.progress.weakPoints.join("、") || "暂无"}\n学习路径：\n${covered}\n\n学习者笔记：\n${noteText || "（暂无）"}`,
      },
      ...history,
      { role: "user", content: text },
    ],
    { temperature: 0.3, timeoutMs: 180_000 },
  );
  const assistantMsg: AskMessage = { id: id("msg"), role: "assistant", content: answer, createdAt: nowIso() };
  return saveThread({
    ...existing,
    messages: [...existing.messages, userMsg, assistantMsg],
  });
}
