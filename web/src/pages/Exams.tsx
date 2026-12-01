import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Exam, Hub } from "@shared/learn";
import { formatTime } from "../api";
import { generateExam, listExams } from "../core/exams";
import { listHubs } from "../core/hubs";

export default function Exams() {
  const navigate = useNavigate();
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [hubId, setHubId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const list = (await listHubs()).filter((hub) => hub.status === "ready");
    setHubs(list);
    setExams(await listExams());
    setHubId((current) => current || list[0]?.id || "");
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  async function create() {
    const hub = hubs.find((item) => item.id === hubId);
    if (!hub) {
      setError("请先选择一个已经整理好的学习枢纽。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const exam = await generateExam(hub);
      navigate(`/exams/${exam.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const hubMap = new Map(hubs.map((hub) => [hub.id, hub]));

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Exams</p>
          <h1>按进度考试</h1>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <div className="card stack">
        <p className="muted small">模型会根据你在该枢纽已经学过的步骤和薄弱点出题。分数只是练习参考，不是官方考试成绩。</p>
        <label className="field">
          选择学习枢纽
          <select value={hubId} onChange={(e) => setHubId(e.target.value)}>
            {hubs.length === 0 && <option value="">还没有可用的枢纽</option>}
            {hubs.map((hub) => (
              <option key={hub.id} value={hub.id}>
                {hub.title}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" disabled={busy || !hubId} onClick={() => void create()}>
          {busy ? "正在出题…" : "按当前进度出题"}
        </button>
      </div>
      {exams.length === 0 ? (
        <div className="empty">
          <h2>还没有考试记录</h2>
          <p>先建立一个枢纽并走几步学习路径，再在这里出题。</p>
        </div>
      ) : (
        <div className="list">
          {exams.map((exam) => (
            <button key={exam.id} className="item" onClick={() => navigate(`/exams/${exam.id}`)}>
              <div>
                <h3>{hubMap.get(exam.hubId)?.title || "学习枢纽"}</h3>
                <p className="meta">{formatTime(exam.createdAt)} · {exam.finishedAt ? "已交卷" : "未交卷"}</p>
              </div>
              <div>
                {typeof exam.score === "number" && exam.maxScore ? <span className="badge">{exam.score}/{exam.maxScore}</span> : null}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
