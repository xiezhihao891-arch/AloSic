import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { joinExtractedMaterials, topicFromMaterials } from "@shared/lookup";
import { getSettingsPublic } from "../core/ai";
import { extractFile } from "../core/extract";
import { buildHub, createHubFromFiles } from "../core/hubs";

interface FileText {
  name: string;
  text: string;
  notes: string[];
}

const ACCEPT = ".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff";

export default function CreateHubFromFiles() {
  const navigate = useNavigate();
  const [files, setFiles] = useState<FileText[]>([]);
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [useAiVision, setUseAiVision] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function onFiles(list: FileList | File[]) {
    const incoming = Array.from(list).slice(0, 12);
    if (!incoming.length) return;
    setError("");
    setBusy("正在提取文字…");
    const next = [...files];
    try {
      for (const file of incoming) {
        const result = await extractFile(file, { useAiVision });
        next.push({ name: result.filename, text: result.text, notes: result.notes });
      }
      const material = joinExtractedMaterials(next);
      setFiles(next);
      setText(material);
      if (!topic.trim()) setTopic(topicFromMaterials(material, next.map((item) => item.name)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function create() {
    setError("");
    const settings = await getSettingsPublic();
    if (!settings.hasKey) {
      setError("从文件建立枢纽需要先在「设置」里填写你自己的 API 密钥。密钥只保存在这台设备上。");
      return;
    }
    setBusy("正在根据资料建立枢纽…");
    try {
      const hub = await createHubFromFiles({
        topic,
        material: text,
        sourceNames: files.map((item) => item.name),
      });
      const built = await buildHub(hub.id);
      navigate(`/hubs/${built.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  const notes = files.flatMap((item) => item.notes.map((note) => `${item.name}：${note}`));

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">From files</p>
          <h1>从文件建立枢纽</h1>
        </div>
        <button className="btn ghost" onClick={() => navigate("/")}>
          返回枢纽
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {busy && <p className="muted">{busy}</p>}

      <div className="card stack">
        <p className="muted small">
          可以一次加入多个 PDF、Word 或照片。多张照片会放进同一个枢纽。请先校对提取出的文字，再让模型依据这些资料整理由易到难的学习路径。
        </p>
        <label className="drop">
          <input
            type="file"
            multiple
            accept={ACCEPT}
            onChange={(event) => {
              const list = event.target.files;
              if (list?.length) void onFiles(list);
              event.target.value = "";
            }}
          />
          <strong>{files.length ? `已添加 ${files.length} 个文件，可继续添加` : "选择 PDF、Word 或照片"}</strong>
          <div className="muted small">最多 12 个文件。提取结果会显示在下方，请校对后再建立。</div>
        </label>
        <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={useAiVision} onChange={(e) => setUseAiVision(e.target.checked)} />
          照片或扫描件优先使用已连接模型识图（需模型支持图像输入；失败则回退到本机 OCR）
        </label>
        {files.length > 0 && (
          <ul className="notes">
            {files.map((item) => (
              <li key={item.name}>
                {item.name}
                {item.text.trim() ? `（${item.text.trim().length} 字）` : "（未提取到文字）"}
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="field" style={{ marginTop: 16 }}>
        学习主题
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="可自动根据资料填写，也可自行修改" />
      </label>
      <label className="field" style={{ marginTop: 16 }}>
        提取文本（可直接修改）
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="也可以先粘贴资料，再点建立枢纽"
          style={{ minHeight: 240 }}
        />
      </label>
      {notes.length > 0 && (
        <ul className="notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <div className="row" style={{ margin: "16px 0" }}>
        <button className="btn" disabled={Boolean(busy) || !text.trim() || !topic.trim()} onClick={() => void create()}>
          {busy || "确认并建立枢纽"}
        </button>
        <button
          className="btn ghost"
          disabled={Boolean(busy)}
          onClick={() => {
            setFiles([]);
            setText("");
            setTopic("");
          }}
        >
          清空，开始另一个枢纽
        </button>
      </div>
    </div>
  );
}
