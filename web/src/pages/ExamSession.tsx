import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { Exam, Hub } from "@shared/learn";
import { autoGradeExam, getExam, saveExam } from "../core/exams";
import { getHub, refreshMastery } from "../core/hubs";
import { judgeAnswer } from "../core/judge";
import NoteTools from "../components/NoteTools";

export default function ExamSession() {
  const { id } = useParams<{ id: string }>();
  const [exam, setExam] = useState<Exam | null>(null);
  const [hub, setHub] = useState<Hub | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    getExam(id)
      .then(async (data) => {
        setExam(data);
        setHub(await getHub(data.hubId));
        const initial: Record<string, string> = {};
        for (const [qid, ans] of Object.entries(data.answers)) initial[qid] = ans.value;
        setAnswers(initial);
      })
      .catch((err: Error) => setError(err.message));
  }, [id]);

  async function submit() {
    if (!exam) return;
    setBusy(true);
    setError("");
    try {
      let graded = autoGradeExam(exam, answers);
      for (const question of graded.questions) {
        if (question.type !== "short") continue;
        const judged = await judgeAnswer({
          type: "short",
          prompt: question.stem,
          expected: question.answer,
          given: answers[question.id] ?? "",
        });
        graded = {
          ...graded,
          answers: {
            ...graded.answers,
            [question.id]: {
              value: answers[question.id] ?? "",
              correct: judged.passed,
              autoGraded: false,
              score: judged.passed ? 1 : 0,
              maxScore: 1,
              comment: judged.comment,
            },
          },
          score: (graded.score ?? 0) + (judged.passed ? 1 : 0),
        };
      }
      const saved = await saveExam(graded);
      setExam(saved);
      if (hub) await refreshMastery(hub);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!exam) {
    return (
      <div>
        <div className="page-head">
          <div>
            <p className="sub">Exam</p>
            <h1>考试</h1>
          </div>
        </div>
        {error && <div className="error-banner">{error}</div>}
      </div>
    );
  }

  const done = Boolean(exam.finishedAt);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Exam</p>
          <h1>{hub?.title || "练习考试"}</h1>
        </div>
        <Link className="btn ghost" to={hub ? `/hubs/${hub.id}` : "/exams"}>
          返回
        </Link>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <p className="muted small">这是按你当前学习进度生成的练习考试，分数只供参考，不是官方成绩。</p>
      {done && typeof exam.score === "number" && exam.maxScore != null && (
        <div className="card">
          <div className="score">
            {exam.score}/{exam.maxScore}
          </div>
          <p className="muted small">练习得分</p>
        </div>
      )}
      <div className="stack">
        {exam.questions.map((question, index) => {
          const current = answers[question.id] ?? "";
          const graded = exam.answers[question.id];
          return (
            <div className="card stack selectable" key={question.id}>
              <p className="q-index">
                {index + 1} / {exam.questions.length}
                {question.moduleTitle ? ` · ${question.moduleTitle}` : ""}
              </p>
              <div className="q-stem">{question.stem}</div>
              {question.type === "single" && question.options ? (
                <div className="options">
                  {question.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`option${current === opt ? " selected" : ""}${done && graded?.correct && current === opt ? " correct" : ""}${done && graded?.correct === false && current === opt ? " wrong" : ""}`}
                      disabled={done}
                      onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: opt }))}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  value={current}
                  disabled={done}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))}
                />
              )}
              {done && (
                <div className="muted small">
                  {graded?.correct === true && <p>回答正确。</p>}
                  {graded?.correct === false && <p>这题还不太对。{question.answer ? `参考：${question.answer}` : ""}</p>}
                  {graded?.comment && <p>{graded.comment}</p>}
                  {question.explanation && <p>{question.explanation}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!done && (
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn" disabled={busy} onClick={() => void submit()}>
            {busy ? "正在评阅…" : "交卷"}
          </button>
        </div>
      )}
      {hub && <NoteTools hubId={hub.id} source="exam" />}
    </div>
  );
}
