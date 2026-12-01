import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Hub, LessonModule } from "@shared/learn";
import { canOpenModule } from "@shared/learn";
import NoteTools from "../components/NoteTools";
import { getHub, openModule, recordModuleCheck } from "../core/hubs";
import { judgeAnswer } from "../core/judge";

export default function Lesson() {
  const { id, moduleId } = useParams<{ id: string; moduleId: string }>();
  const navigate = useNavigate();
  const [hub, setHub] = useState<Hub | null>(null);
  const [mod, setMod] = useState<LessonModule | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ passed: boolean; comment?: string } | null>(null);

  useEffect(() => {
    if (!id || !moduleId) return;
    setResult(null);
    setAnswer("");
    getHub(id)
      .then(async (data) => {
        setHub(data);
        setMod(await openModule(data, moduleId));
      })
      .catch((err: Error) => setError(err.message));
  }, [id, moduleId]);

  const last = useMemo(() => {
    if (!hub || !mod) return undefined;
    return [...hub.progress.checks].reverse().find((item) => item.moduleId === mod.id);
  }, [hub, mod]);

  async function submit() {
    if (!hub || !mod) return;
    setBusy(true);
    setError("");
    try {
      const judged = await judgeAnswer({
        type: mod.check.type,
        prompt: mod.check.prompt,
        expected: mod.check.answer,
        given: answer,
        context: `${hub.topic} / ${mod.title}`,
      });
      const recorded = await recordModuleCheck(hub.id, mod.id, judged.passed, answer, judged.comment);
      setHub(recorded.hub);
      setResult({ passed: judged.passed, comment: judged.comment });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!hub || !mod) {
    return (
      <div>
        <div className="page-head">
          <div>
            <p className="sub">Lesson</p>
            <h1>学习</h1>
          </div>
        </div>
        {error && <div className="error-banner">{error}</div>}
      </div>
    );
  }

  const next = hub.modules.find((item) => item.order === mod.order + 1);
  const prev = hub.modules.find((item) => item.order === mod.order - 1);
  const canNext = next && canOpenModule(hub.progress, next.order);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">
            Step {mod.order + 1} / {hub.modules.length}
          </p>
          <h1>{mod.title}</h1>
        </div>
        <Link className="btn ghost" to={`/hubs/${hub.id}`}>
          返回枢纽
        </Link>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <div className="progress" aria-hidden="true">
        <span style={{ width: `${((mod.order + 1) / hub.modules.length) * 100}%` }} />
      </div>

      <p className="muted small">本步学完应能：{mod.goal}</p>
      <div className="card selectable lesson-body">{mod.body}</div>

      {mod.sources.length > 0 && (
        <ul className="notes">
          {mod.sources.map((source) => (
            <li key={source.url}>
              参考：
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="card stack">
        <p className="q-index">Check</p>
        <div className="q-stem">{mod.check.prompt}</div>
        {mod.check.type === "single" && mod.check.options ? (
          <div className="options">
            {mod.check.options.map((opt) => (
              <button
                key={opt}
                type="button"
                className={`option${answer === opt ? " selected" : ""}`}
                onClick={() => setAnswer(opt)}
              >
                {opt}
              </button>
            ))}
          </div>
        ) : (
          <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={mod.check.type === "short" ? "用自己的话写一写" : "写下答案"} />
        )}
        <button className="btn" disabled={busy || !answer.trim()} onClick={() => void submit()}>
          {busy ? "正在查看…" : "提交并检查"}
        </button>
        {(result || last) && (
          <p>
            <span className="ok-mark">{(result?.passed ?? last?.passed) ? "可以进入下一步。" : "还不太稳，建议再读一遍后再试。"}</span>
            {(result?.comment || last?.comment) && <span className="muted"> {(result?.comment || last?.comment)}</span>}
          </p>
        )}
        {mod.check.hint && result && !result.passed && <p className="muted small">提示：{mod.check.hint}</p>}
      </div>

      <div className="row">
        {prev && canOpenModule(hub.progress, prev.order) && (
          <button className="btn ghost" onClick={() => navigate(`/hubs/${hub.id}/learn/${prev.id}`)}>
            上一步
          </button>
        )}
        {canNext && next && (
          <button className="btn" onClick={() => navigate(`/hubs/${hub.id}/learn/${next.id}`)}>
            下一步
          </button>
        )}
      </div>
      <NoteTools hubId={hub.id} source="lesson" moduleId={mod.id} />
    </div>
  );
}
