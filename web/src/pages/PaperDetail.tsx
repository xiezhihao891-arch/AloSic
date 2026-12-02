import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Paper, Question, QuestionType } from "@shared/types";
import { QUESTION_TYPES } from "@shared/types";
import { typeLabel } from "../api";
import {
  applyAnswersFromFile,
  applyAnswersFromText,
  deletePaper,
  generateAnswersWithAi,
  getPaper,
  savePaper,
  startPaperAttempt,
} from "../core/papers";

export default function PaperDetail() {
  const { paperId } = useParams();
  const navigate = useNavigate();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [keyText, setKeyText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"practice" | "exam">("practice");
  const [timer, setTimer] = useState("");

  async function reload() {
    if (!paperId) return;
    setPaper(await getPaper(paperId));
  }

  useEffect(() => {
    reload().catch((err: Error) => setError(err.message));
  }, [paperId]);

  async function save() {
    if (!paper) return;
    setBusy("正在保存…");
    setError("");
    try {
      setPaper(
        await savePaper(paper.id, {
          title: paper.title,
          subject: paper.subject,
          extractedText: paper.extractedText,
          questions: paper.questions,
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  function updateQuestion(qid: string, patch: Partial<Question>) {
    if (!paper) return;
    setPaper({
      ...paper,
      questions: paper.questions.map((q) => (q.id === qid ? { ...q, ...patch } : q)),
    });
  }

  async function start() {
    if (!paper) return;
    setError("");
    try {
      await save();
      const timerSec = timer ? Number(timer) * 60 : null;
      const attempt = await startPaperAttempt(paper.id, mode, timerSec && timerSec > 0 ? timerSec : null);
      navigate(`/exams/practice/${attempt.id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!paper) return <p className="muted">{error || "加载中…"}</p>;

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Paper</p>
          <h1>{paper.title}</h1>
        </div>
        <div className="row">
          <Link className="btn ghost" to="/exams">
            返回考试
          </Link>
          <button className="btn ghost" onClick={() => void save()} disabled={Boolean(busy)}>
            保存
          </button>
          <button
            className="btn ghost"
            onClick={async () => {
              if (!confirm("确定删除这份试卷？")) return;
              await deletePaper(paper.id);
              navigate("/exams");
            }}
          >
            删除
          </button>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {busy && <p className="muted">{busy}</p>}

      <div className="grid-2">
        <label className="field">
          标题
          <input value={paper.title} onChange={(e) => setPaper({ ...paper, title: e.target.value })} />
        </label>
        <label className="field">
          科目标签
          <input value={paper.subject} onChange={(e) => setPaper({ ...paper, subject: e.target.value })} />
        </label>
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <h3 style={{ marginTop: 0 }}>开始练习</h3>
        <div className="row">
          <label className="field" style={{ width: "auto" }}>
            模式
            <select value={mode} onChange={(e) => setMode(e.target.value as "practice" | "exam")}>
              <option value="practice">逐题练习</option>
              <option value="exam">整卷考试</option>
            </select>
          </label>
          <label className="field" style={{ width: 160 }}>
            计时（分钟，可空）
            <input type="number" min={1} value={timer} onChange={(e) => setTimer(e.target.value)} />
          </label>
          <button className="btn" onClick={() => void start()}>
            开始
          </button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>答案</h3>
        <p className="muted small">可以粘贴「1. B」这样的答案，也可以上传答案文件，或在试卷本身没有答案时让已连接的模型生成参考答案。</p>
        <textarea
          value={keyText}
          onChange={(e) => setKeyText(e.target.value)}
          placeholder={"1. B\n2. AC\n3. 质量守恒"}
        />
        <div className="row" style={{ marginTop: 12 }}>
          <button
            className="btn ghost"
            disabled={Boolean(busy)}
            onClick={async () => {
              setBusy("正在写入答案…");
              setError("");
              try {
                setPaper(await applyAnswersFromText(paper.id, keyText));
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy("");
              }
            }}
          >
            从文本写入
          </button>
          <label className="btn ghost">
            上传答案文件
            <input
              type="file"
              hidden
              accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setBusy("正在识别答案…");
                setError("");
                try {
                  setPaper(await applyAnswersFromFile(paper.id, file));
                } catch (err) {
                  setError((err as Error).message);
                } finally {
                  setBusy("");
                }
              }}
            />
          </label>
          <button
            className="btn"
            disabled={Boolean(busy)}
            onClick={async () => {
              setBusy("正在生成参考答案…");
              setError("");
              try {
                setPaper(await generateAnswersWithAi(paper.id));
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy("");
              }
            }}
          >
            用 AI 生成答案
          </button>
        </div>
      </div>

      <div className="row" style={{ margin: "16px 0" }}>
        <button
          className="btn ghost"
          onClick={() =>
            setPaper({
              ...paper,
              questions: [...paper.questions, { id: `q_${Date.now()}`, type: "short", stem: "" }],
            })
          }
        >
          添加一题
        </button>
      </div>

      {paper.questions.map((q, i) => (
        <div className="card" key={q.id} style={{ marginBottom: 12 }}>
          <div className="q-index">
            {i + 1} · {typeLabel(q.type)}
          </div>
          <label className="field" style={{ marginTop: 10 }}>
            题型
            <select value={q.type} onChange={(e) => updateQuestion(q.id, { type: e.target.value as QuestionType })}>
              {QUESTION_TYPES.filter((type) => type !== "listening").map((type) => (
                <option key={type} value={type}>
                  {typeLabel(type)}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ marginTop: 10 }}>
            题干
            <textarea value={q.stem} onChange={(e) => updateQuestion(q.id, { stem: e.target.value })} />
          </label>
          {(q.type === "single" || q.type === "multiple") && (
            <label className="field" style={{ marginTop: 10 }}>
              选项（每行一项，建议以 A. 开头）
              <textarea
                value={(q.options ?? []).join("\n")}
                onChange={(e) =>
                  updateQuestion(q.id, { options: e.target.value.split("\n").filter((line) => line.trim()) })
                }
              />
            </label>
          )}
          <label className="field" style={{ marginTop: 10 }}>
            参考答案 {q.answerSource ? `（${q.answerSource}）` : ""}
            <input value={q.answer ?? ""} onChange={(e) => updateQuestion(q.id, { answer: e.target.value, answerSource: "user" })} />
          </label>
          <label className="field" style={{ marginTop: 10 }}>
            解析
            <input value={q.explanation ?? ""} onChange={(e) => updateQuestion(q.id, { explanation: e.target.value })} />
          </label>
          <button
            className="btn ghost"
            style={{ marginTop: 10 }}
            onClick={() => setPaper({ ...paper, questions: paper.questions.filter((item) => item.id !== q.id) })}
          >
            删除此题
          </button>
        </div>
      ))}

      <details>
        <summary className="muted">原文</summary>
        <textarea
          style={{ marginTop: 12 }}
          value={paper.extractedText}
          onChange={(e) => setPaper({ ...paper, extractedText: e.target.value })}
        />
      </details>
    </div>
  );
}
