export const QUESTION_TYPES = [
  "single",
  "multiple",
  "fill",
  "short",
  "essay",
  "listening",
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number];

export type EssayLang = "zh" | "en";

export type AnswerSource = "user" | "ai" | "key";

export type PaperSourceType = "pdf" | "docx" | "image" | "text" | "ai";

export type ProviderPreset = "deepseek" | "openai" | "custom";

export interface ProviderInfo {
  id: ProviderPreset;
  label: string;
  baseUrl: string;
  defaultModel: string;
  hint: string;
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    defaultModel: "deepseek-flash",
    hint: "中国大陆一般可直连，不必开 VPN。推荐模型 deepseek-flash；也可按你账号可用的名称修改。",
  },
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    hint: "官方 OpenAI。模型名请按你账号可用的名称填写。在中国大陆，api.openai.com 通常无法直连。",
  },
  {
    id: "custom",
    label: "自定义（OpenAI 兼容）",
    baseUrl: "",
    defaultModel: "deepseek-flash",
    hint: "填写任意 OpenAI 兼容服务的 Base URL，例如国内可直连的网关。",
  },
];

export interface SettingsPublic {
  preset: ProviderPreset;
  baseUrl: string;
  model: string;
  hasKey: boolean;
  keyHint: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  stem: string;
  options?: string[];
  answer?: string;
  answerSource?: AnswerSource;
  explanation?: string;
  essayLang?: EssayLang;
  points?: number;
  pageImage?: string;
}

export interface ListeningMeta {
  filename: string;
  originalName: string;
  replayLimit?: number | null;
}

export interface Paper {
  id: string;
  title: string;
  subject: string;
  createdAt: string;
  updatedAt: string;
  sourceType: PaperSourceType;
  sourceName?: string;
  extractedText: string;
  questions: Question[];
  listening?: ListeningMeta | null;
  isAiGenerated?: boolean;
  similarFromId?: string;
  notes?: string;
}

export interface AttemptAnswer {
  value: string;
  correct?: boolean | null;
  unsure?: boolean;
  autoGraded?: boolean;
  score?: number | null;
  maxScore?: number | null;
  comment?: string;
}

export interface Attempt {
  id: string;
  paperId: string;
  mode: "practice" | "exam";
  startedAt: string;
  finishedAt?: string;
  durationSec?: number;
  timerSec?: number | null;
  answers: Record<string, AttemptAnswer>;
}

export interface WrongItem {
  id: string;
  questionId: string;
  paperId: string;
  paperTitle: string;
  subject: string;
  stem: string;
  type: QuestionType;
  officialAnswer?: string;
  lastUserAnswer?: string;
  addedAt: string;
  updatedAt: string;
  mastered: boolean;
  reason: "wrong" | "unsure";
}

export interface EssayScore {
  total: number;
  max: number;
  dimensions: { name: string; score: number; max: number; comment: string }[];
  comment: string;
  advice: string;
  disclaimer: string;
}

export interface ParsedQuestion {
  type: QuestionType;
  stem: string;
  options?: string[];
  answer?: string;
  explanation?: string;
  essayLang?: EssayLang;
  points?: number;
}
