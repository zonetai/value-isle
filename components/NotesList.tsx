"use client";

import { G } from "./Gloss";
import { Fragment, useEffect, useState } from "react";
import { DATA } from "@/data/site";
import { KN } from "@/data/knowledge";
import { layerOf } from "@/lib/site";

/** 手記：年份、層次兩排篩選；點卡片展開三個重點。伺服器端先畫出全部文章（搜尋引擎看得到） */
export function NotesList() {
  const [cat, setCat] = useState("全部");
  const [yr, setYr] = useState("全部");
  const years = [...new Set(KN.articles.map((a) => a.date.slice(0, 4)))].sort().reverse();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const list = KN.articles
    .filter((a) => (cat === "全部" || a.layer === cat) && (yr === "全部" || a.date.startsWith(yr)))
    .sort((x, y) => y.date.localeCompare(x.date));
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  /* 從專題連過來時（/notes#文章代號），直接捲到那一篇並展開 */
  useEffect(() => {
    const openHash = () => {
      const id = decodeURIComponent(location.hash.slice(1)).replace(/[^\w-]/g, "");
      if (!id || !KN.articles.some((a) => a.id === id)) return;
      setCat("全部"); setYr("全部");
      setOpen((s) => new Set(s).add(id));
      setTimeout(() => document.querySelector(`.note-card[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    };
    openHash();
    addEventListener("hashchange", openHash);
    return () => removeEventListener("hashchange", openHash);
  }, []);

  return (
    <>
      <div className="note-filters" id="yearBar">
        {["全部", ...years].map((y) => (
          <button key={y} className={y === yr ? "chip on" : "chip"} onClick={() => setYr(y)}>
            {y === "全部" ? "全部年份" : y + " 年"}
            <small>{y === "全部" ? KN.articles.length : KN.articles.filter((a) => a.date.startsWith(y)).length}</small>
          </button>
        ))}
      </div>
      <div className="note-filters" id="filters">
        {["全部", ...DATA.layers.map((l) => l.id)].map((c) => (
          <button key={c} className={c === cat ? "chip on" : "chip"} onClick={() => setCat(c)}>
            {c === "全部" ? "全部" : <><span className="dot" style={{ color: layerOf(c).hex }} />{layerOf(c).name}</>}
          </button>
        ))}
      </div>
      <div className="notes-grid" id="notes">
        {list.length === 0 && <div className="card">這個條件下沒有文章。</div>}
        {list.map((a, i) => {
          const y = a.date.slice(0, 4);
          const head = i === 0 || list[i - 1].date.slice(0, 4) !== y;
          const L = layerOf(a.layer);
          return (
            <Fragment key={a.id}>
              {head && <div className="year-head"><b>{y}</b><span>{list.filter((x) => x.date.startsWith(y)).length} 篇</span></div>}
              <article
                id={a.id}
                data-id={a.id}
                className={open.has(a.id) ? "card note-card open" : "card note-card"}
                style={{ "--c": L.hex } as React.CSSProperties}
                onClick={() => toggle(a.id)}
              >
                <div className="meta"><span className="nc-layer">{L.name}</span><span>{a.date}</span><span>{a.venue}</span></div>
                <h3>{a.title}</h3>
                <div className="quote"><G>{a.quote}</G></div>
                <p><G>{a.summary}</G></p>
                <div className="takes">{a.takeaways.map((t) => <span key={t}><G>{t}</G></span>)}</div>
                <div className="aud"><span>適合：{a.audience}</span><button className="nc-more" aria-expanded={open.has(a.id)} onClick={(e) => { e.stopPropagation(); toggle(a.id); }}>{open.has(a.id) ? "收起重點" : "展開三個重點"}</button></div>
              </article>
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
