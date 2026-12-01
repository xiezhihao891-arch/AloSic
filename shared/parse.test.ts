import { describe, expect, it } from "vitest";
import { applyAnswerKey, parseAnswerKey, parseExamText } from "./parse.ts";

const SAMPLE = `
高一化学练习卷（物质的量）

一、选择题（每题 2 分）
1. 下列物质中，含有 1 mol 氧原子的是（　）
A. 1 mol H2O
B. 0.5 mol O2
C. 1 mol CO2
D. 0.5 mol H2SO4

2. 下列说法正确的是（多选）
A. 方程式需要配平
B. 质量可以不守恒
C. 原子种类不变
D. 系数可以任意写

二、填空题
3. 化学反应中，______ 守恒。

三、简答题
4. 简述如何配平化学方程式。

四、语文作文
5. 请以“实验室安全”为题写一篇短文。（20 分）

五、英语写作 Writing
6. Write a short paragraph about lab safety.
`.trim();

describe("parseExamText", () => {
  it("splits a Chinese paper into typed questions", () => {
    const result = parseExamText(SAMPLE);
    expect(result.questions).toHaveLength(6);
    expect(result.questions[0]!.type).toBe("single");
    expect(result.questions[0]!.options).toHaveLength(4);
    expect(result.questions[0]!.stem).toMatch(/氧原子/);
    expect(result.questions[0]!.points).toBe(2);
    expect(result.questions[1]!.type).toBe("multiple");
    expect(result.questions[2]!.type).toBe("fill");
    expect(result.questions[3]!.type).toBe("short");
    expect(result.questions[4]!.type).toBe("essay");
    expect(result.questions[4]!.essayLang).toBe("zh");
    expect(result.questions[4]!.points).toBe(20);
    expect(result.questions[5]!.type).toBe("essay");
    expect(result.questions[5]!.essayLang).toBe("en");
    expect(result.sections.length).toBeGreaterThanOrEqual(4);
  });

  it("keeps a title from the header", () => {
    const result = parseExamText(SAMPLE);
    expect(result.title).toMatch(/化学练习卷/);
  });
});

describe("parseAnswerKey", () => {
  it("reads numbered answers", () => {
    const key = parseAnswerKey("1. B\n2. AC\n3. 质量\n4. 先配平原子个数");
    expect(key).toEqual([
      { number: 1, answer: "B" },
      { number: 2, answer: "AC" },
      { number: 3, answer: "质量" },
      { number: 4, answer: "先配平原子个数" },
    ]);
  });

  it("applies answers by question order", () => {
    const parsed = parseExamText(SAMPLE);
    const withKey = applyAnswerKey(parsed.questions, parseAnswerKey("1.B\n2.AC\n3.质量"));
    expect(withKey[0]!.answer).toBe("B");
    expect(withKey[2]!.answer).toBe("质量");
  });
});
