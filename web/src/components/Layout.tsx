import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";

const links = [
  { to: "/", label: "题库", en: "Papers", end: true },
  { to: "/practice", label: "练习", en: "Practice" },
  { to: "/wrongbook", label: "错题", en: "Mistakes" },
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
          <span>Local exam studio</span>
        </div>
        <nav className="menu">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? "active" : "")}>
              <span className="zh">{link.label}</span>
              <span className="en">{link.en}</span>
            </NavLink>
          ))}
        </nav>
        <div className="foot">密钥只保存在本机</div>
      </aside>
      <header className="topbar">
        <span className="brand-row">
          <img className="mark" src="/icons/alpha-mark.svg" width={22} height={22} alt="" />
          <strong>AloSic</strong>
        </span>
        <span>LOCAL</span>
      </header>
      <main className="main">{children}</main>
      <nav className="tabbar">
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
