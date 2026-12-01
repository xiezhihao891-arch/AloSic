import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Ask from "./pages/Ask";
import ExamSession from "./pages/ExamSession";
import Exams from "./pages/Exams";
import HubDetail from "./pages/HubDetail";
import Hubs from "./pages/Hubs";
import Lesson from "./pages/Lesson";
import Notes from "./pages/Notes";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Hubs />} />
        <Route path="/hubs/:id" element={<HubDetail />} />
        <Route path="/hubs/:id/learn/:moduleId" element={<Lesson />} />
        <Route path="/exams" element={<Exams />} />
        <Route path="/exams/:id" element={<ExamSession />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/ask" element={<Ask />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
