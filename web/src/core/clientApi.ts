import {
  answerKeyPrompt,
  essayScorePrompt,
  parsePaperPrompt,
  shortGradePrompt,
  similarPaperPrompt,
} from "@shared/prompts";
import { applyAnswerKey, parseAnswerKey, parseExamText } from "@shared/parse";
import { gradeAnswer, summarizeAttempt } from "@shared/grade";
import { PROVIDERS, QUESTION_TYPES } from "@shared/types";
import type {
  Attempt,
  AttemptAnswer,
  EssayLang,
  EssayScore,
  Paper,
  PaperSourceType,
  ProviderInfo,
  ProviderPreset,
  Question,
  QuestionType,
  SettingsPublic,
  WrongItem,
} from "@shared/types";
import { AiConfigError, AiRequestError, chatCompletions, getSettingsPublic, parseJsonFromModel, updateSettings } from "./ai";
import { extractFile } from "./extract";
import { idbAll, idbDelete, idbGet, idbSet } from "./idb";
import { asString, id, nowIso } from "./util";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function wrap(error: unknown): never {
  if (error instanceof ApiError) throw error;
  if (error instanceof AiConfigError || error instanceof AiRequestError) {
    throw new ApiError(error.message, error instanceof AiRequestError ? error.status : 400);
  }
  throw new ApiError((error as Error).message || "出错了。", 500);
}

function toQuestions(input: unknown): Question[] {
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
      pageImage: item.pageImage,
    };
  });
}

async function getPaperOrThrow(idValue: string): Promise<Paper> {
  const paper = await idbGet<Paper>("papers", idValue);
  if (!paper) throw new ApiError("试卷不存在。", 404);
  return paper;
}

async function getAttemptOrThrow(idValue: string): Promise<Attempt> {
  const attempt = await idbGet<Attempt>("attempts", idValue);
  if (!attempt) throw new ApiError("练习记录不存在。", 404);
  return attempt;
}

function collectWrong(paper: Paper, answers: Record<string, AttemptAnswer>) {
  const jobs: Promise<unknown>[] = [];
  for (const question of paper.questions) {
    const ans = answers[question.id];
    if (!ans) continue;
    if (ans.correct === false || ans.unsure) {
      const item: WrongItem = {
        id: id("w"),
        questionId: question.id,
        paperId: paper.id,
        paperTitle: paper.title,
        subject: paper.subject,
        stem: question.stem,
        type: question.type,
        officialAnswer: question.answer,
        lastUserAnswer: ans.value,
        addedAt: nowIso(),
        updatedAt: nowIso(),
        mastered: false,
        reason: ans.correct === false ? "wrong" : "unsure",
      };
      jobs.push(
        (async () => {
          const all = await idbAll<WrongItem>("wrongbook");
          const existing = all.find((w) => w.paperId === item.paperId && w.questionId === item.questionId && !w.mastered);
          if (existing) {
            await idbSet("wrongbook", { ...existing, ...item, id: existing.id });
          } else {
            await idbSet("wrongbook", item);
          }
        })(),
      );
    }
  }
  return Promise.all(jobs);
}

export const api = {
  health: async () => ({ ok: true, dataDir: "indexedDB:alosic" }),

  providers: async () => ({ providers: PROVIDERS as ProviderInfo[] }),

  settings: () => getSettingsPublic(),

  saveSettings: (body: { preset?: string; baseUrl?: string; model?: string; apiKey?: string }) =>
    updateSettings({
      preset: body.preset as ProviderPreset | undefined,
      baseUrl: body.baseUrl,
      model: body.model,
      apiKey: body.apiKey,
    }),

  extract: async (file: File, useAiVision: boolean) => {
    try {
      return await extractFile(file, { useAiVision });
    } catch (error) {
      wrap(error);
    }
  },

  parse: async (text: string, useAi: boolean) => {
    try {
      if (!text.trim()) throw new ApiError("没有可解析的文本。", 400);
      if (useAi) {
        const prompt = parsePaperPrompt(text);
        const raw = await chatCompletions([
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ]);
        const parsed = parseJsonFromModel<{ title?: string; subject?: string; questions?: unknown }>(raw);
        return {
          title: parsed.title || parseExamText(text).title,
          subject: parsed.subject || "",
          questions: toQuestions(parsed.questions),
          source: "ai",
        };
      }
      const parsed = parseExamText(text);
      return { title: parsed.title, subject: "", questions: toQuestions(parsed.questions), source: "heuristic" };
    } catch (error) {
      wrap(error);
    }
  },

  papers: async () => {
    const list = (await idbAll<Paper>("papers")).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return {
      papers: list.map((paper) => ({
        id: paper.id,
        title: paper.title,
        subject: paper.subject,
        createdAt: paper.createdAt,
        updatedAt: paper.updatedAt,
        sourceType: paper.sourceType,
        sourceName: paper.sourceName,
        questionCount: paper.questions.length,
        isAiGenerated: Boolean(paper.isAiGenerated),
        hasListening: Boolean(paper.listening),
      })),
    };
  },

  paper: async (paperId: string) => ({ paper: await getPaperOrThrow(paperId) }),

  createPaper: async (body: Partial<Paper>) => {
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
      listening: body.listening ?? null,
      isAiGenerated: Boolean(body.isAiGenerated),
      similarFromId: body.similarFromId,
      notes: body.notes,
    };
    await idbSet("papers", paper);
    return { paper };
  },

  patchPaper: async (paperId: string, body: Partial<Paper>) => {
    const paper = await getPaperOrThrow(paperId);
    const next: Paper = {
      ...paper,
      title: body.title != null ? asString(body.title) || paper.title : paper.title,
      subject: body.subject != null ? asString(body.subject) : paper.subject,
      extractedText: body.extractedText != null ? asString(body.extractedText) : paper.extractedText,
      questions: body.questions ? toQuestions(body.questions) : paper.questions,
      notes: body.notes != null ? asString(body.notes) : paper.notes,
      listening:
        body.listening === null ? null : body.listening ? { ...paper.listening, ...body.listening } : paper.listening,
      updatedAt: nowIso(),
    };
    await idbSet("papers", next);
    return { paper: next };
  },

  deletePaper: async (paperId: string) => {
    await getPaperOrThrow(paperId);
    await idbDelete("papers", paperId);
    await idbDelete("files", `listening:${paperId}`);
    const attempts = await idbAll<Attempt>("attempts");
    await Promise.all(attempts.filter((a) => a.paperId === paperId).map((a) => idbDelete("attempts", a.id)));
    const wrongs = await idbAll<WrongItem>("wrongbook");
    await Promise.all(wrongs.filter((w) => w.paperId === paperId).map((w) => idbDelete("wrongbook", w.id)));
    return { ok: true };
  },

  answersFromText: async (paperId: string, text: string) => applyKeyText(paperId, text),

  answersFromFile: async (paperId: string, file: File) => {
    try {
      const extracted = await extractFile(file);
      return await applyKeyText(paperId, extracted.text);
    } catch (error) {
      wrap(error);
    }
  },

  answersFromAi: async (paperId: string) => {
    try {
      const paper = await getPaperOrThrow(paperId);
      const questions = paper.questions.map((q) => ({ ...q }));
      const prompt = answerKeyPrompt(questions);
      const raw = await chatCompletions([
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ]);
      const parsed = parseJsonFromModel<{ answers?: { index: number; answer: string; explanation?: string }[] }>(raw);
      for (const item of parsed.answers ?? []) {
        const target = questions[item.index - 1];
        if (!target) continue;
        target.answer = item.answer;
        target.explanation = item.explanation ?? target.explanation;
        target.answerSource = "ai";
      }
      const next = { ...paper, questions, updatedAt: nowIso() };
      await idbSet("papers", next);
      return { paper: next };
    } catch (error) {
      wrap(error);
    }
  },

  uploadListening: async (paperId: string, file: File, replayLimit: string) => {
    const paper = await getPaperOrThrow(paperId);
    const limitRaw = replayLimit;
    const limit =
      limitRaw === "" || limitRaw === undefined ? null : Math.max(1, Number(limitRaw) || 0) || null;
    await idbSet("files", { blob: file, name: file.name, mime: file.type || "audio/*" }, `listening:${paperId}`);
    const next: Paper = {
      ...paper,
      listening: {
        filename: file.name,
        originalName: file.name,
        replayLimit: limit,
      },
      updatedAt: nowIso(),
    };
    await idbSet("papers", next);
    return { paper: next };
  },

  getListeningBlob: async (paperId: string): Promise<Blob | null> => {
    const rec = await idbGet<{ blob: Blob }>("files", `listening:${paperId}`);
    return rec?.blob ?? null;
  },

  similar: async (paperId: string) => {
    try {
      const paper = await getPaperOrThrow(paperId);
      if (paper.questions.length === 0) throw new ApiError("原卷还没有题目，请先解析并保存题目。", 400);
      const prompt = similarPaperPrompt(paper.title, paper.subject, paper.questions);
      const raw = await chatCompletions(
        [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
        { temperature: 0.7 },
      );
      const parsed = parseJsonFromModel<{ title?: string; subject?: string; questions?: unknown }>(raw);
      const timestamp = nowIso();
      const similar: Paper = {
        id: id("p"),
        title: parsed.title || `${paper.title}（相似卷）`,
        subject: parsed.subject || paper.subject,
        createdAt: timestamp,
        updatedAt: timestamp,
        sourceType: "ai",
        sourceName: `由「${paper.title}」生成`,
        extractedText: "",
        questions: toQuestions(parsed.questions),
        isAiGenerated: true,
        similarFromId: paper.id,
      };
      await idbSet("papers", similar);
      return { paper: similar };
    } catch (error) {
      wrap(error);
    }
  },

  startAttempt: async (paperId: string, mode: "practice" | "exam", timerSec?: number | null) => {
    await getPaperOrThrow(paperId);
    const attempt: Attempt = {
      id: id("a"),
      paperId,
      mode,
      startedAt: nowIso(),
      timerSec: typeof timerSec === "number" ? timerSec : null,
      answers: {},
    };
    await idbSet("attempts", attempt);
    return { attempt };
  },

  attempt: async (attemptId: string) => ({ attempt: await getAttemptOrThrow(attemptId) }),

  patchAttempt: async (
    attemptId: string,
    body: {
      answers?: Attempt["answers"];
      finish?: boolean;
      grade?: boolean;
      useAi?: boolean;
      durationSec?: number;
    },
  ) => {
    try {
      const attempt = await getAttemptOrThrow(attemptId);
      const paper = await getPaperOrThrow(attempt.paperId);
      const incoming = (body.answers ?? {}) as Record<string, Partial<AttemptAnswer>>;
      const answers: Record<string, AttemptAnswer> = { ...attempt.answers };
      const finish = Boolean(body.finish);
      const shouldGrade = finish || body.grade === true;
      const useAi = Boolean(body.useAi);

      for (const question of paper.questions) {
        const patch = incoming[question.id];
        if (!patch) continue;
        const current: AttemptAnswer = {
          value: patch.value != null ? String(patch.value) : answers[question.id]?.value ?? "",
          unsure: patch.unsure ?? answers[question.id]?.unsure,
          correct: answers[question.id]?.correct,
          autoGraded: answers[question.id]?.autoGraded,
          score: answers[question.id]?.score,
          maxScore: answers[question.id]?.maxScore,
          comment: answers[question.id]?.comment,
        };
        if (shouldGrade) {
          let graded = gradeAnswer(question.type, current.value, question.answer);
          if (
            useAi &&
            graded.correct === null &&
            (question.type === "short" || question.type === "listening") &&
            current.value.trim()
          ) {
            try {
              const prompt = shortGradePrompt(question.stem, question.answer, current.value);
              const raw = await chatCompletions([
                { role: "system", content: prompt.system },
                { role: "user", content: prompt.user },
              ]);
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
              /* keep non-AI */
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
      if (finish) await collectWrong(paper, answers);
      await idbSet("attempts", next);
      const summary = summarizeAttempt(paper.questions.map((q) => answers[q.id] ?? {}));
      return { attempt: next, summary };
    } catch (error) {
      wrap(error);
    }
  },

  essayScore: async (lang: "zh" | "en", promptText: string, essay: string) => {
    try {
      if (!essay.trim()) throw new ApiError("请先写下作文再评分。", 400);
      const prompt = essayScorePrompt(lang, promptText, essay);
      const raw = await chatCompletions([
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ]);
      const parsed = parseJsonFromModel<EssayScore>(raw);
      if (!parsed.disclaimer) {
        parsed.disclaimer = "这是 AI 辅助评分，不是高考、会考、CET 或其他官方考试成绩，不能作为正式分依据。";
      }
      return parsed;
    } catch (error) {
      wrap(error);
    }
  },

  wrongbook: async (subject?: string, includeMastered = false) => {
    let items = await idbAll<WrongItem>("wrongbook");
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const subjects = [...new Set(items.map((item) => item.subject).filter(Boolean))];
    if (!includeMastered) items = items.filter((item) => !item.mastered);
    if (subject) items = items.filter((item) => item.subject === subject);
    return { items, subjects };
  },

  masterWrong: async (itemId: string, mastered: boolean) => {
    const item = await idbGet<WrongItem>("wrongbook", itemId);
    if (!item) throw new ApiError("错题不存在。", 404);
    const next = { ...item, mastered, updatedAt: nowIso() };
    await idbSet("wrongbook", next);
    return { item: next };
  },

  deleteWrong: async (itemId: string) => {
    const item = await idbGet<WrongItem>("wrongbook", itemId);
    if (!item) throw new ApiError("错题不存在。", 404);
    await idbDelete("wrongbook", itemId);
    return { ok: true };
  },
};

async function applyKeyText(paperId: string, text: string) {
  const paper = await getPaperOrThrow(paperId);
  if (!text.trim()) throw new ApiError("请上传或粘贴答案文本。", 400);
  const key = parseAnswerKey(text);
  const questions = applyAnswerKey(paper.questions, key).map((q, i) => ({
    ...paper.questions[i]!,
    answer: q.answer ?? paper.questions[i]!.answer,
    answerSource: q.answer ? ("key" as const) : paper.questions[i]!.answerSource,
  }));
  const next = { ...paper, questions, updatedAt: nowIso() };
  await idbSet("papers", next);
  return { paper: next };
}
