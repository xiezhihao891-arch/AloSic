import { describe, expect, it } from "vitest";
import {
  applyCheckResult,
  bindModuleSources,
  canOpenModule,
  computeMastery,
  emptyProgress,
  gradeObjective,
  masteryLabel,
  normalizeAnswer,
  parseCurriculum,
  parseOutline,
  parseWrittenModules,
  planHubResume,
  buildStatusLabel,
  hasMainlandSources,
  type SourceRef,
} from "./learn.ts";

const catalog: SourceRef[] = [
  {
    title: "光合作用",
    url: "https://zh.wikipedia.org/wiki/光合作用",
    snippet: "植物利用光能把二氧化碳和水转化为有机物。",
    provider: "wikipedia",
    lang: "zh",
  },
  {
    title: "Photosynthesis",
    url: "https://en.wikipedia.org/wiki/Photosynthesis",
    snippet: "Process used by plants to convert light energy.",
    provider: "wikipedia",
    lang: "en",
  },
];

describe("normalize and grade", () => {
  it("normalizes punctuation and case", () => {
    expect(normalizeAnswer("  叶绿体。")).toBe("叶绿体");
    expect(normalizeAnswer("Chloroplast")).toBe("chloroplast");
  });

  it("grades objective answers and leaves short answers ungraded", () => {
    expect(gradeObjective("叶绿体", "叶绿体。", "fill")).toBe(true);
    expect(gradeObjective("A / 叶绿体", "叶绿体", "fill")).toBe(true);
    expect(gradeObjective("B", "A", "single")).toBe(false);
    expect(gradeObjective("要点", "我的回答", "short")).toBeNull();
    expect(gradeObjective("叶绿体", "", "fill")).toBe(false);
  });
});

describe("parseCurriculum", () => {
  it("parses a structured path and only keeps real citations", () => {
    const parsed = parseCurriculum(
      {
        title: "光合作用入门",
        summary: "从光到糖。",
        modules: [
          {
            title: "什么是光合作用",
            goal: "能用一句话说出光合作用的作用",
            body: "光合作用是植物把光能转化为化学能的过程。",
            check: { type: "short", prompt: "你能说说光合作用在做什么吗？", answer: "把光能转化为化学能" },
            sources: [{ title: "光合作用" }, { title: "虚构文献", url: "https://evil.example/fake" }],
          },
          {
            title: "需要的原料",
            goal: "记住水和二氧化碳",
            body: "原料是二氧化碳和水，并需要叶绿素。",
            check: {
              type: "single",
              prompt: "下列哪一项是原料？",
              options: ["氮气", "二氧化碳和水", "蛋白质"],
              answer: "二氧化碳和水",
            },
            sources: [{ title: "Photosynthesis" }],
          },
          {
            title: "发生的场所",
            goal: "知道叶绿体",
            body: "主要在叶绿体中进行。",
            check: { type: "fill", prompt: "主要场所是？", answer: "叶绿体" },
          },
          {
            title: "产物",
            goal: "说出有机物和氧气",
            body: "产物通常是糖类和氧气。",
            check: { type: "short", prompt: "产物有哪些？" },
          },
        ],
      },
      "光合作用",
      catalog,
    );
    expect(parsed.title).toBe("光合作用入门");
    expect(parsed.modules).toHaveLength(4);
    expect(parsed.modules[0]!.sources.map((s) => s.url)).toEqual([catalog[0]!.url]);
    expect(parsed.modules[1]!.sources[0]!.title).toBe("Photosynthesis");
  });

  it("rejects paths that are too short or missing checks", () => {
    expect(() => parseCurriculum({ modules: [{ title: "a", body: "b" }] }, "x")).toThrow(/过短|无法解析/);
  });
});

describe("progress and mastery", () => {
  const moduleA = { id: "m0", order: 0, title: "起点" };
  const moduleB = { id: "m1", order: 1, title: "进阶" };

  it("only unlocks the next step after a pass", () => {
    let progress = emptyProgress();
    expect(canOpenModule(progress, 0)).toBe(true);
    expect(canOpenModule(progress, 1)).toBe(false);
    progress = applyCheckResult(progress, moduleA, 4, false, "不对", "2026-01-01T00:00:00.000Z");
    expect(progress.unlockedIndex).toBe(0);
    expect(progress.weakPoints).toContain("起点");
    expect(canOpenModule(progress, 1)).toBe(false);
    progress = applyCheckResult(progress, moduleA, 4, true, "对", "2026-01-01T00:01:00.000Z");
    expect(progress.completed).toContain("m0");
    expect(progress.unlockedIndex).toBe(1);
    expect(canOpenModule(progress, 1)).toBe(true);
    expect(progress.weakPoints).not.toContain("起点");
  });

  it("computes a bounded practice mastery score", () => {
    expect(computeMastery({ completed: [], weakPoints: [] }, 0)).toBe(0);
    expect(computeMastery({ completed: ["a", "b", "c", "d"], weakPoints: [] }, 4, 1)).toBe(100);
    const mid = computeMastery({ completed: ["a", "b"], weakPoints: ["进阶"] }, 4, 0.5);
    expect(mid).toBeGreaterThan(30);
    expect(mid).toBeLessThan(80);
    expect(masteryLabel(90, 4, 4)).toMatch(/不是证书/);
  });
});

describe("bindModuleSources", () => {
  it("drops invented urls and unknown titles", () => {
    const bound = bindModuleSources(
      [
        { title: "光合作用" },
        { title: "不存在的书", url: "https://example.com/made-up" },
      ],
      catalog,
    );
    expect(bound).toHaveLength(1);
    expect(bound[0]!.url).toContain("wikipedia");
  });
});

describe("parseOutline and parseWrittenModules", () => {
  it("parses an outline of 6-12 steps", () => {
    const parsed = parseOutline({
      title: "光合作用入门",
      summary: "由易到难。",
      modules: [
        { title: "光是什么", goal: "能说出光与能量的关系" },
        { title: "叶绿体", goal: "能指出光合作用的场所" },
        { title: "原料与产物", goal: "能列出二氧化碳、水和氧气、有机物" },
        { title: "光反应", goal: "能概述光反应做了什么" },
        { title: "碳反应", goal: "能概述固碳的基本过程" },
        { title: "影响因素", goal: "能举出光照和二氧化碳浓度的影响" },
      ],
    }, "光合作用");
    expect(parsed.title).toBe("光合作用入门");
    expect(parsed.items).toHaveLength(6);
    expect(parsed.items[0]!.goal).toMatch(/光与能量/);
  });

  it("rejects a too-short outline", () => {
    expect(() => parseOutline({ modules: [{ title: "A", goal: "g" }] }, "主题")).toThrow(/过短/);
  });

  it("keeps only a consecutive prefix of written modules and rejects tiny stubs", () => {
    const expected = [
      { title: "第一步", goal: "目标一" },
      { title: "第二步", goal: "目标二" },
    ];
    const body = "这是一段足够长的讲解，用来说明概念、例子和容易混淆的地方。" + "内容补充。".repeat(20);
    const check = { type: "short", prompt: "你能说说吗？", answer: "参考" };
    const written = parseWrittenModules({
      modules: [
        { title: "第一步", goal: "目标一", body, check },
        { title: "第二步", goal: "目标二", body: "太短了", check },
      ],
    }, expected);
    expect(written).toHaveLength(1);
    expect(written[0]!.title).toBe("第一步");
    expect(() => parseWrittenModules({ modules: [{ title: "第一步", body: "短", check }] }, expected)).toThrow(/没有写出/);
  });
});

describe("leave-page and process-death resume", () => {
  it("treats retrieving or building with no in-flight build as resume", () => {
    expect(planHubResume({ status: "retrieving" }, false)).toBe("resume");
    expect(planHubResume({ status: "building" }, false)).toBe("resume");
    expect(buildStatusLabel({ status: "building", buildDetail: "正在写第 3 / 8 步" }, false)).toBe(
      "未完成，点开后会继续整理",
    );
  });

  it("keeps a running build idle in the planner so a second run is not started", () => {
    expect(planHubResume({ status: "building" }, true)).toBe("idle");
    expect(buildStatusLabel({ status: "building", buildStage: "writing", buildDetail: "正在写第 3 / 8 步" }, true)).toBe(
      "正在写第 3 / 8 步",
    );
  });
});

describe("hasMainlandSources", () => {
  it("detects Baidu or Youdao hits so Wikipedia can be skipped", () => {
    expect(hasMainlandSources([{ title: "词条", url: "https://baike.baidu.com/item/x", snippet: "", provider: "baidu_baike" }])).toBe(true);
    expect(hasMainlandSources([{ title: "词条", url: "https://zh.wikipedia.org/wiki/x", snippet: "", provider: "wikipedia" }])).toBe(false);
  });
});
