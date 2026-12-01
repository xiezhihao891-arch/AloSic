import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Exam, Hub } from "@shared/learn";
import { canOpenModule, masteryLabel } from "@shared/learn";
import { SOURCE_PROVIDER_LABEL } from "@shared/retrieveParse";
import { formatTime } from "../api";
import { buildHub, deleteHub, getHub, refreshMastery } from "../core/hubs";
import { generateExam, listExams } from "../core/exams";

export default function HubDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [hub, setHub] = useState<Hub | null>(null);
  const [exams, setExams] = useState<Exam[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!id) return;
    const data = await refreshMastery(await getHub(id));
    setHub(data);
    setExams(await listExams(data.id));
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [id]);

  async function retry() {
    if (!hub) return;
    setBusy(true);
    setError("");
    try {
      setHub(await buildHub(hub.id));
    } catch (err) {
      setError((err as Error).message);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function exam() {
    if (!hub) return;
    setBusy(true);
    setError("");
    try {
      const created = await generateExam(hub);
      navigate(`/exams/${created.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!hub) {
    return (
      <div>
        <div className="page-head">
          <div>
            <p className="sub">Hub</p>
            <h1>学习枢纽</h1>
          </div>
        </div>
        {error && <div className="error-banner">{error}</div>}
      </div>
    );
  }

  const current = hub.modules[Math.min(hub.progress.currentIndex, Math.max(0, hub.modules.length - 1))];

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Hub</p>
          <h1>{hub.title}</h1>
          <p className="muted small" style={{ textTransform: "none", letterSpacing: 0, marginTop: 8 }}>
            主题：{hub.topic}
          </p>
        </div>
        <div className="row">
          <Link className="btn ghost" to="/">
            全部枢纽
          </Link>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}

      {hub.status !== "ready" ? (
        <div className="card stack">
          <p>{hub.status === "error" ? hub.errorMessage || "整理失败。" : busy || hub.status !== "ready" ? "正在检索公开资料并用模型整理学习路径，请稍候。" : ""}</p>
          {hub.status === "error" && (
            <button className="btn" disabled={busy} onClick={() => void retry()}>
              {busy ? "正在重试…" : "重新检索并整理"}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="card">
            <p>{hub.summary}</p>
            <div className="progress" aria-hidden="true">
              <span style={{ width: `${hub.modules.length ? (hub.progress.completed.length / hub.modules.length) * 100 : 0}%` }} />
            </div>
            <p className="muted small">
              {masteryLabel(hub.progress.mastery, hub.progress.completed.length, hub.modules.length)} · 练习进度 {hub.progress.mastery}%（应用内评估，不是证书）
            </p>
            {hub.retrievalNote && <p className="muted small">{hub.retrievalNote}</p>}
            {hub.progress.weakPoints.length > 0 && (
              <p className="muted small">薄弱点：{hub.progress.weakPoints.join("、")}</p>
            )}
            <div className="row" style={{ marginTop: 16 }}>
              {current && (
                <Link className="btn" to={`/hubs/${hub.id}/learn/${current.id}`}>
                  {hub.progress.completed.length ? "继续学习" : "开始第一步"}
                </Link>
              )}
              <button className="btn ghost" disabled={busy} onClick={() => void exam()}>
                {busy ? "正在出题…" : "按进度出题考试"}
              </button>
              <Link className="btn ghost" to={`/ask?hub=${hub.id}`}>
                向这个枢纽提问
              </Link>
            </div>
          </div>

          {hub.sources.length > 0 && (
            <div className="card">
              <h2 className="block-title">检索到的公开资料</h2>
              <ul className="notes">
                {hub.sources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.title}
                    </a>
                    <span className="muted"> · {SOURCE_PROVIDER_LABEL[source.provider] ?? source.provider}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <h2 className="block-title">由易到难</h2>
          <div className="list">
            {hub.modules.map((mod) => {
              const open = canOpenModule(hub.progress, mod.order);
              const done = hub.progress.completed.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  className="item"
                  disabled={!open}
                  onClick={() => open && navigate(`/hubs/${hub.id}/learn/${mod.id}`)}
                >
                  <div>
                    <h3>
                      {mod.order + 1}. {mod.title}
                    </h3>
                    <p className="meta">{mod.goal}</p>
                  </div>
                  <div>{done ? <span className="badge">已完成</span> : open ? <span className="badge">可学习</span> : <span className="muted small">未解锁</span>}</div>
                </button>
              );
            })}
          </div>

          {exams.length > 0 && (
            <>
              <h2 className="block-title">考试记录</h2>
              <div className="list">
                {exams.map((exam) => (
                  <button key={exam.id} className="item" onClick={() => navigate(`/exams/${exam.id}`)}>
                    <div>
                      <h3>{exam.finishedAt ? "已完成的练习考试" : "未交卷"}</h3>
                      <p className="meta">{formatTime(exam.createdAt)}</p>
                    </div>
                    <div>{typeof exam.score === "number" && exam.maxScore ? <span className="badge">{exam.score}/{exam.maxScore}</span> : null}</div>
                  </button>
                ))}
              </div>
            </>
          )}

          <p className="muted small" style={{ marginTop: 24 }}>
            <button
              type="button"
              className="danger-text"
              onClick={() => {
                if (confirm("确定删除这个枢纽吗？笔记和考试记录仍会留在本机，但不再归属此枢纽。")) {
                  void deleteHub(hub.id).then(() => navigate("/"));
                }
              }}
            >
              删除枢纽
            </button>
          </p>
        </>
      )}
    </div>
  );
}
