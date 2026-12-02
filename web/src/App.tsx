import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Ask from "./pages/Ask";
import ExamSession from "./pages/ExamSession";
import Exams from "./pages/Exams";
import PaperDetail from "./pages/PaperDetail";
import PaperSession from "./pages/PaperSession";
import UploadPaper from "./pages/UploadPaper";
import HubDetail from "./pages/HubDetail";
import Hubs from "./pages/Hubs";
import Lookup from "./pages/Lookup";
import CreateHubFromFiles from "./pages/CreateHubFromFiles";
import Lesson from "./pages/Lesson";
import Notes from "./pages/Notes";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Hubs />} />
        <Route path="/lookup" element={<Lookup />} />
        <Route path="/hubs/from-files" element={<CreateHubFromFiles />} />
        <Route path="/hubs/:id" element={<HubDetail />} />
        <Route path="/hubs/:id/learn/:moduleId" element={<Lesson />} />
        <Route path="/exams" element={<Exams />} />
        <Route path="/exams/upload" element={<UploadPaper />} />
        <Route path="/exams/papers/:paperId" element={<PaperDetail />} />
        <Route path="/exams/practice/:attemptId" element={<PaperSession />} />
        <Route path="/exams/:id" element={<ExamSession />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/ask" element={<Ask />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
