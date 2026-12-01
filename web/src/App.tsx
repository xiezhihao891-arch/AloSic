import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import PaperDetail from "./pages/PaperDetail";
import Papers from "./pages/Papers";
import PracticeHome from "./pages/PracticeHome";
import PracticeSession from "./pages/PracticeSession";
import Settings from "./pages/Settings";
import Upload from "./pages/Upload";
import WrongBook from "./pages/WrongBook";

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Papers />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/papers/:id" element={<PaperDetail />} />
        <Route path="/practice" element={<PracticeHome />} />
        <Route path="/practice/session/:attemptId" element={<PracticeSession />} />
        <Route path="/wrongbook" element={<WrongBook />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
