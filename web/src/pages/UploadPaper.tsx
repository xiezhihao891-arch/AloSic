import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Question } from "@shared/types";
import ChemText from "../components/ChemText";
import { typeLabel } from "../api";
import { extractFile } from "../core/extract";
import { createPaper, parsePaperText } from "../core/papers";

export default function UploadPaper() {
  const navigate = useNavigate();
  const [fileName, setFileName] = useState("");
  const [text, setText] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [useAiVision, setUseAiVision] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [sourceType, setSourceType] = useState<"pdf" | "docx" | "image" | "text">("text");

  async function onFile(file: File) {
    setError("");
    setBusy("正在提取文字…");
    try {
      const result = await extractFile(file, { useAiVision });
      setFileName(result.filename);
      setText(result.text);
      setNotes(result.notes);
      setSourceType(result.kind);
      if (!title) setTitle(result.filename.replace(/\.[^.]+$/, ""));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function parse(useAi: boolean) {
    setError("");
    setBusy(useAi ? "正在用模型切题…" : "正在按规则切题…");
    try {
      const result = await parsePaperText(text, useAi);
      setQuestions(result.questions);
      if (result.title && (!title || title === fileName.replace(/\.[^.]+$/, ""))) setTitle(result.title);
      if (result.subject && !subject) setSubject(result.subject);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setError("");
    setBusy("正在保存…");
    try {
      const paper = await createPaper({
        title: title || "未命名试卷",
        subject: subject || "未分类",
        extractedText: text,
        questions,
        sourceType,
        sourceName: fileName,
      });
      navigate(`/exams/papers/${paper.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Upload</p>
          <h1>上传试卷</h1>
        </div>
        <Link className="btn ghost" to="/exams">
          返回考试
        </Link>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {busy && <p className="muted">{busy}</p>}

      <label className="drop">
        <input
          type="file"
          accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void onFile(file);
          }}
        />
        <strong>{fileName || "选择 PDF、Word 或图片"}</strong>
        <div className="muted small">提取结果会先显示在下方，请校对后再做成在线练习。</div>
      </label>

      <label className="field" style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <input type="checkbox" checked={useAiVision} onChange={(e) => setUseAiVision(e.target.checked)} />
        扫描件或图片优先使用已连接模型识图（需模型支持图像输入；失败则回退到本机 OCR）
      </label>

      <div className="grid-2" style={{ marginTop: 20 }}>
        <label className="field">
          标题
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="试卷标题" />
        </label>
        <label className="field">
          科目标签
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="例如 化学、英语" />
        </label>
      </div>

      <label className="field" style={{ marginTop: 16 }}>
        提取文本（可直接修改）
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="也可以直接粘贴试卷文字" />
      </label>
      {notes.length > 0 && (
        <ul className="notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <div className="row" style={{ margin: "16px 0" }}>
        <button className="btn ghost" disabled={!text.trim() || Boolean(busy)} onClick={() => void parse(false)}>
          按规则切题
        </button>
        <button className="btn" disabled={!text.trim() || Boolean(busy)} onClick={() => void parse(true)}>
          用 AI 切题
        </button>
        <button className="btn ghost" disabled={Boolean(busy)} onClick={() => void save()}>
          保存并继续
        </button>
      </div>

      {questions.length > 0 && (
        <div className="list">
          {questions.map((q, i) => (
            <div className="item" key={q.id} style={{ cursor: "default" }}>
              <div>
                <div className="q-index">
                  {i + 1} · {typeLabel(q.type)}
                </div>
                <h3 style={{ fontWeight: 500, fontSize: 16 }}>
                  <ChemText text={q.stem.slice(0, 140)} />
                </h3>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
