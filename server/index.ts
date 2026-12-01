import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import {
  answerKeyPrompt,
  essayScorePrompt,
  parsePaperPrompt,
  shortGradePrompt,
  similarPaperPrompt,
} from "../shared/prompts.ts";
import { applyAnswerKey, parseAnswerKey, parseExamText } from "../shared/parse.ts";
import { gradeAnswer, isObjectiveType, summarizeAttempt } from "../shared/grade.ts";
import type {
  Attempt,
  AttemptAnswer,
  EssayLang,
  Paper,
  ProviderPreset,
  Question,
  QuestionType,
  WrongItem,
} from "../shared/types.ts";
import { PROVIDERS, QUESTION_TYPES } from "../shared/types.ts";
import { AiConfigError, AiRequestError, chatCompletions, parseJsonFromModel } from "./ai.ts";
import { extractFile, kindFromName } from "./extract.ts";
import { dataDir, ensureDataDirs, filesDir, paperFileDir, safeJoin, tmpDir } from "./paths.ts";
import {
  deletePaper,
  getAttempt,
  getPaper,
  getSettingsPublic,
  listAttempts,
  listPapers,
  listWrongbook,
  removeWrongItem,
  updateSettings,
  updateWrongItem,
  upsertAttempt,
  upsertPaper,
  upsertWrongItem,
} from "./store.ts";
import { asString, id, nowIso } from "./util.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

ensureDataDirs();

const app = express();
const allowedOrigin = process.env.ALOSIC_WEB_ORIGIN ?? "http://localhost:5173";
app.use(
  cors({
    origin: [allowedOrigin, "http://127.0.0.1:5173"],
    credentials: false,
  }),
);
app.use(express.json({ limit: "8mb" }));

const upload = multer({
  dest: tmpDir,
  limits: { fileSize: 40 * 1024 * 1024 },
});

function sendError(res: Response, status: number, message: string) {
  res.status(status).json({ error: message });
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

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, name: "AloSic", dataDir, time: nowIso() });
});

app.get("/api/providers", (_req, res) => {
  res.json({ providers: PROVIDERS });
});

app.get("/api/settings", (_req, res) => {
  res.json(getSettingsPublic());
});

app.put("/api/settings", (req, res) => {
  const body = req.body as {
    preset?: ProviderPreset;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  };
  const preset = body.preset;
  if (preset && !["deepseek", "openai", "custom"].includes(preset)) {
    sendError(res, 400, "未知的服务预设。");
    return;
  }
  const saved = updateSettings({
    preset,
    baseUrl: body.baseUrl,
    model: body.model,
    apiKey: body.apiKey,
  });
  res.json(saved);
});

app.post("/api/extract", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) {
      sendError(res, 400, "请选择要上传的文件。");
      return;
    }
    const original = req.file.originalname || "upload";
    const useAiVision = String(req.body?.useAiVision ?? "") === "true";
    const result = await extractFile(req.file.path, original, req.file.mimetype, { useAiVision });
    await fsp.unlink(req.file.path).catch(() => undefined);
    res.json({
      text: result.text,
      kind: result.kind,
      notes: result.notes,
      filename: original,
    });
  } catch (error) {
    if (req.file?.path) await fsp.unlink(req.file.path).catch(() => undefined);
    next(error);
  }
});

app.post("/api/parse", async (req, res, next) => {
  try {
    const text = asString(req.body?.text);
    if (!text.trim()) {
      sendError(res, 400, "没有可解析的文本。");
      return;
    }
    const useAi = Boolean(req.body?.useAi);
    if (useAi) {
      const prompt = parsePaperPrompt(text);
      const raw = await chatCompletions([
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ]);
      const parsed = parseJsonFromModel<{
        title?: string;
        subject?: string;
        questions?: unknown;
      }>(raw);
      res.json({
        title: parsed.title || parseExamText(text).title,
        subject: parsed.subject || "",
        questions: toQuestions(parsed.questions),
        source: "ai",
      });
      return;
    }
    const parsed = parseExamText(text);
    res.json({
      title: parsed.title,
      subject: "",
      questions: toQuestions(parsed.questions),
      source: "heuristic",
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/papers", (_req, res) => {
  const papers = listPapers().map((paper) => ({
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
  }));
  res.json({ papers });
});

app.get("/api/papers/:id", (req, res) => {
  const paper = getPaper(req.params.id);
  if (!paper) {
    sendError(res, 404, "试卷不存在。");
    return;
  }
  res.json({ paper });
});

app.post("/api/papers", (req, res) => {
  const body = req.body as Partial<Paper>;
  const timestamp = nowIso();
  const paper: Paper = {
    id: id("p"),
    title: asString(body.title) || "未命名试卷",
    subject: asString(body.subject) || "未分类",
    createdAt: timestamp,
    updatedAt: timestamp,
    sourceType: body.sourceType ?? "text",
    sourceName: body.sourceName,
    extractedText: asString(body.extractedText),
    questions: toQuestions(body.questions),
    listening: body.listening ?? null,
    isAiGenerated: Boolean(body.isAiGenerated),
    similarFromId: body.similarFromId,
    notes: body.notes,
  };
  upsertPaper(paper);
  res.status(201).json({ paper });
});

app.patch("/api/papers/:id", (req, res) => {
  const paper = getPaper(req.params.id);
  if (!paper) {
    sendError(res, 404, "试卷不存在。");
    return;
  }
  const body = req.body as Partial<Paper>;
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
  upsertPaper(next);
  res.json({ paper: next });
});

app.delete("/api/papers/:id", async (req, res) => {
  const paper = getPaper(req.params.id);
  if (!paper) {
    sendError(res, 404, "试卷不存在。");
    return;
  }
  deletePaper(paper.id);
  await fsp.rm(path.join(filesDir, paper.id), { recursive: true, force: true }).catch(() => undefined);
  res.json({ ok: true });
});

app.post("/api/papers/:id/answers", upload.single("file"), async (req, res, next) => {
  try {
    const paper = getPaper(req.params.id);
    if (!paper) {
      sendError(res, 404, "试卷不存在。");
      return;
    }
    const source = asString(req.body?.source) || (req.file ? "key" : "ai");
    let questions = paper.questions.map((q) => ({ ...q }));

    if (source === "ai") {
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
    } else {
      let text = asString(req.body?.text);
      if (req.file) {
        const extracted = await extractFile(req.file.path, req.file.originalname, req.file.mimetype);
        text = extracted.text;
        await fsp.unlink(req.file.path).catch(() => undefined);
      }
      if (!text.trim()) {
        sendError(res, 400, "请上传或粘贴答案文本。");
        return;
      }
      const key = parseAnswerKey(text);
      questions = applyAnswerKey(questions, key).map((q, i) => ({
        ...questions[i]!,
        answer: q.answer ?? questions[i]!.answer,
        answerSource: q.answer ? "key" : questions[i]!.answerSource,
      }));
    }

    const next = { ...paper, questions, updatedAt: nowIso() };
    upsertPaper(next);
    res.json({ paper: next });
  } catch (error) {
    if (req.file?.path) await fsp.unlink(req.file.path).catch(() => undefined);
    next(error);
  }
});

const audioUpload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      try {
        cb(null, paperFileDir(String(req.params.id)));
      } catch (error) {
        cb(error as Error, tmpDir);
      }
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase() || ".mp3";
      cb(null, `listening${ext}`);
    },
  }),
  limits: { fileSize: 80 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if ([".mp3", ".wav", ".m4a", ".ogg", ".aac", ".webm"].includes(ext) || (file.mimetype || "").startsWith("audio/")) {
      cb(null, true);
    } else {
      cb(new Error("听力文件请使用 mp3、wav 或 m4a。"));
    }
  },
});

app.post("/api/papers/:id/listening", audioUpload.single("file"), (req, res) => {
  const paper = getPaper(req.params.id);
  if (!paper) {
    sendError(res, 404, "试卷不存在。");
    return;
  }
  if (!req.file) {
    sendError(res, 400, "请上传听力音频。");
    return;
  }
  const limitRaw = req.body?.replayLimit;
  const replayLimit =
    limitRaw === "" || limitRaw === undefined || limitRaw === null
      ? null
      : Math.max(1, Number(limitRaw) || 0) || null;
  const next: Paper = {
    ...paper,
    listening: {
      filename: path.basename(req.file.filename),
      originalName: req.file.originalname,
      replayLimit,
    },
    updatedAt: nowIso(),
  };
  upsertPaper(next);
  res.json({ paper: next });
});

app.get("/api/papers/:id/listening", (req, res) => {
  const paper = getPaper(req.params.id);
  if (!paper?.listening) {
    sendError(res, 404, "这份试卷还没有听力文件。");
    return;
  }
  const filePath = safeJoin(paperFileDir(paper.id), paper.listening.filename);
  if (!fs.existsSync(filePath)) {
    sendError(res, 404, "听力文件已丢失。");
    return;
  }
  res.sendFile(filePath);
});

app.post("/api/papers/:id/similar", async (req, res, next) => {
  try {
    const paper = getPaper(req.params.id);
    if (!paper) {
      sendError(res, 404, "试卷不存在。");
      return;
    }
    if (paper.questions.length === 0) {
      sendError(res, 400, "原卷还没有题目，请先解析并保存题目。");
      return;
    }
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
    upsertPaper(similar);
    res.status(201).json({ paper: similar });
  } catch (error) {
    next(error);
  }
});

app.post("/api/grade", async (req, res, next) => {
  try {
    const type = req.body?.type as QuestionType;
    const userAnswer = asString(req.body?.userAnswer);
    const officialAnswer = asString(req.body?.officialAnswer) || undefined;
    const stem = asString(req.body?.stem);
    const useAi = Boolean(req.body?.useAi);
    let result = gradeAnswer(type, userAnswer, officialAnswer);
    if (useAi && result.correct === null && (type === "short" || type === "listening")) {
      const prompt = shortGradePrompt(stem, officialAnswer, userAnswer);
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
      res.json({
        correct: Boolean(parsed.correct),
        autoGraded: false,
        score: parsed.score,
        maxScore: parsed.maxScore,
        comment: parsed.comment,
      });
      return;
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post("/api/essay-score", async (req, res, next) => {
  try {
    const lang: EssayLang = req.body?.lang === "en" ? "en" : "zh";
    const promptText = asString(req.body?.prompt);
    const essay = asString(req.body?.essay);
    if (!essay.trim()) {
      sendError(res, 400, "请先写下作文再评分。");
      return;
    }
    const prompt = essayScorePrompt(lang, promptText, essay);
    const raw = await chatCompletions([
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ]);
    const parsed = parseJsonFromModel<{
      total: number;
      max: number;
      dimensions: { name: string; score: number; max: number; comment: string }[];
      comment: string;
      advice: string;
      disclaimer: string;
    }>(raw);
    if (!parsed.disclaimer) {
      parsed.disclaimer =
        "这是 AI 辅助评分，不是高考、会考、CET 或其他官方考试成绩，不能作为正式分依据。";
    }
    res.json(parsed);
  } catch (error) {
    next(error);
  }
});

app.get("/api/attempts", (req, res) => {
  res.json({ attempts: listAttempts(asString(req.query.paperId) || undefined) });
});

app.get("/api/attempts/:id", (req, res) => {
  const attempt = getAttempt(req.params.id);
  if (!attempt) {
    sendError(res, 404, "练习记录不存在。");
    return;
  }
  res.json({ attempt });
});

app.post("/api/attempts", (req, res) => {
  const paper = getPaper(asString(req.body?.paperId));
  if (!paper) {
    sendError(res, 404, "试卷不存在。");
    return;
  }
  const attempt: Attempt = {
    id: id("a"),
    paperId: paper.id,
    mode: req.body?.mode === "exam" ? "exam" : "practice",
    startedAt: nowIso(),
    timerSec: typeof req.body?.timerSec === "number" ? req.body.timerSec : null,
    answers: {},
  };
  upsertAttempt(attempt);
  res.status(201).json({ attempt });
});

function collectWrong(paper: Paper, answers: Record<string, AttemptAnswer>) {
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
      upsertWrongItem(item);
    }
  }
}

app.patch("/api/attempts/:id", async (req, res, next) => {
  try {
    const attempt = getAttempt(req.params.id);
    if (!attempt) {
      sendError(res, 404, "练习记录不存在。");
      return;
    }
    const paper = getPaper(attempt.paperId);
    if (!paper) {
      sendError(res, 404, "试卷不存在。");
      return;
    }
    const incoming = (req.body?.answers ?? {}) as Record<string, Partial<AttemptAnswer>>;
    const useAi = Boolean(req.body?.useAi);
    const finish = Boolean(req.body?.finish);
    const answers: Record<string, AttemptAnswer> = { ...attempt.answers };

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
      if (finish || req.body?.grade === true) {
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
            /* keep non-AI result */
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
      durationSec: typeof req.body?.durationSec === "number" ? req.body.durationSec : attempt.durationSec,
    };
    if (finish) collectWrong(paper, answers);
    upsertAttempt(next);
    const summary = summarizeAttempt(paper.questions.map((q) => answers[q.id] ?? {}));
    res.json({ attempt: next, summary });
  } catch (error) {
    next(error);
  }
});

app.get("/api/wrongbook", (req, res) => {
  const subject = asString(req.query.subject);
  const includeMastered = String(req.query.includeMastered ?? "") === "true";
  let items = listWrongbook();
  if (!includeMastered) items = items.filter((item) => !item.mastered);
  if (subject) items = items.filter((item) => item.subject === subject);
  const subjects = [...new Set(listWrongbook().map((item) => item.subject).filter(Boolean))];
  res.json({ items, subjects });
});

app.patch("/api/wrongbook/:id", (req, res) => {
  const item = updateWrongItem(req.params.id, {
    mastered: Boolean(req.body?.mastered),
    updatedAt: nowIso(),
  });
  if (!item) {
    sendError(res, 404, "错题不存在。");
    return;
  }
  res.json({ item });
});

app.delete("/api/wrongbook/:id", (req, res) => {
  if (!removeWrongItem(req.params.id)) {
    sendError(res, 404, "错题不存在。");
    return;
  }
  res.json({ ok: true });
});

const webDist = path.join(repoRoot, "web", "dist");
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(webDist, "index.html"));
  });
}

app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof AiConfigError) {
    sendError(res, 400, error.message);
    return;
  }
  if (error instanceof AiRequestError) {
    sendError(res, error.status || 502, error.message);
    return;
  }
  if ((error as { code?: string }).code === "LIMIT_FILE_SIZE") {
    sendError(res, 400, "文件过大。试卷请控制在 40 MB 以内，音频请控制在 80 MB 以内。");
    return;
  }
  console.error(error);
  sendError(res, 500, error.message || "服务器出错了。");
});

const port = Number(process.env.ALOSIC_PORT) || 8787;
const host = process.env.ALOSIC_HOST || "127.0.0.1";

export function startServer() {
  return app.listen(port, host, () => {
    console.log(`AloSic 已启动：http://${host}:${port}`);
    console.log(`数据目录：${dataDir}`);
  });
}

const entry = process.argv[1] ? path.basename(process.argv[1]) : "";
if (entry === "index.ts" || entry === "index.js") {
  startServer();
}

export { app };
