import { gradeObjective, type Exam, type ExamAnswer, type ExamQuestion, type Hub } from "@shared/learn";
import { chatCompletions, parseJsonFromModel } from "./ai";
import { id, nowIso } from "./util";
import { idbAll, idbGet, idbSet } from "./idb";

export async function listExams(hubId?: string): Promise<Exam[]> {
  const exams = await idbAll<Exam>("exams");
  const filtered = hubId ? exams.filter((exam) => exam.hubId === hubId) : exams;
  return filtered.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getExam(idValue: string): Promise<Exam> {
  const exam = await idbGet<Exam>("exams", idValue);
  if (!exam) throw new Error("找不到这次考试。");
  return exam;
}

export async function bestExamScore(hubId: string): Promise<number | null> {
  const exams = (await listExams(hubId)).filter((exam) => typeof exam.score === "number" && exam.maxScore);
  if (!exams.length) return null;
  return Math.max(...exams.map((exam) => (exam.score ?? 0) / (exam.maxScore || 1)));
}

export async function generateExam(hub: Hub): Promise<Exam> {
  if (hub.status !== "ready" || hub.modules.length === 0) {
    throw new Error("请先让这个枢纽完成学习路径整理。");
  }
  const covered = hub.modules.filter((mod) => hub.progress.completed.includes(mod.id) || mod.order <= hub.progress.unlockedIndex);
  const pool = covered.length ? covered : hub.modules.slice(0, 1);
  const weak = hub.progress.weakPoints;
  const outline = pool
    .map((mod) => `- ${mod.title}（目标：${mod.goal}${weak.includes(mod.title) ? "；薄弱点" : ""}）`)
    .join("\n");
  const content = await chatCompletions(
    [
      { role: "system", content: "你只输出一个 JSON 对象，不要附加说明。" },
      {
        role: "user",
        content: `根据学生在学习枢纽「${hub.title}」（主题：${hub.topic}）的进度出一套练习考试。只考已经学过或已解锁的内容，多覆盖薄弱点，不要考还没学到的步骤。这是练习分数，不是官方考试。

已覆盖或已解锁的步骤：
${outline}

薄弱点：${weak.length ? weak.join("、") : "暂无"}
当前练习进度（应用内）：${hub.progress.mastery}

请给出 JSON：{"questions":[{"type":"single|fill|short","stem":"...","options":["..."],"answer":"...","explanation":"...","moduleTitle":"..."}]}
要求 8 到 10 题，至少 4 道 single，2 道 short。single 必须有 4 个 options 和唯一 answer。中文出题。`,
      },
    ],
    { temperature: 0.4, timeoutMs: 180_000 },
  );
  const parsed = parseJsonFromModel<{ questions?: unknown[] }>(content);
  const questions: ExamQuestion[] = [];
  for (const item of parsed.questions ?? []) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const type = row.type === "fill" || row.type === "short" ? row.type : "single";
    const stem = typeof row.stem === "string" ? row.stem.trim() : "";
    if (!stem) continue;
    const options = Array.isArray(row.options) ? row.options.map((opt) => String(opt).trim()).filter(Boolean) : undefined;
    if (type === "single" && (!options || options.length < 2)) continue;
    questions.push({
      id: id("eq"),
      type,
      stem,
      options,
      answer: typeof row.answer === "string" ? row.answer.trim() : undefined,
      explanation: typeof row.explanation === "string" ? row.explanation.trim() : undefined,
      moduleTitle: typeof row.moduleTitle === "string" ? row.moduleTitle.trim() : undefined,
    });
  }
  if (questions.length < 4) throw new Error("模型给出的试卷题目太少，请重试。");
  const exam: Exam = {
    id: id("exam"),
    hubId: hub.id,
    createdAt: nowIso(),
    questions: questions.slice(0, 10),
    answers: {},
  };
  await idbSet("exams", exam);
  return exam;
}

export function autoGradeExam(exam: Exam, answers: Record<string, string>): Exam {
  const graded: Record<string, ExamAnswer> = {};
  let score = 0;
  let maxScore = 0;
  for (const question of exam.questions) {
    const value = answers[question.id] ?? "";
    const max = 1;
    maxScore += max;
    if (question.type === "short") {
      graded[question.id] = { value, correct: null, autoGraded: false, score: null, maxScore: max };
    } else {
      const correct = gradeObjective(question.answer, value, question.type) === true;
      if (correct) score += max;
      graded[question.id] = { value, correct, autoGraded: true, score: correct ? max : 0, maxScore: max };
    }
  }
  return {
    ...exam,
    answers: graded,
    score,
    maxScore,
    finishedAt: nowIso(),
  };
}

export async function saveExam(exam: Exam): Promise<Exam> {
  await idbSet("exams", exam);
  return exam;
}
