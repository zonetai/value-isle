"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { DATA } from "@/data/site";
import { layerOf } from "@/lib/site";
import { G } from "./Gloss";

const ROLES = DATA.roles;

/** 迷你島：選了身分後，該身分關心的層次依序亮起 */
function MiniIsle({ lit }: { lit: string[] }) {
  const on = (z: string) => (lit.includes(z) ? "zone on" : "zone");
  return (
    <svg viewBox="0 0 520 260">
      <rect width="520" height="260" fill="#dceef3" />
      <g className={on("policy")}><ellipse cx="120" cy="50" rx="46" ry="16" fill="#fff" /><ellipse cx="150" cy="42" rx="30" ry="18" fill="#fff" /><ellipse cx="380" cy="60" rx="40" ry="14" fill="#fff" /><text x="120" y="88" textAnchor="middle" fontSize="12" fontWeight="700" fill="#84501b">01 政策氣候</text></g>
      <g className={on("intl")}><path d="M20 150 C 80 140, 120 160, 180 150" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 8" /><path d="M340 230 C 400 220, 440 240, 500 230" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="8 8" /><rect x="420" y="130" width="60" height="14" rx="3" fill="#52646a" /><rect x="430" y="120" width="12" height="10" fill="#f75c2f" /><rect x="446" y="120" width="12" height="10" fill="#f2b93b" /><text x="450" y="166" textAnchor="middle" fontSize="12" fontWeight="700" fill="#3a5f84">02 國際海象</text></g>
      <g className={on("market")}><rect x="40" y="130" width="22" height="90" rx="5" fill="#fff" /><rect x="44" y="170" width="14" height="46" rx="3" fill="#2e6b5c" /><text x="51" y="240" textAnchor="middle" fontSize="12" fontWeight="700" fill="#2e6b5c">03 市場潮位</text></g>
      <g className={on("ind")}><polygon points="160,200 260,230 380,200 360,160 260,140 180,160" fill="#9fcf86" /><rect x="235" y="90" width="34" height="80" fill="#e9eef3" /><rect x="275" y="120" width="34" height="50" fill="#dfe3e2" /><rect x="200" y="130" width="30" height="40" fill="#efe9dd" /><text x="270" y="250" textAnchor="middle" fontSize="12" fontWeight="700" fill="#7a5a78">04 個別條件</text></g>
    </svg>
  );
}

function Detail({ i }: { i: number }) {
  const r = ROLES[i];
  const [lit, setLit] = useState<string[]>([]);
  useEffect(() => {
    setLit([]);
    const ts = r.layers.map((id, k) => setTimeout(() => setLit((x) => [...x, id]), 200 + k * 350));
    return () => ts.forEach(clearTimeout);
  }, [i, r.layers]);
  return (
    <div className="rx-card">
      <span className="kicker">{r.group === "pro" ? "How to use" : "Reading route"}</span>
      <h3>{r.t}</h3>
      <p className="rx-s"><G>{r.s}</G></p>
      <div className="rx-mini"><MiniIsle lit={lit} /></div>
      <h4 className="rx-sub">先看哪幾層</h4>
      <ol className="rx-layers">
        {r.layers.map((id) => { const L = layerOf(id); return <li key={id} style={{ "--c": L.hex } as React.CSSProperties}><Link href={L.page}>{L.name}<i aria-hidden="true">→</i></Link></li>; })}
      </ol>
      <h4 className="rx-sub">{r.group === "pro" ? "怎麼用這座島" : "看價的順序"}</h4>
      <ol className="rx-steps">{r.steps.map((s) => <li key={s}><G>{s}</G></li>)}</ol>
      <p className="rx-svc"><G>{r.svc}</G></p>
    </div>
  );
}

export function RoleExplorer() {
  const [on, setOn] = useState(0);
  const det = useRef<HTMLDivElement>(null);
  const idx = ROLES.map((_, i) => i);
  const clients = idx.filter((i) => !ROLES[i].group), pros = idx.filter((i) => ROLES[i].group === "pro");

  /* 從首頁帶 #r2、#pro 這種錨點進來時直接選取 */
  useEffect(() => {
    const m = location.hash.match(/^#r(\d+)$/);
    const i = m && ROLES[+m[1]] ? +m[1] : location.hash === "#pro" ? pros[0] : null;
    if (i === null) return;
    setOn(i);
    setTimeout(() => document.getElementById(`r${i}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (i: number) => {
    setOn(i);
    const d = det.current;
    if (d && getComputedStyle(d).display !== "none" && d.getBoundingClientRect().top < 0) d.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const item = (i: number) => {
    const r = ROLES[i];
    return (
      <Fragment key={i}>
        <button id={`r${i}`} className={on === i ? "rx-i on" : "rx-i"} aria-pressed={on === i} onClick={() => pick(i)}>
          <b>{r.t}</b><span>{r.s}</span>
        </button>
        {on === i && <div className="rx-inline"><Detail i={i} /></div>}
      </Fragment>
    );
  };
  return (
    <div className="rx">
      <div className="rx-list" role="group" aria-label="選擇身分">
        <h2 className="rx-h">一般委託人<small>買房、賣房、借錢、開發、都更、訴訟</small></h2>
        {clients.map(item)}
        <h2 className="rx-h" id="pro">專業人士<small>工作上會碰到不動產價格的人</small></h2>
        {pros.map(item)}
      </div>
      <div className="rx-detail" ref={det} aria-live="polite"><Detail i={on} /></div>
    </div>
  );
}
