import fs from "node:fs";
import path from "node:path";
import type {
  Attempt,
  Paper,
  ProviderPreset,
  SettingsPublic,
  WrongItem,
} from "../shared/types.ts";
import { dataDir, ensureDataDirs } from "./paths.ts";

interface SettingsRecord {
  preset: ProviderPreset;
  baseUrl: string;
  model: string;
  apiKey: string;
}

interface Database {
  settings: SettingsRecord;
  papers: Paper[];
  attempts: Attempt[];
  wrongbook: WrongItem[];
}

const DB_FILE = path.join(dataDir, "db.json");

const emptySettings = (): SettingsRecord => ({
  preset: "deepseek",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-chat",
  apiKey: "",
});

function emptyDb(): Database {
  return { settings: emptySettings(), papers: [], attempts: [], wrongbook: [] };
}

let cache: Database | null = null;

function load(): Database {
  if (cache) return cache;
  ensureDataDirs();
  if (!fs.existsSync(DB_FILE)) {
    cache = emptyDb();
    persist();
    return cache;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Partial<Database>;
    cache = {
      settings: { ...emptySettings(), ...(raw.settings ?? {}) },
      papers: raw.papers ?? [],
      attempts: raw.attempts ?? [],
      wrongbook: raw.wrongbook ?? [],
    };
    return cache;
  } catch {
    cache = emptyDb();
    return cache;
  }
}

function persist(): void {
  if (!cache) return;
  ensureDataDirs();
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, DB_FILE);
  try {
    fs.chmodSync(DB_FILE, 0o600);
  } catch {
    /* Windows may ignore chmod */
  }
}

export function getSettingsPublic(): SettingsPublic {
  const s = load().settings;
  const key = s.apiKey ?? "";
  return {
    preset: s.preset,
    baseUrl: s.baseUrl,
    model: s.model,
    hasKey: key.length > 0,
    keyHint: key ? `已保存 · 末四位 ${key.slice(-4)}` : "未填写",
  };
}

export function getSettingsPrivate(): SettingsRecord {
  return { ...load().settings };
}

export function updateSettings(patch: Partial<SettingsRecord>): SettingsPublic {
  const db = load();
  const next = { ...db.settings };
  if (patch.preset) next.preset = patch.preset;
  if (typeof patch.baseUrl === "string") next.baseUrl = patch.baseUrl.trim().replace(/\/+$/, "");
  if (typeof patch.model === "string") next.model = patch.model.trim();
  if (typeof patch.apiKey === "string" && patch.apiKey.trim()) {
    next.apiKey = patch.apiKey.trim();
  }
  db.settings = next;
  persist();
  return getSettingsPublic();
}

export function listPapers(): Paper[] {
  return [...load().papers].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getPaper(id: string): Paper | undefined {
  return load().papers.find((p) => p.id === id);
}

export function upsertPaper(paper: Paper): Paper {
  const db = load();
  const index = db.papers.findIndex((p) => p.id === paper.id);
  if (index >= 0) db.papers[index] = paper;
  else db.papers.unshift(paper);
  persist();
  return paper;
}

export function deletePaper(id: string): boolean {
  const db = load();
  const before = db.papers.length;
  db.papers = db.papers.filter((p) => p.id !== id);
  db.attempts = db.attempts.filter((a) => a.paperId !== id);
  db.wrongbook = db.wrongbook.filter((w) => w.paperId !== id);
  persist();
  return db.papers.length < before;
}

export function listAttempts(paperId?: string): Attempt[] {
  const list = load().attempts;
  return paperId ? list.filter((a) => a.paperId === paperId) : list;
}

export function getAttempt(id: string): Attempt | undefined {
  return load().attempts.find((a) => a.id === id);
}

export function upsertAttempt(attempt: Attempt): Attempt {
  const db = load();
  const index = db.attempts.findIndex((a) => a.id === attempt.id);
  if (index >= 0) db.attempts[index] = attempt;
  else db.attempts.unshift(attempt);
  persist();
  return attempt;
}

export function listWrongbook(): WrongItem[] {
  return [...load().wrongbook].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function upsertWrongItem(item: WrongItem): WrongItem {
  const db = load();
  const index = db.wrongbook.findIndex(
    (w) => w.paperId === item.paperId && w.questionId === item.questionId && !w.mastered,
  );
  if (index >= 0) {
    db.wrongbook[index] = { ...db.wrongbook[index], ...item, id: db.wrongbook[index]!.id };
    persist();
    return db.wrongbook[index]!;
  }
  db.wrongbook.unshift(item);
  persist();
  return item;
}

export function updateWrongItem(id: string, patch: Partial<WrongItem>): WrongItem | undefined {
  const db = load();
  const index = db.wrongbook.findIndex((w) => w.id === id);
  if (index < 0) return undefined;
  db.wrongbook[index] = { ...db.wrongbook[index]!, ...patch, id };
  persist();
  return db.wrongbook[index];
}

export function removeWrongItem(id: string): boolean {
  const db = load();
  const before = db.wrongbook.length;
  db.wrongbook = db.wrongbook.filter((w) => w.id !== id);
  persist();
  return db.wrongbook.length < before;
}

export function dbPath(): string {
  return DB_FILE;
}
