import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, formatTime } from "../api";

interface Row {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  questionCount: number;
  isAiGenerated?: boolean;
}

export default function PracticeHome() {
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
          <p className="sub">Practice</p>
          <h1>练习</h1>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {papers.length === 0 ? (
        <div className="empty">
          <h2>题库是空的</h2>
          <p>先上传一份试卷，再回到这里练习。</p>
        </div>
      ) : (
        <div className="list">
          {papers.map((paper) => (
            <button key={paper.id} className="item" onClick={() => navigate(`/papers/${paper.id}`)}>
              <div>
                <h3>{paper.title}</h3>
                <p className="meta">
                  {paper.subject} · {paper.questionCount} 题 · {formatTime(paper.updatedAt)}
                </p>
              </div>
              <div>{paper.isAiGenerated && <span className="badge">相似卷</span>}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
