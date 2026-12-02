import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { Attempt, AttemptAnswer, Paper, Question } from "@shared/types";
import ChemText from "../components/ChemText";
import { typeLabel } from "../api";
import { getAttempt, getPaper, patchAttempt } from "../core/papers";

export default function PaperSession() {
  const { attemptId } = useParams();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [started] = useState(Date.now());

  useEffect(() => {
    if (!attemptId) return;
    (async () => {
      const next = await getAttempt(attemptId);
      const p = await getPaper(next.paperId);
      setAttempt(next);
      setPaper(p);
      if (next.timerSec) setRemaining(next.timerSec);
    })().catch((err: Error) => setError(err.message));
  }, [attemptId]);

  useEffect(() => {
    if (remaining === null || attempt?.finishedAt) return;
    if (remaining <= 0) {
      void finish();
      return;
    }
    const t = setTimeout(() => setRemaining((n) => (n === null ? n : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [remaining, attempt?.finishedAt]);

  const question: Question | undefined = paper?.questions[index];
  const answer: AttemptAnswer = question ? attempt?.answers[question.id] ?? { value: "" } : { value: "" };
  const examMode = attempt?.mode === "exam";
  const finished = Boolean(attempt?.finishedAt);

  const summary = useMemo(() => {
    if (!paper || !attempt) return null;
    const total = paper.questions.length;
    let correct = 0;
    let graded = 0;
    let ungraded = 0;
    for (const q of paper.questions) {
      const item = attempt.answers[q.id];
      if (item?.correct === true) {
        correct += 1;
        graded += 1;
      } else if (item?.correct === false) {
        graded += 1;
      } else {
        ungraded += 1;
      }
    }
    return { total, correct, graded, ungraded };
  }, [paper, attempt]);

  function setValue(value: string, extra: Partial<AttemptAnswer> = {}) {
    if (!attempt || !question) return;
    setAttempt({
      ...attempt,
      answers: { ...attempt.answers, [question.id]: { ...answer, value, ...extra } },
    });
  }

  function toggleChoice(letter: string) {
    if (!question) return;
    if (question.type === "single") {
      setValue(letter);
      return;
    }
    const cur = new Set((answer.value || "").toUpperCase().replace(/[^A-Z]/g, "").split("").filter(Boolean));
    if (cur.has(letter)) cur.delete(letter);
    else cur.add(letter);
    setValue([...cur].sort().join(""));
  }

  async function persist(finishAttempt = false) {
    if (!attempt) return null;
    const { attempt: next } = await patchAttempt(attempt.id, {
      answers: attempt.answers,
      finish: finishAttempt,
      grade: finishAttempt || !examMode,
      useAi: finishAttempt,
      durationSec: Math.round((Date.now() - started) / 1000),
    });
    setAttempt(next);
    return next;
  }

  async function finish() {
    setBusy("正在交卷并自动批改…");
    setError("");
    try {
      await persist(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (error && !paper) return <div className="error-banner">{error}</div>;
  if (!paper || !attempt || !question) return <p className="muted">加载中…</p>;

  if (finished) {
    return (
      <div>
        <div className="page-head">
          <div>
            <p className="sub">Result</p>
            <h1>练习结果</h1>
          </div>
        </div>
        {summary && (
          <div className="card">
            <div className="score">
              {summary.correct}
              <span style={{ fontSize: 24 }}>&nbsp;/ {summary.graded || summary.total}</span>
            </div>
            <p className="muted">
              共 {summary.total} 题，已自动判定 {summary.graded} 题
              {summary.ungraded ? `，另有 ${summary.ungraded} 题需要对照参考答案（如作文）` : ""}。
              选择题和填空会按参考答案自动批改；简答题会尽量自动判断，必要时由模型辅助。
            </p>
          </div>
        )}
        <div className="list">
          {paper.questions.map((q, i) => {
            const item = attempt.answers[q.id];
            return (
              <div className="item" key={q.id} style={{ cursor: "default" }}>
                <div>
                  <div className="q-index">
                    {i + 1} · {typeLabel(q.type)} ·{" "}
                    {item?.correct === true ? "正确" : item?.correct === false ? "不正确" : "待评"}
                  </div>
                  <h3 style={{ fontWeight: 500, fontSize: 16 }}>
                    <ChemText text={q.stem.slice(0, 120)} />
                  </h3>
                  <p className="meta">
                    作答：{item?.value ? <ChemText text={item.value} /> : "未作答"}
                    {q.answer ? (
                      <>
                        　参考：<ChemText text={q.answer} />
                      </>
                    ) : (
                      ""
                    )}
                    {q.explanation ? `　解析：${q.explanation}` : ""}
                    {item?.comment ? `　${item.comment}` : ""}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="row" style={{ marginTop: 20 }}>
          <Link className="btn" to={`/exams/papers/${paper.id}`}>
            返回试卷
          </Link>
          <Link className="btn ghost" to="/exams">
            返回考试
          </Link>
        </div>
      </div>
    );
  }

  const options = question.options ?? [];
  const selected = (answer.value || "").toUpperCase();
  const progress = ((index + 1) / paper.questions.length) * 100;

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">{paper.title}</p>
          <h1>
            {index + 1} / {paper.questions.length}
          </h1>
        </div>
        <div className="muted small">
          {attempt.mode === "exam" ? "整卷" : "逐题"}
          {remaining !== null && ` · 剩余 ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}
        </div>
      </div>
      <div className="progress">
        <span style={{ width: `${progress}%` }} />
      </div>
      {error && <div className="error-banner">{error}</div>}
      {busy && <p className="muted">{busy}</p>}

      <div className="q-index">
        {typeLabel(question.type)}
        {question.points ? ` · ${question.points} 分` : ""}
      </div>
      <div className="q-stem">
        <ChemText text={question.stem} />
      </div>

      {(question.type === "single" || question.type === "multiple") && (
        <div className="options">
          {options.map((opt) => {
            const letter = (opt.match(/^[A-H]/i)?.[0] ?? opt[0] ?? "").toUpperCase();
            const on = selected.includes(letter);
            return (
              <button key={opt} type="button" className={`option ${on ? "selected" : ""}`} onClick={() => toggleChoice(letter)}>
                <ChemText text={opt} />
              </button>
            );
          })}
          {question.type === "multiple" && <p className="muted small">多选题可点选多个选项。</p>}
        </div>
      )}

      {(question.type === "fill" || question.type === "short" || question.type === "listening") && (
        <textarea
          value={answer.value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={question.type === "fill" ? "填写答案" : "写下你的回答"}
        />
      )}

      {question.type === "essay" && (
        <textarea
          value={answer.value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={question.essayLang === "en" ? "Write your essay here." : "在这里写作文"}
          style={{ minHeight: 240 }}
        />
      )}

      <div className="row" style={{ marginTop: 20 }}>
        <button className="btn ghost" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
          上一题
        </button>
        {index < paper.questions.length - 1 ? (
          <button
            className="btn"
            onClick={async () => {
              await persist(false);
              setIndex((i) => i + 1);
            }}
          >
            下一题
          </button>
        ) : (
          <button className="btn" onClick={() => void finish()}>
            交卷
          </button>
        )}
        {index < paper.questions.length - 1 && (
          <button className="btn ghost" onClick={() => void finish()}>
            提前交卷
          </button>
        )}
      </div>
    </div>
  );
}
