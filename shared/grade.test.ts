import { describe, expect, it } from "vitest";
import {
  gradeAnswer,
  gradeChoice,
  gradeFill,
  parseChoiceLetters,
  splitAcceptableAnswers,
  summarizeAttempt,
} from "./grade.ts";

describe("parseChoiceLetters", () => {
  it("reads Latin and full-width letters", () => {
    expect(parseChoiceLetters("Ｂ")).toEqual(["B"]);
    expect(parseChoiceLetters("A、C")).toEqual(["A", "C"]);
    expect(parseChoiceLetters("选BD")).toEqual(["B", "D"]);
  });
});

describe("gradeChoice", () => {
  it("grades single choice", () => {
    expect(gradeChoice("single", "B", "B")).toBe(true);
    expect(gradeChoice("single", "b.", "B")).toBe(true);
    expect(gradeChoice("single", "A", "B")).toBe(false);
    expect(gradeChoice("single", "AB", "B")).toBe(false);
  });

  it("grades multiple choice regardless of order", () => {
    expect(gradeChoice("multiple", "CA", "AC")).toBe(true);
    expect(gradeChoice("multiple", "A C", "AC")).toBe(true);
    expect(gradeChoice("multiple", "AB", "AC")).toBe(false);
  });
});

describe("gradeFill", () => {
  it("accepts alternative answers", () => {
    expect(gradeFill("质量", "质量 / 物质的量")).toBe(true);
    expect(gradeFill("物质的量", "质量或物质的量")).toBe(true);
    expect(gradeFill("体积", "质量 / 物质的量")).toBe(false);
  });

  it("ignores spaces and punctuation", () => {
    expect(gradeFill("H2O", "H₂O")).toBe(false); // subscripts differ; we don't fold subscripts
    expect(gradeFill("牛顿第一定律", "牛顿第一定律。")).toBe(true);
  });
});

describe("splitAcceptableAnswers", () => {
  it("splits common Chinese delimiters", () => {
    expect(splitAcceptableAnswers("质量／摩尔质量")).toEqual(["质量", "摩尔质量"]);
  });
});

describe("gradeAnswer", () => {
  it("auto-grades objective items", () => {
    expect(gradeAnswer("single", "C", "C").correct).toBe(true);
    expect(gradeAnswer("fill", "细胞", "细胞").autoGraded).toBe(true);
  });

  it("does not auto-fail short answers that merely differ in wording", () => {
    const result = gradeAnswer("short", "因为质量守恒", "反应前后质量相等");
    expect(result.autoGraded).toBe(false);
    expect(result.correct).toBeNull();
  });

  it("passes short answers on exact normalized match", () => {
    expect(gradeAnswer("short", "质量守恒", "质量守恒").correct).toBe(true);
  });

  it("never auto-grades essays", () => {
    const result = gradeAnswer("essay", "Long essay text", "scoring points");
    expect(result.autoGraded).toBe(false);
    expect(result.correct).toBeNull();
  });

  it("marks empty answers wrong", () => {
    expect(gradeAnswer("single", "  ", "A").correct).toBe(false);
  });
});

describe("summarizeAttempt", () => {
  it("counts graded and ungraded", () => {
    expect(
      summarizeAttempt([{ correct: true }, { correct: false }, { correct: null }]),
    ).toEqual({ total: 3, graded: 2, correct: 1, ungraded: 1 });
  });
});
