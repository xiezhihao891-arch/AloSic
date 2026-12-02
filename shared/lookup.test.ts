import { describe, expect, it } from "vitest";
import {
  clipMaterials,
  findHubTermLinks,
  joinExtractedMaterials,
  lookupHref,
  mergeLookupLinks,
  suggestRelatedHubs,
  topicFromMaterials,
} from "./lookup.ts";
import type { HubCatalogItem } from "./lookup.ts";

const bio: HubCatalogItem = {
  id: "hub_bio",
  title: "人教版高中生物必修二",
  topic: "高中生物遗传与进化",
  summary: "由易到难学习遗传定律与进化思想。",
  modules: [
    { id: "mod_1", order: 0, title: "孟德尔豌豆杂交实验", goal: "能说出分离定律", body: "分离定律用豌豆的性状分离来说明。" },
    { id: "mod_2", order: 1, title: "DNA 是主要的遗传物质", goal: "能说明 DNA 的作用", body: "染色体上的 DNA 携带遗传信息。" },
  ],
};

const math: HubCatalogItem = {
  id: "hub_math",
  title: "线性代数入门",
  topic: "线性代数",
  modules: [{ id: "mod_m", order: 0, title: "矩阵乘法", goal: "会计算两矩阵相乘", body: "把行与列对应相乘再相加。" }],
};

describe("findHubTermLinks", () => {
  it("links a term to the matching hub step and can list several hubs", () => {
    const dna = findHubTermLinks("DNA", [bio, math]);
    expect(dna[0]?.hubId).toBe("hub_bio");
    expect(dna[0]?.moduleId).toBe("mod_2");
    expect(dna[0]?.moduleTitle).toMatch(/遗传物质/);
    expect(lookupHref(dna[0]!)).toBe("/hubs/hub_bio/learn/mod_2");

    const both = findHubTermLinks("计算", [bio, math]);
    const ids = new Set(both.map((item) => item.hubId));
    expect(ids.has("hub_math")).toBe(true);
  });

  it("says nothing matches when the term is absent from every hub", () => {
    expect(findHubTermLinks("光合作用", [bio, math])).toEqual([]);
  });

  it("suggests a related hub when the term is close to a topic but not yet in the path", () => {
    const empty = findHubTermLinks("进化论", [bio, math]);
    expect(empty).toEqual([]);
    const suggestions = suggestRelatedHubs("进化论", [bio, math], empty);
    expect(suggestions.some((item) => item.hubId === "hub_bio")).toBe(true);
    expect(suggestions.every((item) => item.where === "related")).toBe(true);
  });

  it("includes a note hit and drops unknown hubs from the model merge", () => {
    const notes = [{ hubId: "hub_math", text: "今天复习了矩阵乘法里的行向量。", moduleId: "mod_m" }];
    const lexical = findHubTermLinks("行向量", [bio, math], notes);
    expect(lexical[0]?.where).toBe("note");
    const merged = mergeLookupLinks(
      lexical,
      [
        { hubId: "hub_math", moduleId: "mod_m", role: "用来做矩阵的一行" },
        { hubId: "hub_invented", role: "不应出现" },
      ],
      [bio, math],
    );
    expect(merged.some((item) => item.hubId === "hub_invented")).toBe(false);
    expect(merged.find((item) => item.hubId === "hub_math")?.role).toBe("用来做矩阵的一行");
  });
});

describe("upload materials for a new hub", () => {
  it("joins several files into one source and derives a topic", () => {
    const text = joinExtractedMaterials([
      { name: "page1.jpg", text: "第一章 光合作用\n绿色植物把光能转化为化学能。" },
      { name: "page2.jpg", text: "光反应发生在类囊体薄膜上。" },
      { name: "empty.pdf", text: "  " },
    ]);
    expect(text).toMatch(/page1\.jpg/);
    expect(text).toMatch(/page2\.jpg/);
    expect(text).not.toMatch(/empty\.pdf/);
    expect(topicFromMaterials(text, ["notes.docx"])).toBe("第一章 光合作用");
    expect(clipMaterials("abcd", 3)).toMatch(/截断/);
  });
});
