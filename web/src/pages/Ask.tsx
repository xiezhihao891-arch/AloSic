import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { AskThread, Hub } from "@shared/learn";
import { askHubQuestion, getThread } from "../core/ask";
import { listHubs } from "../core/hubs";
import { listNotes } from "../core/notes";
import NoteTools from "../components/NoteTools";

export default function Ask() {
  const [params, setParams] = useSearchParams();
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [hubId, setHubId] = useState(params.get("hub") ?? "");
  const [thread, setThread] = useState<AskThread | undefined>();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load(id: string) {
    const list = (await listHubs()).filter((hub) => hub.status === "ready");
    setHubs(list);
    const chosen = id && list.some((hub) => hub.id === id) ? id : list[0]?.id || "";
    setHubId(chosen);
    if (chosen) setThread(await getThread(chosen));
    else setThread(undefined);
  }

  useEffect(() => {
    load(params.get("hub") ?? "").catch((err: Error) => setError(err.message));
  }, [params]);

  async function onSelect(id: string) {
    setHubId(id);
    setParams(id ? { hub: id } : {});
    setThread(id ? await getThread(id) : undefined);
  }

  async function send() {
    const hub = hubs.find((item) => item.id === hubId);
    if (!hub) {
      setError("请先选择一个学习枢纽。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const notes = await listNotes(hub.id);
      const next = await askHubQuestion(hub, notes, question);
      setThread(next);
      setQuestion("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const hub = hubs.find((item) => item.id === hubId);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Ask</p>
          <h1>解答问题</h1>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <div className="card stack">
        <p className="muted small">先指定一个学习枢纽，再提问。模型只会结合这个枢纽的主题、学习路径、进度和笔记来回答，而不是泛泛闲聊。</p>
        <label className="field">
          指定学习枢纽
          <select value={hubId} onChange={(e) => void onSelect(e.target.value)}>
            {hubs.length === 0 && <option value="">请先建立并整理好一个枢纽</option>}
            {hubs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {hub && (
        <div className="stack">
          {(thread?.messages ?? []).map((message) => (
            <div key={message.id} className={`card selectable ask-bubble ${message.role === "user" ? "ask-user" : "ask-ai"}`}>
              <p className="q-index">{message.role === "user" ? "我的问题" : "解答"}</p>
              <div className="ask-body">{message.content}</div>
            </div>
          ))}
          {(!thread || thread.messages.length === 0) && (
            <div className="empty">
              <h2>向「{hub.title}」提问</h2>
              <p>可以问概念、例子，或请它对照你还没掌握的步骤讲解。回答里的句子也可以长按选中，存进这个枢纽的笔记。</p>
            </div>
          )}
          <div className="card stack">
            <label className="field">
              问题
              <textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="写下你想问的问题" />
            </label>
            <button className="btn" disabled={busy || !question.trim()} onClick={() => void send()}>
              {busy ? "正在解答…" : "提问"}
            </button>
          </div>
          <NoteTools hubId={hub.id} source="ask" />
        </div>
      )}
    </div>
  );
}
