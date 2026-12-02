import { answerKeyPrompt, parsePaperPrompt, shortGradePrompt } from "@shared/prompts";
import { applyAnswerKey, parseAnswerKey, parseExamText } from "@shared/parse";
import { gradeAnswer, summarizeAttempt } from "@shared/grade";
import { QUESTION_TYPES } from "@shared/types";
import type { Attempt, AttemptAnswer, Paper, PaperSourceType, Question, QuestionType } from "@shared/types";
import { chatCompletions, parseJsonFromModel } from "./ai";
import { extractFile } from "./extract";
import { idbAll, idbDelete, idbGet, idbSet } from "./idb";
import { asString, id, nowIso } from "./util";

export class PaperError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaperError";
  }
}

export function toQuestions(input: unknown): Question[] {
  if (!Array.isArray(input)) return [];
  return input.map((raw, index) => {
    const item = (raw ?? {}) as Partial<Question>;
    const type = QUESTION_TYPES.includes(item.type as QuestionType) ? (item.type as QuestionType) : "short";
    return {
      id: item.id || id("q"),
      type,
      stem: asString(item.stem) || `第 ${index + 1} 题`,
      options: Array.isArray(item.options) ? item.options.map(String) : undefined,
      answer: item.answer ? String(item.answer) : undefined,
      answerSource: item.answerSource,
      explanation: item.explanation ? String(item.explanation) : undefined,
      essayLang: item.essayLang === "en" || item.essayLang === "zh" ? item.essayLang : undefined,
      points: typeof item.points === "number" ? item.points : undefined,
    };
  });
}

async function getPaperOrThrow(idValue: string): Promise<Paper> {
  const paper = await idbGet<Paper>("papers", idValue);
  if (!paper) throw new PaperError("试卷不存在。");
  return paper;
}

async function getAttemptOrThrow(idValue: string): Promise<Attempt> {
  const attempt = await idbGet<Attempt>("attempts", idValue);
  if (!attempt) throw new PaperError("练习记录不存在。");
  return attempt;
}

export async function listPapers(): Promise<Paper[]> {
  const list = await idbAll<Paper>("papers");
  return list.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function getPaper(paperId: string): Promise<Paper> {
  return getPaperOrThrow(paperId);
}

export async function createPaper(body: Partial<Paper>): Promise<Paper> {
  const timestamp = nowIso();
  const paper: Paper = {
    id: id("p"),
    title: asString(body.title) || "未命名试卷",
    subject: asString(body.subject) || "未分类",
    createdAt: timestamp,
    updatedAt: timestamp,
    sourceType: (body.sourceType as PaperSourceType) ?? "text",
    sourceName: body.sourceName,
    extractedText: asString(body.extractedText),
    questions: toQuestions(body.questions),
    notes: body.notes,
  };
  await idbSet("papers", paper);
  return paper;
}

export async function savePaper(paperId: string, body: Partial<Paper>): Promise<Paper> {
  const paper = await getPaperOrThrow(paperId);
  const next: Paper = {
    ...paper,
    title: body.title != null ? asString(body.title) || paper.title : paper.title,
    subject: body.subject != null ? asString(body.subject) : paper.subject,
    extractedText: body.extractedText != null ? asString(body.extractedText) : paper.extractedText,
    questions: body.questions ? toQuestions(body.questions) : paper.questions,
    notes: body.notes != null ? asString(body.notes) : paper.notes,
    updatedAt: nowIso(),
  };
  await idbSet("papers", next);
  return next;
}

export async function deletePaper(paperId: string): Promise<void> {
  await getPaperOrThrow(paperId);
  await idbDelete("papers", paperId);
}

export async function parsePaperText(text: string, useAi: boolean): Promise<{ title: string; subject: string; questions: Question[] }> {
  if (!text.trim()) throw new PaperError("请先提供试卷文字。");
  if (!useAi) {
    const parsed = parseExamText(text);
    return { title: parsed.title, subject: "", questions: toQuestions(parsed.questions) };
  }
  const prompt = parsePaperPrompt(text);
  const raw = await chatCompletions(
    [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
    { temperature: 0.1, timeoutMs: 75_000 },
  );
  const parsed = parseJsonFromModel<{ title?: string; subject?: string; questions?: unknown }>(raw);
  const fallback = parseExamText(text);
  return {
    title: parsed.title || fallback.title,
    subject: asString(parsed.subject),
    questions: toQuestions(Array.isArray(parsed.questions) && parsed.questions.length ? parsed.questions : fallback.questions),
  };
}

export async function applyAnswersFromText(paperId: string, text: string): Promise<Paper> {
  const paper = await getPaperOrThrow(paperId);
  if (!text.trim()) throw new PaperError("请上传或粘贴答案文本。");
  const key = parseAnswerKey(text);
  const questions = applyAnswerKey(paper.questions, key).map((q, i) => ({
    ...paper.questions[i]!,
    answer: q.answer ?? paper.questions[i]!.answer,
    answerSource: q.answer ? ("key" as const) : paper.questions[i]!.answerSource,
  }));
  const next = { ...paper, questions, updatedAt: nowIso() };
  await idbSet("papers", next);
  return next;
}

export async function applyAnswersFromFile(paperId: string, file: File): Promise<Paper> {
  const extracted = await extractFile(file);
  return applyAnswersFromText(paperId, extracted.text);
}

export async function generateAnswersWithAi(paperId: string): Promise<Paper> {
  const paper = await getPaperOrThrow(paperId);
  if (!paper.questions.length) throw new PaperError("请先把试卷切成题目，再生成答案。");
  const prompt = answerKeyPrompt(paper.questions);
  const raw = await chatCompletions(
    [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
    { temperature: 0.2, timeoutMs: 75_000 },
  );
  const parsed = parseJsonFromModel<{ answers?: Array<{ index?: number; answer?: string; explanation?: string }> }>(raw);
  const rows = Array.isArray(parsed.answers) ? parsed.answers : [];
  const questions = paper.questions.map((question, index) => {
    const row = rows.find((item) => Number(item.index) === index + 1) ?? rows[index];
    if (!row?.answer) return question;
    return {
      ...question,
      answer: String(row.answer),
      explanation: row.explanation ? String(row.explanation) : question.explanation,
      answerSource: "ai" as const,
    };
  });
  const next = { ...paper, questions, updatedAt: nowIso() };
  await idbSet("papers", next);
  return next;
}

export async function startPaperAttempt(paperId: string, mode: "practice" | "exam", timerSec?: number | null): Promise<Attempt> {
  const paper = await getPaperOrThrow(paperId);
  if (!paper.questions.length) throw new PaperError("请先切题并保存，再开始练习。");
  const attempt: Attempt = {
    id: id("a"),
    paperId: paper.id,
    mode,
    startedAt: nowIso(),
    timerSec: typeof timerSec === "number" && timerSec > 0 ? timerSec : null,
    answers: {},
  };
  await idbSet("attempts", attempt);
  return attempt;
}

export async function getAttempt(attemptId: string): Promise<Attempt> {
  return getAttemptOrThrow(attemptId);
}

export async function patchAttempt(
  attemptId: string,
  body: {
    answers?: Attempt["answers"];
    finish?: boolean;
    grade?: boolean;
    useAi?: boolean;
    durationSec?: number;
  },
): Promise<{ attempt: Attempt; summary: ReturnType<typeof summarizeAttempt> }> {
  const attempt = await getAttemptOrThrow(attemptId);
  const paper = await getPaperOrThrow(attempt.paperId);
  const incoming = (body.answers ?? {}) as Record<string, Partial<AttemptAnswer>>;
  const answers: Record<string, AttemptAnswer> = { ...attempt.answers };
  const finish = Boolean(body.finish);
  const shouldGrade = finish || body.grade === true;
  const useAi = Boolean(body.useAi);

  for (const question of paper.questions) {
    const patch = incoming[question.id] ?? (finish ? answers[question.id] : undefined);
    if (!patch && !finish) continue;
    const current: AttemptAnswer = {
      value: patch?.value != null ? String(patch.value) : answers[question.id]?.value ?? "",
      unsure: patch?.unsure ?? answers[question.id]?.unsure,
      correct: answers[question.id]?.correct,
      autoGraded: answers[question.id]?.autoGraded,
      score: answers[question.id]?.score,
      maxScore: answers[question.id]?.maxScore,
      comment: answers[question.id]?.comment,
    };
    if (shouldGrade) {
      const graded = gradeAnswer(question.type, current.value, question.answer);
      if (useAi && graded.correct === null && question.type === "short" && current.value.trim() && question.answer) {
        try {
          const prompt = shortGradePrompt(question.stem, question.answer, current.value);
          const raw = await chatCompletions(
            [
              { role: "system", content: prompt.system },
              { role: "user", content: prompt.user },
            ],
            { temperature: 0.1, timeoutMs: 60_000 },
          );
          const parsed = parseJsonFromModel<{
            correct?: boolean;
            score?: number;
            maxScore?: number;
            comment?: string;
          }>(raw);
          current.correct = Boolean(parsed.correct);
          current.autoGraded = false;
          current.score = parsed.score;
          current.maxScore = parsed.maxScore;
          current.comment = parsed.comment;
          answers[question.id] = current;
          continue;
        } catch {
          /* keep rule-based result */
        }
      }
      current.correct = graded.correct;
      current.autoGraded = graded.autoGraded;
    }
    answers[question.id] = current;
  }

  const next: Attempt = {
    ...attempt,
    answers,
    finishedAt: finish ? nowIso() : attempt.finishedAt,
    durationSec: typeof body.durationSec === "number" ? body.durationSec : attempt.durationSec,
  };
  await idbSet("attempts", next);
  return { attempt: next, summary: summarizeAttempt(paper.questions.map((q) => answers[q.id] ?? { value: "" })) };
}
