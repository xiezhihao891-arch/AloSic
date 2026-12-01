import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Hub } from "@shared/learn";
import { masteryLabel } from "@shared/learn";
import { formatTime } from "../api";
import { buildHub, createHub, listHubs } from "../core/hubs";
import { getSettingsPublic } from "../core/ai";

export default function Hubs() {
  const navigate = useNavigate();
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hasKey, setHasKey] = useState(true);

  async function refresh() {
    setHubs(await listHubs());
  }

  useEffect(() => {
    void refresh();
    void getSettingsPublic().then((s) => setHasKey(s.hasKey));
  }, []);

  async function create() {
    setError("");
    setBusy(true);
    try {
      const hub = await createHub(topic);
      setTopic("");
      await refresh();
      const built = await buildHub(hub.id);
      navigate(`/hubs/${built.id}`);
    } catch (err) {
      setError((err as Error).message);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Hubs</p>
          <h1>学习枢纽</h1>
        </div>
      </div>
      {!hasKey && (
        <div className="error-banner">请先到「设置」填写你自己的 API 密钥，然后才能建立枢纽、出题或提问。密钥只保存在这台设备上。</div>
      )}
      {error && <div className="error-banner">{error}</div>}

      <div className="card stack">
        <label className="field">
          学习主题
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="例如：光合作用、线性代数、唐宋诗"
            disabled={busy}
            onKeyDown={(e) => {
              if (e.key === "Enter") void create();
            }}
          />
        </label>
        <p className="muted small">只要给一个主题。应用会先检索百度百科、有道词典等公开资料（维基百科若可访问也会用），再用你连接的模型整理成由易到难的路径，一次只走一步。</p>
        <div className="row">
          <button className="btn" disabled={busy || !topic.trim()} onClick={() => void create()}>
            {busy ? "正在检索并整理…" : "建立枢纽"}
          </button>
        </div>
      </div>

      {hubs.length === 0 && !busy ? (
        <div className="empty">
          <h2>还没有学习枢纽</h2>
          <p>连好 AI 之后，用一个主题建立枢纽，就可以自由探索式地学习几乎任何领域。精通是应用内的练习评估，不是证书或官方认定。</p>
        </div>
      ) : (
        <div className="list">
          {hubs.map((hub) => (
            <button key={hub.id} className="item" onClick={() => navigate(`/hubs/${hub.id}`)}>
              <div>
                <h3>{hub.title}</h3>
                <p className="meta">
                  {hub.status === "ready"
                    ? masteryLabel(hub.progress.mastery, hub.progress.completed.length, hub.modules.length)
                    : hub.status === "error"
                      ? "整理失败，可打开后重试"
                      : hub.status === "retrieving"
                        ? "正在检索公开资料"
                        : "正在整理学习路径"}
                  {" · "}
                  {formatTime(hub.updatedAt)}
                </p>
              </div>
              <div>
                {hub.status === "ready" && <span className="badge">{hub.progress.mastery}%</span>}
                {hub.status === "error" && <span className="badge">失败</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
