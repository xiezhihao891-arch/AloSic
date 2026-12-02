import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { SOURCE_PROVIDER_LABEL } from "@shared/retrieveParse";
import { lookupHref } from "@shared/lookup";
import { AiConfigError } from "../core/ai";
import { lookupTerm, type TermLookupResult } from "../core/lookup";

export default function Lookup() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState(params.get("q") ?? "");
  const [result, setResult] = useState<TermLookupResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(value = term) {
    const query = value.trim();
    if (!query) {
      setError("请先输入一个词语。");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    setParams({ q: query }, { replace: true });
    try {
      setResult(await lookupTerm(query));
    } catch (err) {
      const message = err instanceof AiConfigError || err instanceof Error ? err.message : "查询失败。";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const initial = (params.get("q") ?? "").trim();
    if (initial) void run(initial);
    // only on first mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Lookup</p>
          <h1>查词</h1>
        </div>
        <button className="btn ghost" onClick={() => navigate("/")}>
          返回枢纽
        </button>
      </div>
      <div className="card stack">
        <p className="muted small">先在百度百科、有道词典等国内通常可访问的来源检索，再由模型写出释义，并对照你已经建立的学习枢纽，说明它出现在哪一步、起什么作用。</p>
        <label className="field">
          词语
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="例如：分离定律、矩阵、叶绿体"
            onKeyDown={(e) => {
              if (e.key === "Enter") void run();
            }}
          />
        </label>
        <div className="row">
          <button className="btn" disabled={busy || !term.trim()} onClick={() => void run()}>
            {busy ? "正在检索…" : "查询"}
          </button>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}

      {result && (
        <div className="stack" style={{ marginTop: 20 }}>
          <div className="card stack">
            <h2 style={{ margin: 0 }}>{result.term}</h2>
            {(result.phonetic || result.pos) && (
              <p className="muted small">
                {result.phonetic ? `读音：${result.phonetic}` : ""}
                {result.phonetic && result.pos ? " · " : ""}
                {result.pos ? `词性：${result.pos}` : ""}
              </p>
            )}
            <p style={{ whiteSpace: "pre-wrap" }}>{result.definition}</p>
            {result.retrievalNote && <p className="muted small">{result.retrievalNote}</p>}
            {result.sources.length > 0 && (
              <ul className="notes">
                {result.sources.map((source) => (
                  <li key={source.url}>
                    {SOURCE_PROVIDER_LABEL[source.provider]}：
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card stack">
            <h3 style={{ marginTop: 0 }}>与学习枢纽的联系</h3>
            {result.unmatched ? (
              <p className="muted">这个词目前还没有出现在你已建立的枢纽里。仍可先记下释义，之后在相关主题的枢纽中可能会用到。</p>
            ) : (
              <div className="list">
                {result.links.map((link) => (
                  <Link key={`${link.hubId}-${link.moduleId ?? "hub"}-${link.where}`} className="item" to={lookupHref(link)}>
                    <div>
                      <h3>{link.hubTitle}</h3>
                      <p className="meta">
                        {link.moduleTitle
                          ? `第 ${typeof link.moduleOrder === "number" ? link.moduleOrder + 1 : ""} 步：${link.moduleTitle}`.replace("第  步", "步骤")
                          : `主题：${link.hubTopic}`}
                      </p>
                      {link.role && <p style={{ margin: "8px 0 0" }}>{link.role}</p>}
                      {!link.role && link.excerpt && <p className="muted small">{link.excerpt}</p>}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
