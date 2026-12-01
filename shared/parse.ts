import type { EssayLang, ParsedQuestion, QuestionType } from "./types.ts";

const SECTION_RE =
  /^\s*(?:[（(]?([一二三四五六七八九十]+)[)）]?、|第([一二三四五六七八九十\d]+)部分)[、.．]?\s*(.*)$/;

const QUESTION_START_RE =
  /^\s*(?:第\s*)?(\d+)\s*(?:[.．、)）]|题[、.:：]?)(\s*.*)?$/;

const OPTION_RE = /^\s*([A-Ha-h]|[Ａ-Ｈａ-ｈ])\s*[:：.．、)）]\s*(.*)$/;

const POINTS_RE = /[（(]\s*(?:每题)?\s*(\d+(?:\.\d+)?)\s*分\s*[)）]/;

export interface ParseOptions {
  defaultSubject?: string;
}

export interface ParseResult {
  title: string;
  sections: { heading: string; typeHint?: QuestionType }[];
  questions: ParsedQuestion[];
}


function sectionHeading(match: RegExpMatchArray): string {
  return (match[match.length - 1] || "").trim();
}

function headingType(heading: string): QuestionType | undefined {
  const t = heading.toLowerCase();
  if (/听力|listening/.test(t)) return "listening";
  if (/作文|写作|writing|composition|essay/.test(t)) return "essay";
  if (/多选/.test(t)) return "multiple";
  if (/选择|选择题|single choice|multiple choice/.test(t)) return "single";
  if (/填空/.test(t)) return "fill";
  if (/简答|解答|回答|实验题|计算|论述|分析/.test(t)) return "short";
  return undefined;
}

function essayLangFrom(text: string): EssayLang | undefined {
  const t = text.toLowerCase();
  if (/英语|english|writing|composition in english/.test(t)) return "en";
  if (/语文|汉语|中文|作文/.test(t)) return "zh";
  return undefined;
}

function stripPoints(text: string): { text: string; points?: number } {
  const match = text.match(POINTS_RE);
  if (!match) return { text };
  return {
    text: text.replace(POINTS_RE, "").replace(/\s{2,}/g, " ").trim(),
    points: Number(match[1]),
  };
}

function flushOptions(options: string[]): string[] | undefined {
  if (options.length === 0) return undefined;
  return options.map((item) => item.trim()).filter(Boolean);
}

/**
 * Heuristic split of an exam paper into items.
 * Understands common Chinese high-school numbering: 一、选择题 / 1. / 1、 / A.
 */
export function parseExamText(raw: string, _options: ParseOptions = {}): ParseResult {
  const text = raw.replace(/\r\n/g, "\n").replace(/\u3000/g, " ").trim();
  const lines = text.split("\n");
  const questions: ParsedQuestion[] = [];
  const sections: { heading: string; typeHint?: QuestionType }[] = [];

  let title = "";
  let currentType: QuestionType | undefined;
  let currentLang: EssayLang | undefined;
  let currentPoints: number | undefined;
  let current: ParsedQuestion | undefined;
  let optionBuffer: string[] = [];
  const firstLines: string[] = [];

  const commit = () => {
    if (!current) return;
    const options = flushOptions(optionBuffer);
    if (options) current.options = options;
    if (options && options.length >= 2) {
      current.options = options;
      if (current.type === "fill" || current.type === "short" || !current.type) {
        current.type = /多选|（多选）|\(多选\)/.test(current.stem) ? "multiple" : "single";
      }
    }
    if (!current.type) {
      current.type = "short";
    }
    if (current.type === "single" && /多选|（多选）|\(多选\)/.test(current.stem)) {
      current.type = "multiple";
    }
    if (current.type === "essay" && !current.essayLang) {
      current.essayLang = currentLang ?? guessEssayLang(current.stem);
    }
    current.stem = current.stem.replace(/\s+\n/g, "\n").trim();
    if (current.stem) questions.push(current);
    current = undefined;
    optionBuffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (current) current.stem += "\n";
      continue;
    }

    const sectionMatch = line.match(SECTION_RE);
    const looksLikeSection =
      sectionMatch &&
      (headingType(sectionHeading(sectionMatch) ?? line) ||
        /^[一二三四五六七八九十]+、/.test(line) ||
        /^第.+部分/.test(line));

    if (looksLikeSection) {
      const heading = line.replace(/^\s+/, "");
      // Avoid treating "1、xxx" as a major section when it's a question number
      if (!/^\d+/.test(line)) {
        commit();
        const headingParsed = stripPoints(heading);
        const hint = headingType(heading);
        currentType = hint ?? currentType;
        if (headingParsed.points) currentPoints = headingParsed.points;
        if (hint === "essay") currentLang = essayLangFrom(heading) ?? currentLang;
        sections.push({ heading, typeHint: hint });
        continue;
      }
    }

    const optionMatch = line.match(OPTION_RE);
    if (optionMatch && current) {
      const letter = toLatinLetter(optionMatch[1]!);
      const body = optionMatch[2] ?? "";
      optionBuffer.push(`${letter}. ${body}`.trim());
      if (current.type === "short" || !current.type) current.type = "single";
      continue;
    }

    const qMatch = line.match(QUESTION_START_RE);
    if (qMatch) {
      commit();
      const rest = (qMatch[2] ?? "").trim() || line.replace(QUESTION_START_RE, "").trim();
      const { text: stem, points } = stripPoints(rest || line);
      const type = inferType(stem, currentType);
      current = {
        type,
        stem: stem || line,
        points: points ?? currentPoints,
        essayLang: type === "essay" ? (currentLang ?? guessEssayLang(stem)) : undefined,
      };
      continue;
    }

    if (!current) {
      firstLines.push(line);
      const maybeLang = essayLangFrom(line);
      if (maybeLang) currentLang = maybeLang;
      continue;
    }

    current.stem = `${current.stem}\n${line}`.trim();
    const maybePoints = stripPoints(current.stem);
    current.stem = maybePoints.text;
    if (maybePoints.points && !current.points) current.points = maybePoints.points;
  }
  commit();

  if (!title) {
    title = firstLines.slice(0, 2).join(" ").slice(0, 80) || "未命名试卷";
  }

  return { title, sections, questions };
}

function inferType(stem: string, hint?: QuestionType): QuestionType {
  if (/听力|听录音|listen/.test(stem.toLowerCase())) return "listening";
  if (/作文|写作|write an|write a /.test(stem.toLowerCase())) return "essay";
  if (/（多选）|\(多选\)|多选题/.test(stem)) return "multiple";
  if (/填空/.test(stem) || /_{2,}/.test(stem)) return hint === "single" ? "single" : hint ?? "fill";
  if (/（\s*）|\(\s*\)/.test(stem) && hint && hint !== "fill") return hint;
  if (/_{2,}|（\s*）|\(\s*\)/.test(stem)) return hint ?? "fill";
  return hint ?? "short";
}

function guessEssayLang(stem: string): EssayLang {
  const lower = stem.toLowerCase();
  const ascii = (stem.match(/[A-Za-z]/g) ?? []).length;
  const cjk = (stem.match(/[\u4e00-\u9fff]/g) ?? []).length;
  if (/英语|english|write (an|a) /.test(lower) || ascii > cjk * 2) return "en";
  return "zh";
}

function toLatinLetter(ch: string): string {
  const half = ch.replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, (c) =>
    String.fromCharCode(c.charCodeAt(0) - 0xfee0),
  );
  return half.toUpperCase();
}

/** Parse a simple answer key such as "1. B  2. AC  3. 质量". */
export function parseAnswerKey(raw: string): { number: number; answer: string }[] {
  const text = raw.replace(/\r\n/g, "\n");
  const results: { number: number; answer: string }[] = [];
  const re =
    /(?:^|[;\n；]\s*)(?:第\s*)?(\d+)\s*(?:[题题]?[、.．:：)）]|\s+)\s*([^\n;；]+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const number = Number(match[1]);
    const answer = match[2]!.trim();
    if (number >= 1 && answer) results.push({ number, answer });
  }
  return results;
}

export function applyAnswerKey(
  questions: ParsedQuestion[],
  key: { number: number; answer: string }[],
): ParsedQuestion[] {
  const map = new Map(key.map((item) => [item.number, item.answer]));
  return questions.map((question, index) => {
    const answer = map.get(index + 1);
    return answer ? { ...question, answer } : question;
  });
}
