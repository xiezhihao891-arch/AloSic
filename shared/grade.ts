import type { QuestionType } from "./types.ts";

/** Convert full-width ASCII to half-width. */
export function toHalfWidth(input: string): string {
  return input.replace(/[\uFF01-\uFF5E]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
}

export function compact(input: string): string {
  return toHalfWidth(input).replace(/\s+/g, "").trim();
}

/** Letters used as choice keys, preserving order of first appearance. */
export function parseChoiceLetters(input: string): string[] {
  const upper = toHalfWidth(input).toUpperCase();
  const letters = upper.match(/[A-Z]/g) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const letter of letters) {
    if (!seen.has(letter)) {
      seen.add(letter);
      result.push(letter);
    }
  }
  return result.sort();
}

export function normalizeFill(input: string): string {
  return toHalfWidth(input)
    .toLowerCase()
    .replace(/[\s,，。．.；;、]/g, "")
    .trim();
}

export function splitAcceptableAnswers(official: string): string[] {
  return official
    .split(/[/／|｜]|或(?=\S)/g)
    .flatMap((part) => part.split(/[;；]/g))
    .map((part) => part.trim())
    .filter(Boolean);
}

export function gradeFill(userAnswer: string, officialAnswer: string): boolean {
  const user = normalizeFill(userAnswer);
  if (!user) return false;
  const accepts = splitAcceptableAnswers(officialAnswer).map(normalizeFill);
  return accepts.includes(user);
}

export function gradeChoice(
  type: "single" | "multiple",
  userAnswer: string,
  officialAnswer: string,
): boolean {
  const user = parseChoiceLetters(userAnswer);
  const official = parseChoiceLetters(officialAnswer);
  if (user.length === 0 || official.length === 0) return false;
  if (type === "single") {
    return user.length === 1 && official.includes(user[0]!);
  }
  return user.join("") === official.join("");
}

export type ObjectiveType = "single" | "multiple" | "fill";

export function isObjectiveType(type: QuestionType): type is ObjectiveType {
  return type === "single" || type === "multiple" || type === "fill";
}

export interface GradeResult {
  correct: boolean | null;
  autoGraded: boolean;
  reason?: string;
}

/**
 * Grade an answer when an official / AI key is present.
 * Short answers only auto-pass on a strict normalized match; otherwise left for AI or manual review.
 * Essays are never auto-graded here.
 */
export function gradeAnswer(
  type: QuestionType,
  userAnswer: string,
  officialAnswer?: string,
): GradeResult {
  const user = (userAnswer ?? "").trim();
  const official = (officialAnswer ?? "").trim();
  if (!user) {
    return { correct: false, autoGraded: true, reason: "empty" };
  }
  if (!official) {
    if (type === "essay" || type === "short" || type === "listening") {
      return { correct: null, autoGraded: false, reason: "no-key" };
    }
    return { correct: null, autoGraded: false, reason: "no-key" };
  }
  if (type === "single" || type === "multiple") {
    return { correct: gradeChoice(type, user, official), autoGraded: true };
  }
  if (type === "fill") {
    return { correct: gradeFill(user, official), autoGraded: true };
  }
  if (type === "short" || type === "listening") {
    if (normalizeFill(user) === normalizeFill(official)) {
      return { correct: true, autoGraded: true, reason: "exact" };
    }
    const accepts = splitAcceptableAnswers(official).map(normalizeFill);
    if (accepts.includes(normalizeFill(user))) {
      return { correct: true, autoGraded: true, reason: "exact" };
    }
    return { correct: null, autoGraded: false, reason: "needs-review" };
  }
  return { correct: null, autoGraded: false, reason: "essay" };
}

export function summarizeAttempt(
  results: { correct?: boolean | null }[],
): { total: number; graded: number; correct: number; ungraded: number } {
  let graded = 0;
  let correct = 0;
  let ungraded = 0;
  for (const item of results) {
    if (item.correct === true) {
      graded += 1;
      correct += 1;
    } else if (item.correct === false) {
      graded += 1;
    } else {
      ungraded += 1;
    }
  }
  return { total: results.length, graded, correct, ungraded };
}
