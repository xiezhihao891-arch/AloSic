import { gradeObjective, type CheckType } from "@shared/learn";
import { chatCompletions, parseJsonFromModel } from "./ai";

export async function judgeAnswer(input: {
  type: CheckType;
  prompt: string;
  expected?: string;
  given: string;
  context?: string;
}): Promise<{ passed: boolean; comment?: string }> {
  const given = input.given.trim();
  if (!given) return { passed: false, comment: "请先写下你的回答。" };
  if (input.type !== "short") {
    const passed = gradeObjective(input.expected, given, input.type) === true;
    return { passed, comment: passed ? "回答正确。" : input.expected ? "不太对，可以再看一遍这一步再试。" : "未能自动判断。" };
  }
  const content = await chatCompletions(
    [
      { role: "system", content: "你是严格但友善的学习助手。只输出 JSON：{\"passed\":true或false,\"comment\":\"简短中文反馈\"}。" },
      {
        role: "user",
        content: `判断学习者是否基本掌握了这一问题。不必字字匹配，抓住要点即可。不要放水，也不要因为措辞不同就判错。\n\n问题：${input.prompt}\n参考要点：${input.expected || "（无）"}\n学习者回答：${given}\n${input.context ? `背景：${input.context}` : ""}`,
      },
    ],
    { temperature: 0.1, timeoutMs: 60_000 },
  );
  try {
    const parsed = parseJsonFromModel<{ passed?: unknown; comment?: unknown }>(content);
    return {
      passed: Boolean(parsed.passed),
      comment: typeof parsed.comment === "string" && parsed.comment.trim() ? parsed.comment.trim() : undefined,
    };
  } catch {
    const fallback = content.trim();
    return { passed: /"passed"\s*:\s*true/.test(content), comment: fallback.slice(0, 240) };
  }
}
