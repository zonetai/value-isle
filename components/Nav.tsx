"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DATA } from "@/data/site";
import { ABOUT, NAV, navOf } from "@/lib/site";
import { Icon, Logo } from "./Icon";
import { ShareButton } from "./Share";

export function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null), prog = useRef<HTMLElement>(null), toTop = useRef<HTMLButtonElement>(null);

  /* 閱讀進度條、捲動後導覽列加陰影、捲過 700px 出現「回到頁首」（直接改 class，不重畫元件） */
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight, y = scrollY;
      if (prog.current) prog.current.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      nav.current?.classList.toggle("scrolled", y > 8);
      toTop.current?.classList.toggle("on", y > 700);
    };
    const handler = () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } };
    addEventListener("scroll", handler, { passive: true });
    onScroll();
    return () => removeEventListener("scroll", handler);
  }, [path]);

  /* 換頁就收起選單；點選單外面或按 Esc 也收起 */
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (links.current && !links.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("click", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("click", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <>
    <nav className="nav" ref={nav}>
      <i className="nav-progress" ref={prog} />
      <div className="container">
        <Link className="brand" href="/">
          <Logo className="logo" />
          <span><b>價值島</b><small><span className="bs-long">中泰不動產智庫・</span>每日房市觀測</small></span>
        </Link>
        <ShareButton className="nav-share" />
        <button
          className="nav-toggle"
          aria-label="選單"
          aria-expanded={open}
          onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        >
          <Icon name={open ? "close" : "menu"} />
        </button>
        <div className={open ? "nav-links open" : "nav-links"} ref={links}>
          {NAV.map((n) => {
            const on = navOf(path)?.href === n.href;
            return (
              <Link key={n.href} href={n.href} className={on ? "on" : undefined} aria-current={path === n.href ? "page" : undefined}>
                {n.label}
              </Link>
            );
          })}
          <Link href={ABOUT.href} className={"nav-about" + (path === ABOUT.href ? " on" : "")} aria-current={path === ABOUT.href ? "page" : undefined}>{ABOUT.label}</Link>
        </div>
        <Link className="season-now" href="/weather" title="本所依四層架構判讀的目前市場季節；點了看判斷依據">
          <span className="sn-i"><Icon name={DATA.seasons[DATA.currentSeason].icon} /></span>
          <span className="sn-t"><small>目前市場</small><b>{DATA.seasons[DATA.currentSeason].name}期</b></span>
        </Link>
      </div>
    </nav>
    <SubNav path={path} />
    <button className="to-top" ref={toTop} aria-label="回到頁首" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}><Icon name="up" /></button>
    </>
  );
}

/** 有子頁的區（四層市場、學估價）：導覽列下方的分頁列 */
function SubNav({ path }: { path: string }) {
  const g = navOf(path);
  if (!g?.children) return null;
  return (
    <div className="subnav">
      <div className="container">
        <span className="subnav-t">{g.label}</span>
        <div className="subnav-links">
          {g.children.map((c) => (
            <Link key={c.href} href={c.href} className={c.href === path ? "on" : undefined} aria-current={c.href === path ? "page" : undefined}>{c.label}</Link>
          ))}
        </div>
      </div>
    </div>
  );
}
