import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, formatTime } from "../api";

interface Row {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  questionCount: number;
  isAiGenerated?: boolean;
  hasListening?: boolean;
}

export default function Papers() {
  const navigate = useNavigate();
  const [papers, setPapers] = useState<Row[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .papers()
      .then((data) => setPapers(data.papers))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="sub">Papers</p>
          <h1>题库</h1>
        </div>
        <div className="row">
          <Link className="btn" to="/upload">
            上传试卷
          </Link>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {papers.length === 0 ? (
        <div className="empty">
          <h2>还没有试卷</h2>
          <p>上传 PDF、Word 或图片，校对文字后即可做成在线题库。也可以稍后让已连接的模型生成答案或相似卷。</p>
          <p>
            <Link className="btn" to="/upload">
              开始上传
            </Link>
          </p>
        </div>
      ) : (
        <div className="list">
          {papers.map((paper) => (
            <button key={paper.id} className="item" onClick={() => navigate(`/papers/${paper.id}`)}>
              <div>
                <h3>{paper.title}</h3>
                <p className="meta">
                  {paper.subject || "未分类"} · {paper.questionCount} 题 · {formatTime(paper.updatedAt)}
                </p>
              </div>
              <div>
                {paper.isAiGenerated && <span className="badge">相似卷</span>}
                {paper.hasListening && <span className="badge">听力</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
