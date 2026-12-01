import { useEffect, useMemo, useState } from "react";
import type { Hub, Note } from "@shared/learn";
import { formatTime } from "../api";
import { listHubs } from "../core/hubs";
import { deleteNote, listNotes, updateNote } from "../core/notes";

export default function Notes() {
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [hubId, setHubId] = useState("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setHubs(await listHubs());
    setNotes(await listNotes());
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  const names = useMemo(() => new Map(hubs.map((hub) => [hub.id, hub.title])), [hubs]);
  const visible = notes.filter((note) => hubId === "all" || note.hubId === hubId);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Notes</p>
          <h1>笔记</h1>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <p className="muted small">学习或问答时，可在正文里长按或拖选句子，再用右下角的小浮窗存入对应枢纽的笔记。</p>
      <div className="filter">
        <button className={`chip${hubId === "all" ? " on" : ""}`} onClick={() => setHubId("all")}>
          全部
        </button>
        {hubs.map((hub) => (
          <button key={hub.id} className={`chip${hubId === hub.id ? " on" : ""}`} onClick={() => setHubId(hub.id)}>
            {hub.title}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <div className="empty">
          <h2>还没有笔记</h2>
          <p>打开一课或问答专区，选中想留下的句子即可保存，方便以后复习。</p>
        </div>
      ) : (
        <div className="stack">
          {visible.map((note) => (
            <div className="card stack" key={note.id}>
              <p className="muted small">
                {names.get(note.hubId) || "已删除的枢纽"} · {formatTime(note.createdAt)}
              </p>
              {editing === note.id ? (
                <>
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <div className="row">
                    <button
                      className="btn"
                      onClick={() =>
                        void updateNote(note, draft)
                          .then(() => {
                            setEditing(null);
                            return load();
                          })
                          .catch((err: Error) => setError(err.message))
                      }
                    >
                      保存
                    </button>
                    <button className="btn ghost" onClick={() => setEditing(null)}>
                      取消
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="selectable" style={{ whiteSpace: "pre-wrap", margin: 0 }}>
                    {note.text}
                  </p>
                  <div className="row">
                    <button
                      className="btn ghost"
                      onClick={() => {
                        setEditing(note.id);
                        setDraft(note.text);
                      }}
                    >
                      编辑
                    </button>
                    <button
                      className="btn ghost"
                      onClick={() => {
                        if (confirm("删除这条笔记？")) void deleteNote(note.id).then(() => load());
                      }}
                    >
                      删除
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
