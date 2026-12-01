import type { EssayLang, ParsedQuestion, Question } from "./types.ts";

export const JSON_ONLY = "只输出 JSON，不要 Markdown 围栏，不要解释性前后文。";

export function parsePaperPrompt(text: string): { system: string; user: string } {
  return {
    system: `你是试卷结构化助手。把用户给出的试卷原文切成题目数组。
每题字段：type, stem, options?, answer?, explanation?, essayLang?, points?。
type 只能是 single | multiple | fill | short | essay | listening。
单选 single，多选 multiple，选项写成 ["A. …","B. …"]。
语文作文 essayLang=zh，英语作文 essayLang=en。
若原文没有答案，不要编造 answer。
${JSON_ONLY}
输出形状：{"title":string,"subject":string,"questions":[...]}`,
    user: text.slice(0, 24000),
  };
}

export function answerKeyPrompt(questions: Question[] | ParsedQuestion[]): {
  system: string;
  user: string;
} {
  return {
    system: `你是任课教师。为下列题目给出参考答案与简短解析。
客观题答案必须明确（选择题给字母，填空给标准填法）。
主观题给要点式参考答案，不要写成学生范文的代答长文（作文除外，作文给评分要点而非全文代写）。
${JSON_ONLY}
输出：{"answers":[{"index":1,"answer":string,"explanation":string}]}，index 从 1 开始。`,
    user: JSON.stringify(
      questions.map((q, i) => ({
        index: i + 1,
        type: q.type,
        stem: q.stem,
        options: "options" in q ? q.options : undefined,
      })),
      null,
      2,
    ),
  };
}

export function similarPaperPrompt(
  paperTitle: string,
  subject: string,
  questions: Question[],
): { system: string; user: string } {
  return {
    system: `你是出题教师。请根据原卷结构生成一套「相似练习卷」：题型、题量、难度、知识点尽量对应，但题目必须全新，不得原题照搬。
在题干或卷名中不要写具体真实考试机构的保密卷号。
作文题给新的命题，不要写范文。
${JSON_ONLY}
输出：{"title":string,"subject":string,"questions":[{type,stem,options?,answer?,explanation?,essayLang?,points?}]}`,
    user: JSON.stringify(
      {
        title: paperTitle,
        subject,
        questions: questions.map((q) => ({
          type: q.type,
          stem: q.stem,
          options: q.options,
          points: q.points,
          essayLang: q.essayLang,
        })),
      },
      null,
      2,
    ),
  };
}

export function shortGradePrompt(
  stem: string,
  official: string | undefined,
  userAnswer: string,
): { system: string; user: string } {
  return {
    system: `你是阅卷教师。根据题干与参考答案，判断学生作答是否基本正确。
宽松处理表述差异，抓住采分点。
${JSON_ONLY}
输出：{"correct":boolean,"score":number,"maxScore":number,"comment":string}`,
    user: JSON.stringify({ stem, officialAnswer: official ?? "", userAnswer }),
  };
}

export function essayScorePrompt(
  lang: EssayLang,
  prompt: string,
  essay: string,
): { system: string; user: string } {
  const langName = lang === "en" ? "英语作文" : "语文作文";
  const dimensions =
    lang === "en"
      ? "内容与任务完成度、组织与连贯、词汇、语法（各 25 分，总分 100）"
      : "内容、结构、语言、书写规范与文风（各 25 分，总分 100）";
  return {
    system: `你是{${langName}}写作辅导教师，不是官方阅卷员。
请按下列维度打分：${dimensions}。
给出每项分数与一句评语，总评与修改建议。
必须附带说明：这是 AI 辅助评分，不是高考、会考、CET 或其他官方考试成绩，不能作为正式分依据。
${JSON_ONLY}
输出：{"total":number,"max":100,"dimensions":[{"name":string,"score":number,"max":number,"comment":string}],"comment":string,"advice":string,"disclaimer":string}`,
    user: `题目：\n${prompt}\n\n学生作文：\n${essay}`,
  };
}

export function visionOcrPrompt(): { system: string; userText: string } {
  return {
    system: `请识别图片中的试卷文字，按阅读顺序完整转写。保留题号、选项与空格线。不要解答题目。只输出转写文本。`,
    userText: "请转写这张试卷图片中的全部可见文字。",
  };
}
