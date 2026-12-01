import { useEffect, useState } from "react";
import { addNote, listNotes } from "../core/notes";
import type { Note } from "@shared/learn";

function currentSelection(): string {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return "";
  return sel.toString().replace(/\u00a0/g, " ").trim();
}

export default function NoteTools({
  hubId,
  source,
  moduleId,
}: {
  hubId: string;
  source: Note["source"];
  moduleId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    setNotes(await listNotes(hubId));
  }

  useEffect(() => {
    void refresh();
  }, [hubId]);

  useEffect(() => {
    const update = () => setSelected(currentSelection());
    document.addEventListener("selectionchange", update);
    document.addEventListener("mouseup", update);
    document.addEventListener("touchend", update);
    return () => {
      document.removeEventListener("selectionchange", update);
      document.removeEventListener("mouseup", update);
      document.removeEventListener("touchend", update);
    };
  }, []);

  async function save(text: string) {
    setError("");
    setMessage("");
    try {
      await addNote({ hubId, text, source, moduleId });
      setMessage("已存入这个枢纽的笔记。");
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <button className="note-fab" type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label="笔记浮窗">
        笔记
      </button>
      {open && (
        <div className="note-dock" role="dialog" aria-label="笔记浮窗">
          <div className="note-dock-head">
            <strong>笔记</strong>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              收起
            </button>
          </div>
          <p className="muted small">
            在正文里长按或拖选句子，再点下面的按钮存入本枢纽笔记。浮窗保持较小，不会挡住整页。
          </p>
          {selected ? <p className="note-preview">已选中：{selected.slice(0, 180)}{selected.length > 180 ? "…" : ""}</p> : <p className="muted small">还没有选中文字。</p>}
          <button className="btn" type="button" disabled={!selected} onClick={() => void save(selected)}>
            将选中内容存入笔记
          </button>
          {message && <p className="small">{message}</p>}
          {error && <p className="small error-inline">{error}</p>}
          {notes[0] && <p className="muted small">最近一条：{notes[0].text.slice(0, 80)}</p>}
        </div>
      )}
    </>
  );
}
