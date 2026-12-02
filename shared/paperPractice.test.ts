import { describe, expect, it } from "vitest";
import { gradeAnswer, summarizeAttempt } from "./grade.ts";
import { applyAnswerKey, parseAnswerKey, parseExamText } from "./parse.ts";

const SAMPLE = `高一化学练习卷

一、选择题（每题 2 分）
1. 下列物质中属于纯净物的是（  ）
A. 空气
B. 蒸馏水
C. 牛奶
D. 果汁

2. 下列变化属于化学变化的是（  ）
A. 冰融化
B. 水蒸发
C. 铁生锈
D. 玻璃破碎

二、填空题
3. 氧气的化学式是______。

三、简答题
4. 简述质量守恒定律。
`;

const KEY = `1. B
2. C
3. O2
4. 参加反应的各物质的质量总和等于反应后生成的各物质的质量总和
`;

describe("uploaded paper practice pipeline", () => {
  it("parses a paper, applies an answer key, and auto-grades objective items", () => {
    const parsed = parseExamText(SAMPLE);
    expect(parsed.title).toMatch(/化学/);
    expect(parsed.questions.length).toBeGreaterThanOrEqual(4);
    expect(parsed.questions[0]!.type).toBe("single");
    expect(parsed.questions[2]!.type).toBe("fill");
    expect(parsed.questions[3]!.type).toBe("short");

    const withAnswers = applyAnswerKey(parsed.questions, parseAnswerKey(KEY));
    expect(withAnswers[0]!.answer).toMatch(/B/i);
    expect(withAnswers[1]!.answer).toMatch(/C/i);
    expect(withAnswers[2]!.answer).toMatch(/O2/i);
    expect(withAnswers[3]!.answer).toMatch(/参加反应的各物质的质量总和/);

    const a1 = gradeAnswer(withAnswers[0]!.type, "B", withAnswers[0]!.answer);
    const a2 = gradeAnswer(withAnswers[1]!.type, "A", withAnswers[1]!.answer);
    const a3 = gradeAnswer(withAnswers[2]!.type, "O2", withAnswers[2]!.answer);
    const a4 = gradeAnswer(withAnswers[3]!.type, "参加反应的各物质的质量总和等于反应后生成的各物质的质量总和", withAnswers[3]!.answer);

    expect(a1.correct).toBe(true);
    expect(a1.autoGraded).toBe(true);
    expect(a2.correct).toBe(false);
    expect(a3.correct).toBe(true);
    expect(a4.correct).toBe(true);

    const summary = summarizeAttempt([
      { correct: a1.correct },
      { correct: a2.correct },
      { correct: a3.correct },
      { correct: a4.correct },
    ]);
    expect(summary.correct).toBe(3);
    expect(summary.graded).toBe(4);
  });

  it("leaves a short answer ungraded when wording differs and no exact match", () => {
    const result = gradeAnswer("short", "质量前后相等", "参加反应的各物质的质量总和等于反应后生成的各物质的质量总和");
    expect(result.correct).toBeNull();
    expect(result.autoGraded).toBe(false);
  });
});
