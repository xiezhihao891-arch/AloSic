import type {
  Attempt,
  EssayScore,
  Paper,
  ProviderInfo,
  Question,
  SettingsPublic,
  WrongItem,
} from "@shared/types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `请求失败（${response.status}）`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export const api = {
  health: () => request<{ ok: boolean; dataDir: string }>("/api/health"),
  providers: () => request<{ providers: ProviderInfo[] }>("/api/providers"),
  settings: () => request<SettingsPublic>("/api/settings"),
  saveSettings: (body: { preset?: string; baseUrl?: string; model?: string; apiKey?: string }) =>
    request<SettingsPublic>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  extract: async (file: File, useAiVision: boolean) => {
    const form = new FormData();
    form.append("file", file);
    form.append("useAiVision", String(useAiVision));
    return request<{ text: string; kind: string; notes: string[]; filename: string }>("/api/extract", {
      method: "POST",
      body: form,
    });
  },
  parse: (text: string, useAi: boolean) =>
    request<{ title: string; subject: string; questions: Question[]; source: string }>("/api/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, useAi }),
    }),
  papers: () =>
    request<{
      papers: Array<{
        id: string;
        title: string;
        subject: string;
        updatedAt: string;
        questionCount: number;
        isAiGenerated?: boolean;
        hasListening?: boolean;
        sourceType: string;
      }>;
    }>("/api/papers"),
  paper: (id: string) => request<{ paper: Paper }>(`/api/papers/${id}`),
  createPaper: (body: Partial<Paper>) =>
    request<{ paper: Paper }>("/api/papers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  patchPaper: (id: string, body: Partial<Paper>) =>
    request<{ paper: Paper }>(`/api/papers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deletePaper: (id: string) => request<{ ok: boolean }>(`/api/papers/${id}`, { method: "DELETE" }),
  answersFromText: (id: string, text: string) =>
    request<{ paper: Paper }>(`/api/papers/${id}/answers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "key", text }),
    }),
  answersFromFile: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    form.append("source", "key");
    return request<{ paper: Paper }>(`/api/papers/${id}/answers`, { method: "POST", body: form });
  },
  answersFromAi: (id: string) =>
    request<{ paper: Paper }>(`/api/papers/${id}/answers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "ai" }),
    }),
  uploadListening: (id: string, file: File, replayLimit: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("replayLimit", replayLimit);
    return request<{ paper: Paper }>(`/api/papers/${id}/listening`, { method: "POST", body: form });
  },
  similar: (id: string) =>
    request<{ paper: Paper }>(`/api/papers/${id}/similar`, { method: "POST" }),
  startAttempt: (paperId: string, mode: "practice" | "exam", timerSec?: number | null) =>
    request<{ attempt: Attempt }>("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paperId, mode, timerSec }),
    }),
  attempt: (id: string) => request<{ attempt: Attempt }>(`/api/attempts/${id}`),
  patchAttempt: (
    id: string,
    body: {
      answers?: Attempt["answers"];
      finish?: boolean;
      grade?: boolean;
      useAi?: boolean;
      durationSec?: number;
    },
  ) =>
    request<{ attempt: Attempt; summary?: { total: number; graded: number; correct: number; ungraded: number } }>(
      `/api/attempts/${id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    ),
  essayScore: (lang: "zh" | "en", prompt: string, essay: string) =>
    request<EssayScore>("/api/essay-score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang, prompt, essay }),
    }),
  wrongbook: (subject?: string, includeMastered = false) => {
    const params = new URLSearchParams();
    if (subject) params.set("subject", subject);
    if (includeMastered) params.set("includeMastered", "true");
    const q = params.toString();
    return request<{ items: WrongItem[]; subjects: string[] }>(`/api/wrongbook${q ? `?${q}` : ""}`);
  },
  masterWrong: (id: string, mastered: boolean) =>
    request<{ item: WrongItem }>(`/api/wrongbook/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mastered }),
    }),
  deleteWrong: (id: string) => request<{ ok: boolean }>(`/api/wrongbook/${id}`, { method: "DELETE" }),
};

export function formatTime(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function typeLabel(type: string) {
  const map: Record<string, string> = {
    single: "单选",
    multiple: "多选",
    fill: "填空",
    short: "简答",
    essay: "作文",
    listening: "听力",
  };
  return map[type] ?? type;
}
