import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { WrongItem } from "@shared/types";
import ChemText from "../components/ChemText";
import { api, typeLabel } from "../api";

export default function WrongBook() {
  const [items, setItems] = useState<WrongItem[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [includeMastered, setIncludeMastered] = useState(false);
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<"list" | "study">("list");
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState("");

  async function load(nextSubject = subject, mastered = includeMastered) {
    const data = await api.wrongbook(nextSubject || undefined, mastered);
    setItems(data.items);
    setSubjects(data.subjects);
    setIndex(0);
    setRevealed(false);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  const current = items[index];

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Mistakes</p>
          <h1>错题本</h1>
        </div>
        {items.length > 0 && mode === "list" && (
          <button className="btn" onClick={() => setMode("study")}>
            开始重练
          </button>
        )}
      </div>
      {error && <div className="error-banner">{error}</div>}

      <div className="filter">
        <button
          className={`chip ${subject === "" ? "on" : ""}`}
          onClick={() => {
            setSubject("");
            void load("", includeMastered);
          }}
        >
          全部
        </button>
        {subjects.map((name) => (
          <button
            key={name}
            className={`chip ${subject === name ? "on" : ""}`}
            onClick={() => {
              setSubject(name);
              void load(name, includeMastered);
            }}
          >
            {name}
          </button>
        ))}
        <button
          className={`chip ${includeMastered ? "on" : ""}`}
          onClick={() => {
            const next = !includeMastered;
            setIncludeMastered(next);
            void load(subject, next);
          }}
        >
          含已掌握
        </button>
      </div>

      {items.length === 0 ? (
        <div className="empty">
          <h2>还没有错题</h2>
          <p>练习时答错，或勾选「不确定」的题目会出现在这里。</p>
        </div>
      ) : mode === "study" && current ? (
        <div>
          <p className="muted small">
            {index + 1} / {items.length} · {current.subject} · {typeLabel(current.type)}
          </p>
          <div className="q-stem"><ChemText text={current.stem} /></div>
          {revealed ? (
            <div className="card">
              <p>你上次的作答：{current.lastUserAnswer ? <ChemText text={current.lastUserAnswer} /> : "未作答"}</p>
              <p>参考答案：{current.officialAnswer ? <ChemText text={current.officialAnswer} /> : "暂无"}</p>
            </div>
          ) : (
            <button className="btn ghost" onClick={() => setRevealed(true)}>
              查看答案
            </button>
          )}
          <div className="row" style={{ marginTop: 16 }}>
            <button
              className="btn"
              onClick={async () => {
                await api.masterWrong(current.id, true);
                const nextItems = items.filter((item) => item.id !== current.id);
                setItems(nextItems);
                setRevealed(false);
                setIndex((i) => Math.min(i, Math.max(nextItems.length - 1, 0)));
              }}
            >
              已掌握
            </button>
            <button
              className="btn ghost"
              disabled={index >= items.length - 1}
              onClick={() => {
                setRevealed(false);
                setIndex((i) => i + 1);
              }}
            >
              下一题
            </button>
            <button className="btn ghost" onClick={() => setMode("list")}>
              返回列表
            </button>
          </div>
        </div>
      ) : (
        <div className="list">
          {items.map((item) => (
            <div className="item" key={item.id} style={{ cursor: "default" }}>
              <div>
                <div className="q-index">
                  {item.subject} · {typeLabel(item.type)} · {item.reason === "unsure" ? "不确定" : "答错"}
                  {item.mastered ? " · 已掌握" : ""}
                </div>
                <h3 style={{ fontWeight: 500, fontSize: 16 }}><ChemText text={item.stem.slice(0, 140)} /></h3>
                <p className="meta">
                  来自《{item.paperTitle}》 · 参考：{item.officialAnswer || "暂无"}
                </p>
              </div>
              <div className="row">
                <Link className="btn ghost" to={`/papers/${item.paperId}`}>
                  原卷
                </Link>
                <button
                  className="btn ghost"
                  onClick={async () => {
                    await api.masterWrong(item.id, !item.mastered);
                    await load();
                  }}
                >
                  {item.mastered ? "取消掌握" : "已掌握"}
                </button>
                <button
                  className="btn ghost"
                  onClick={async () => {
                    await api.deleteWrong(item.id);
                    await load();
                  }}
                >
                  移除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
