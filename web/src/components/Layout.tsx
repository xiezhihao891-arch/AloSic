import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";

const links = [
  { to: "/", label: "枢纽", en: "Hubs", end: true },
  { to: "/exams", label: "考试", en: "Exams" },
  { to: "/notes", label: "笔记", en: "Notes" },
  { to: "/ask", label: "问答", en: "Ask" },
  { to: "/settings", label: "设置", en: "Settings" },
];

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-row">
            <img className="mark" src="/icons/alpha-mark.svg" width={28} height={28} alt="" />
            <strong>AloSic</strong>
          </div>
          <span>Guided learning</span>
        </div>
        <nav className="menu">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? "active" : "")}>
              <span className="zh">{link.label}</span>
              <span className="en">{link.en}</span>
            </NavLink>
          ))}
        </nav>
        <div className="foot">
          <NavLink to="/lookup">查词</NavLink>
          <div>密钥只保存在本机</div>
        </div>
      </aside>
      <header className="topbar">
        <span className="brand-row">
          <img className="mark" src="/icons/alpha-mark.svg" width={22} height={22} alt="" />
          <strong>AloSic</strong>
        </span>
        <NavLink to="/lookup" className="topbar-lookup">
          查词
        </NavLink>
      </header>
      <main className="main">{children}</main>
      <nav className="tabbar tabbar-5">
        {links.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? "active" : "")}>
            <span>{link.label}</span>
            <span className="en">{link.en}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
