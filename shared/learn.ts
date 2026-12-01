export type HubStatus = "retrieving" | "building" | "ready" | "error";

export type CheckType = "single" | "short" | "fill";

export interface SourceRef {
  title: string;
  url: string;
  snippet: string;
  lang?: string;
  provider: "baidu_baike" | "youdao" | "wikipedia" | "wikidata";
}

export interface LessonCheck {
  type: CheckType;
  prompt: string;
  options?: string[];
  answer?: string;
  hint?: string;
}

export interface LessonModule {
  id: string;
  order: number;
  title: string;
  goal: string;
  body: string;
  check: LessonCheck;
  sources: SourceRef[];
}

export interface CheckRecord {
  moduleId: string;
  passed: boolean;
  userAnswer: string;
  at: string;
  comment?: string;
}

export interface HubProgress {
  currentIndex: number;
  unlockedIndex: number;
  completed: string[];
  weakPoints: string[];
  checks: CheckRecord[];
  mastery: number;
}

export interface Hub {
  id: string;
  topic: string;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  status: HubStatus;
  errorMessage?: string;
  retrievalNote?: string;
  sources: SourceRef[];
  modules: LessonModule[];
  progress: HubProgress;
}

export interface Note {
  id: string;
  hubId: string;
  text: string;
  createdAt: string;
  updatedAt: string;
  source: "lesson" | "ask" | "exam" | "manual";
  moduleId?: string;
}

export interface ExamQuestion {
  id: string;
  type: CheckType;
  stem: string;
  options?: string[];
  answer?: string;
  explanation?: string;
  moduleTitle?: string;
}

export interface ExamAnswer {
  value: string;
  correct?: boolean | null;
  autoGraded?: boolean;
  score?: number | null;
  maxScore?: number;
  comment?: string;
}

export interface Exam {
  id: string;
  hubId: string;
  createdAt: string;
  finishedAt?: string;
  questions: ExamQuestion[];
  answers: Record<string, ExamAnswer>;
  score?: number;
  maxScore?: number;
  comment?: string;
}

export interface AskMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface AskThread {
  id: string;
  hubId: string;
  updatedAt: string;
  messages: AskMessage[];
}

export function emptyProgress(): HubProgress {
  return {
    currentIndex: 0,
    unlockedIndex: 0,
    completed: [],
    weakPoints: [],
    checks: [],
    mastery: 0,
  };
}

export function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[，。！？、；：""''《》\s]+/g, "")
    .replace(/[ａ-ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

export function gradeObjective(expected: string | undefined, given: string, type: CheckType): boolean | null {
  if (type === "short") return null;
  if (!expected) return null;
  const a = normalizeAnswer(expected);
  const b = normalizeAnswer(given);
  if (!b) return false;
  if (a === b) return true;
  const parts = expected.split(/[\/／,，;；|]+/).map((p) => normalizeAnswer(p)).filter(Boolean);
  return parts.includes(b);
}

export function computeMastery(progress: Pick<HubProgress, "completed" | "weakPoints">, moduleCount: number, examBest?: number | null): number {
  if (moduleCount <= 0) return 0;
  const completedRatio = Math.min(1, progress.completed.length / moduleCount);
  const weak = progress.weakPoints.length;
  const weakPenalty = Math.min(0.25, (weak / moduleCount) * 0.25);
  const exam = typeof examBest === "number" && Number.isFinite(examBest) ? Math.min(1, Math.max(0, examBest)) : 0;
  const raw = completedRatio * 0.7 + exam * 0.2 + (1 - weakPenalty) * 0.1;
  return Math.max(0, Math.min(100, Math.round(raw * 100)));
}

export function canOpenModule(progress: HubProgress, index: number): boolean {
  return index >= 0 && index <= progress.unlockedIndex;
}

export function applyCheckResult(
  progress: HubProgress,
  module: Pick<LessonModule, "id" | "order" | "title">,
  moduleCount: number,
  passed: boolean,
  userAnswer: string,
  at: string,
  comment?: string,
  examBest?: number | null,
): HubProgress {
  const checks = [
    ...progress.checks.filter((item) => !(item.moduleId === module.id && item.at === at)),
    { moduleId: module.id, passed, userAnswer, at, comment },
  ];
  const completed = new Set(progress.completed);
  const weak = new Set(progress.weakPoints);
  let unlockedIndex = progress.unlockedIndex;
  if (passed) {
    completed.add(module.id);
    weak.delete(module.title);
    unlockedIndex = Math.max(unlockedIndex, Math.min(moduleCount - 1, module.order + 1));
  } else {
    weak.add(module.title);
  }
  const next: HubProgress = {
    currentIndex: passed ? Math.min(moduleCount - 1, module.order + 1) : module.order,
    unlockedIndex,
    completed: [...completed],
    weakPoints: [...weak],
    checks,
    mastery: 0,
  };
  next.mastery = computeMastery(next, moduleCount, examBest);
  return next;
}

export function bindModuleSources(cited: Array<{ title?: string; url?: string }> | undefined, catalog: SourceRef[]): SourceRef[] {
  if (!cited?.length) return [];
  const byTitle = new Map(catalog.map((s) => [normalizeAnswer(s.title), s]));
  const byUrl = new Map(catalog.map((s) => [s.url, s]));
  const out: SourceRef[] = [];
  const seen = new Set<string>();
  for (const item of cited) {
    const url = typeof item.url === "string" ? item.url.trim() : "";
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const match = (url && byUrl.get(url)) || (title && byTitle.get(normalizeAnswer(title)));
    if (!match || seen.has(match.url)) continue;
    seen.add(match.url);
    out.push(match);
  }
  return out;
}

function asText(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function parseCheck(raw: unknown): LessonCheck | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const typeRaw = asText(data.type, "short");
  const type: CheckType = typeRaw === "single" || typeRaw === "choice" || typeRaw === "mcq" ? "single" : typeRaw === "fill" ? "fill" : "short";
  const prompt = asText(data.prompt) || asText(data.question) || asText(data.stem);
  if (!prompt) return null;
  const options = Array.isArray(data.options)
    ? data.options.map((item) => asText(item)).filter(Boolean).slice(0, 6)
    : undefined;
  if (type === "single" && (!options || options.length < 2)) return null;
  return {
    type,
    prompt,
    options,
    answer: asText(data.answer) || asText(data.key) || undefined,
    hint: asText(data.hint) || undefined,
  };
}

export interface ParsedCurriculum {
  title: string;
  summary: string;
  modules: Array<Omit<LessonModule, "id" | "sources"> & { sources: SourceRef[]; cited?: Array<{ title?: string; url?: string }> }>;
}

export function parseCurriculum(raw: unknown, topic: string, catalog: SourceRef[] = []): ParsedCurriculum {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const title = asText(data.title) || asText(data.name) || topic.trim();
  const summary = asText(data.summary) || asText(data.intro) || `围绕「${topic}」由易到难的学习路径。`;
  const list = Array.isArray(data.modules)
    ? data.modules
    : Array.isArray(data.lessons)
      ? data.lessons
      : Array.isArray(raw)
        ? raw
        : [];
  const modules: ParsedCurriculum["modules"] = [];
  list.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const row = item as Record<string, unknown>;
    const moduleTitle = asText(row.title) || `第 ${index + 1} 步`;
    const goal = asText(row.goal) || asText(row.objective) || asText(row.learn) || "理解本步的核心概念。";
    const body = asText(row.body) || asText(row.content) || asText(row.explanation);
    const check = parseCheck(row.check ?? row.quiz);
    if (!body || !check) return;
    const cited = Array.isArray(row.sources) ? (row.sources as Array<{ title?: string; url?: string }>) : [];
    modules.push({
      id: `tmp_${index}`,
      order: modules.length,
      title: moduleTitle,
      goal,
      body,
      check,
      sources: bindModuleSources(cited, catalog),
      cited,
    });
  });
  if (modules.length < 4) {
    throw new Error("模型返回的学习路径过短或格式无法解析，请重试。");
  }
  return { title, summary, modules: modules.slice(0, 16) };
}

export function masteryLabel(mastery: number, completed: number, moduleCount: number): string {
  if (moduleCount <= 0) return "尚未开始";
  if (completed >= moduleCount && mastery >= 85) return "练习已较熟练（应用内评估，不是证书）";
  if (completed >= moduleCount) return "路径已走完，建议针对薄弱点再练";
  if (completed === 0) return "尚未开始";
  return `已完成 ${completed}/${moduleCount} 步`;
}
