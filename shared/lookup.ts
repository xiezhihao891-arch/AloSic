import type { Hub, Note } from "./learn.ts";

export interface HubCatalogItem {
  id: string;
  title: string;
  topic: string;
  summary?: string;
  modules: Array<{ id: string; order: number; title: string; goal: string; body?: string }>;
  outline?: Array<{ title: string; goal: string }>;
}

export interface NoteCatalogItem {
  hubId: string;
  text: string;
  moduleId?: string;
}

export type HubLinkWhere = "title" | "topic" | "module" | "goal" | "body" | "outline" | "note" | "related";

export interface HubTermLink {
  hubId: string;
  hubTitle: string;
  hubTopic: string;
  moduleId?: string;
  moduleTitle?: string;
  moduleOrder?: number;
  where: HubLinkWhere;
  excerpt: string;
  score: number;
  role?: string;
}

export function normalizeLookupTerm(term: string): string {
  return term.replace(/\s+/g, " ").trim().toLowerCase();
}

export function textMatchesTerm(text: string, term: string): boolean {
  const needle = normalizeLookupTerm(term);
  const hay = text.replace(/\s+/g, " ").trim().toLowerCase();
  if (!needle || !hay) return false;
  if (hay === needle || hay.includes(needle)) return true;
  if (/^[a-z0-9][a-z0-9\-']*$/i.test(needle)) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(hay);
  }
  return false;
}

function excerptAround(text: string, term: string, max = 80): string {
  const hay = text.replace(/\s+/g, " ").trim();
  const lower = hay.toLowerCase();
  const needle = normalizeLookupTerm(term);
  const at = lower.indexOf(needle);
  if (at < 0) return hay.slice(0, max);
  const start = Math.max(0, at - 16);
  const slice = hay.slice(start, start + max);
  return `${start > 0 ? "…" : ""}${slice}${start + max < hay.length ? "…" : ""}`;
}

function pushLink(list: HubTermLink[], link: HubTermLink) {
  const key = `${link.hubId}::${link.moduleId ?? ""}`;
  const existing = list.find((item) => `${item.hubId}::${item.moduleId ?? ""}` === key);
  if (!existing) {
    list.push(link);
    return;
  }
  if (link.score > existing.score) {
    existing.where = link.where;
    existing.excerpt = link.excerpt;
    existing.score = link.score;
    existing.moduleId = link.moduleId ?? existing.moduleId;
    existing.moduleTitle = link.moduleTitle ?? existing.moduleTitle;
    existing.moduleOrder = link.moduleOrder ?? existing.moduleOrder;
  }
}

export function hubsToCatalog(hubs: Array<Pick<Hub, "id" | "title" | "topic" | "summary" | "modules" | "outline">>): HubCatalogItem[] {
  return hubs.map((hub) => ({
    id: hub.id,
    title: hub.title,
    topic: hub.topic,
    summary: hub.summary,
    modules: hub.modules.map((mod) => ({
      id: mod.id,
      order: mod.order,
      title: mod.title,
      goal: mod.goal,
      body: mod.body,
    })),
    outline: hub.outline,
  }));
}

export function findHubTermLinks(
  term: string,
  hubs: HubCatalogItem[],
  notes: NoteCatalogItem[] = [],
): HubTermLink[] {
  const needle = normalizeLookupTerm(term);
  if (!needle) return [];
  const shortCjk = /^[\u4e00-\u9fff]$/.test(needle);
  const links: HubTermLink[] = [];

  for (const hub of hubs) {
    if (textMatchesTerm(hub.title, needle)) {
      pushLink(links, {
        hubId: hub.id,
        hubTitle: hub.title,
        hubTopic: hub.topic,
        where: "title",
        excerpt: excerptAround(hub.title, needle),
        score: 100,
      });
    } else if (textMatchesTerm(hub.topic, needle)) {
      pushLink(links, {
        hubId: hub.id,
        hubTitle: hub.title,
        hubTopic: hub.topic,
        where: "topic",
        excerpt: excerptAround(hub.topic, needle),
        score: 90,
      });
    } else if (hub.summary && textMatchesTerm(hub.summary, needle) && !shortCjk) {
      pushLink(links, {
        hubId: hub.id,
        hubTitle: hub.title,
        hubTopic: hub.topic,
        where: "topic",
        excerpt: excerptAround(hub.summary, needle),
        score: 50,
      });
    }

    for (const mod of hub.modules) {
      if (textMatchesTerm(mod.title, needle)) {
        pushLink(links, {
          hubId: hub.id,
          hubTitle: hub.title,
          hubTopic: hub.topic,
          moduleId: mod.id,
          moduleTitle: mod.title,
          moduleOrder: mod.order,
          where: "module",
          excerpt: excerptAround(mod.title, needle),
          score: 80,
        });
      } else if (textMatchesTerm(mod.goal, needle)) {
        pushLink(links, {
          hubId: hub.id,
          hubTitle: hub.title,
          hubTopic: hub.topic,
          moduleId: mod.id,
          moduleTitle: mod.title,
          moduleOrder: mod.order,
          where: "goal",
          excerpt: excerptAround(mod.goal, needle),
          score: 60,
        });
      } else if (!shortCjk && mod.body && textMatchesTerm(mod.body, needle)) {
        pushLink(links, {
          hubId: hub.id,
          hubTitle: hub.title,
          hubTopic: hub.topic,
          moduleId: mod.id,
          moduleTitle: mod.title,
          moduleOrder: mod.order,
          where: "body",
          excerpt: excerptAround(mod.body, needle),
          score: 40,
        });
      }
    }

    for (const item of hub.outline ?? []) {
      if (shortCjk) continue;
      if (textMatchesTerm(item.title, needle) || textMatchesTerm(item.goal, needle)) {
        pushLink(links, {
          hubId: hub.id,
          hubTitle: hub.title,
          hubTopic: hub.topic,
          moduleTitle: item.title,
          where: "outline",
          excerpt: excerptAround(`${item.title} ${item.goal}`, needle),
          score: 55,
        });
      }
    }
  }

  for (const note of notes) {
    if (shortCjk || !textMatchesTerm(note.text, needle)) continue;
    const hub = hubs.find((item) => item.id === note.hubId);
    if (!hub) continue;
    const mod = note.moduleId ? hub.modules.find((item) => item.id === note.moduleId) : undefined;
    pushLink(links, {
      hubId: hub.id,
      hubTitle: hub.title,
      hubTopic: hub.topic,
      moduleId: mod?.id,
      moduleTitle: mod?.title,
      moduleOrder: mod?.order,
      where: "note",
      excerpt: excerptAround(note.text, needle),
      score: 35,
    });
  }

  return links.sort((a, b) => b.score - a.score || a.hubTitle.localeCompare(b.hubTitle, "zh")).slice(0, 16);
}

export function suggestRelatedHubs(term: string, hubs: HubCatalogItem[], already: HubTermLink[]): HubTermLink[] {
  const linked = new Set(already.map((item) => item.hubId));
  const needle = normalizeLookupTerm(term);
  if (needle.length < 2) return [];
  const extra: HubTermLink[] = [];
  for (const hub of hubs) {
    if (linked.has(hub.id)) continue;
    const hay = `${hub.title} ${hub.topic} ${hub.summary ?? ""}`;
    const related = needle.length >= 2 && (hay.includes(needle.slice(0, 2)) || needle.includes(normalizeLookupTerm(hub.topic).slice(0, 2)));
    if (!related) continue;
    extra.push({
      hubId: hub.id,
      hubTitle: hub.title,
      hubTopic: hub.topic,
      where: "related",
      excerpt: hub.summary || hub.topic,
      score: 20,
    });
  }
  return extra.slice(0, 4);
}

export function mergeLookupLinks(
  lexical: HubTermLink[],
  model: Array<{ hubId: string; moduleId?: string; role?: string }>,
  catalog: HubCatalogItem[],
): HubTermLink[] {
  const byHub = new Map(catalog.map((hub) => [hub.id, hub]));
  const merged = lexical.map((item) => ({ ...item }));
  for (const row of model) {
    const hub = byHub.get(row.hubId);
    if (!hub) continue;
    const mod = row.moduleId ? hub.modules.find((item) => item.id === row.moduleId) : undefined;
    const existing = merged.find((item) => item.hubId === hub.id && (item.moduleId ?? "") === (mod?.id ?? row.moduleId ?? ""));
    if (existing) {
      if (row.role) existing.role = row.role;
      continue;
    }
    const sameHub = merged.find((item) => item.hubId === hub.id && !mod);
    if (sameHub && !mod) {
      if (row.role) sameHub.role = row.role;
      continue;
    }
    merged.push({
      hubId: hub.id,
      hubTitle: hub.title,
      hubTopic: hub.topic,
      moduleId: mod?.id,
      moduleTitle: mod?.title,
      moduleOrder: mod?.order,
      where: "related",
      excerpt: mod?.goal || hub.summary || hub.topic,
      score: 30,
      role: row.role,
    });
  }
  return merged.sort((a, b) => b.score - a.score);
}

export function lookupHref(link: Pick<HubTermLink, "hubId" | "moduleId">): string {
  if (link.moduleId) return `/hubs/${link.hubId}/learn/${link.moduleId}`;
  return `/hubs/${link.hubId}`;
}

export function joinExtractedMaterials(files: Array<{ name: string; text: string }>): string {
  return files
    .map((file) => {
      const text = file.text.trim();
      if (!text) return "";
      return `======= 文件：${file.name.trim() || "未命名"} =======\n${text}`;
    })
    .filter(Boolean)
    .join("\n\n");
}

export function topicFromMaterials(text: string, fileNames: string[] = []): string {
  const firstLine = text
    .split("\n")
    .map((line) => line.replace(/^======= 文件：.*=======$/, "").trim())
    .find((line) => line.length >= 2 && line.length <= 40);
  if (firstLine) return firstLine.slice(0, 80);
  const fromName = (fileNames[0] || "").replace(/\.[^.]+$/, "").trim();
  return (fromName || "来自上传资料").slice(0, 80);
}

export function clipMaterials(text: string, maxChars = 12000): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n…（后续内容已截断，整理路径时以以上资料为主。）`;
}
