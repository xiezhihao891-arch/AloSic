import { describe, expect, it } from "vitest";
import {
  baiduLemmaUrl,
  buildRetrievalNote,
  isTimeoutLike,
  parseBaiduLemmaCard,
  parseYoudaoJson,
} from "./retrieveParse.ts";

describe("parseBaiduLemmaCard", () => {
  it("reads title, abstract and a real https baike url", () => {
    const source = parseBaiduLemmaCard({
      title: "光合作用",
      key: "光合作用",
      desc: "短描述",
      abstract: "光合作用是绿色植物把光能转化为化学能的过程。",
      newLemmaId: 24205,
      url: "http://baike.baidu.com/view/8885.htm",
    });
    expect(source).toMatchObject({
      title: "光合作用",
      provider: "baidu_baike",
      url: "https://baike.baidu.com/item/%E5%85%89%E5%90%88%E4%BD%9C%E7%94%A8/24205",
    });
    expect(source?.snippet).toContain("光能");
  });

  it("rejects error payloads and empty cards", () => {
    expect(parseBaiduLemmaCard({ errno: 6 })).toBeNull();
    expect(parseBaiduLemmaCard({ title: "x" })).toBeNull();
    expect(parseBaiduLemmaCard(null)).toBeNull();
  });

  it("builds https item urls from lemma ids", () => {
    expect(baiduLemmaUrl("线性代数", 800)).toBe("https://baike.baidu.com/item/%E7%BA%BF%E6%80%A7%E4%BB%A3%E6%95%B0/800");
  });
});

describe("parseYoudaoJson", () => {
  it("uses a dictionary definition and the public result page as the citation", () => {
    const source = parseYoudaoJson(
      {
        newhh: {
          dataList: [{ sense: [{ def: ["绿色植物在阳光下把二氧化碳和水转化成有机物质并放出氧气的过程。"] }], word: "光合作用" }],
        },
      },
      "光合作用",
    );
    expect(source?.provider).toBe("youdao");
    expect(source?.url).toBe("https://www.youdao.com/result?word=%E5%85%89%E5%90%88%E4%BD%9C%E7%94%A8&lang=zh-zh");
    expect(source?.snippet).toContain("有机物质");
  });

  it("does not invent a citation when there is no definition", () => {
    expect(parseYoudaoJson({ baike: { summarys: [{ summary: "多义词" }] } }, "光合作用")).toBeNull();
  });
});

describe("buildRetrievalNote", () => {
  it("explains a fast skip when every source is unreachable", () => {
    const note = buildRetrievalNote([], ["wikipedia:zh：连接超时或无法访问", "百度百科：连接超时或无法访问"]);
    expect(note).toMatch(/短时间/);
    expect(note).toMatch(/没有外部出处/);
    expect(note).not.toMatch(/维基百科、Wikidata 等公开来源检索到可用资料，已改用模型/);
  });

  it("keeps baidu citations and does not pretend wiki was used when wiki timed out", () => {
    const note = buildRetrievalNote(
      [
        {
          title: "光合作用",
          url: "https://baike.baidu.com/item/%E5%85%89%E5%90%88%E4%BD%9C%E7%94%A8/24205",
          snippet: "…",
          provider: "baidu_baike",
        },
      ],
      ["wikipedia:zh：连接超时或无法访问", "wikidata：连接超时或无法访问"],
    );
    expect(note).toMatch(/已跳过且未编造/);
    expect(note).toMatch(/百度百科/);
  });
});

describe("isTimeoutLike", () => {
  it("recognizes aborted fetches", () => {
    const error = new Error("请求超时，请稍后重试。");
    error.name = "AbortError";
    expect(isTimeoutLike(error)).toBe(true);
    expect(isTimeoutLike(new Error("请求失败（403）"))).toBe(false);
  });
});
