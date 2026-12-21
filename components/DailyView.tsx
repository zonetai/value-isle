"use client";

import { G } from "./Gloss";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DATA } from "@/data/site";
import { DAILY } from "@/data/daily";
import { fmtDate, layerOf } from "@/lib/site";
import type { Topic } from "@/data/daily-types";
import { SrcLink } from "./LayerBlocks";

/** 資料裡的站內連結可能還是舊寫法（notes.html#代號），換成新網址（/notes#代號） */
const siteHref = (u: string) => u.replace(/^\/?([a-z]+)\.html(?=#|$)/, (_, p: string) => (p === "index" ? "/" : "/" + p)).replace(/^(?!\/)/, "/");

/** 網址錨點：#briefs 快訊、#layer-intl 某一層的快訊、#us-midterm 某個專題 */
const readHash = () => {
  const h = location.hash.replace("#", "");
  if (h.startsWith("layer-")) return { view: "briefs", cat: h.slice(6) };
  return { view: DAILY.topics.some((t) => t.id === h) ? h : "briefs", cat: "全部" };
};

/* 一開始顯示最近 3 天：最新一天完整展開，較早的只列標題，點開才看內容 */
const PAGE_DAYS = 3;
const COUNT = Object.fromEntries(DATA.layers.map((l) => [l.id, DAILY.briefs.filter((b) => b.layer === l.id).length]));

export function DailyView() {
  const [view, setView] = useState("briefs");
  const [cat, setCat] = useState("全部");
  const [more, setMore] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const apply = () => { const s = readHash(); setView(s.view); setCat(s.cat); };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  const go = (v: string, c = "全部") => {
    setView(v); setCat(c); setMore(false);
    history.replaceState(null, "", "#" + (v === "briefs" && c !== "全部" ? "layer-" + c : v));
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  /* 專題依議題新舊排列；設了 archived 的移到「較早的專題」 */
  const live = DAILY.topics.filter((t) => !t.archived), old = DAILY.topics.filter((t) => t.archived);
  const topicBtn = (t: Topic) => {
    const L = layerOf(t.layer);
    return (
      <button key={t.id} className={t.id === view ? "dv-i on" : "dv-i"} aria-current={t.id === view ? "true" : undefined} onClick={() => go(t.id)} style={{ "--c": L.hex } as React.CSSProperties}>
        <span className="dv-l">{L.name}</span><b>{t.title}</b><small>{t.date}</small>
      </button>
    );
  };
  const list = DAILY.briefs.filter((b) => cat === "全部" || b.layer === cat);
  const allDays = [...new Set(list.map((b) => b.d))];
  const days = more ? allDays : allDays.slice(0, PAGE_DAYS);
  const rest = list.filter((b) => !days.includes(b.d)).length;

  return (
    <div className="dv" ref={top} id="tabs">
      <aside className="dv-side" aria-label="快訊與專題">
        <div className="dv-nav">
          <h2 className="dv-h">快訊</h2>
          <button className={view === "briefs" ? "dv-i dv-all on" : "dv-i dv-all"} aria-current={view === "briefs" ? "true" : undefined} onClick={() => go("briefs")}>
            <span className="dv-l">四層總覽</span><b>每日快訊</b><small>最近 {DAILY.briefs.length} 則，由新到舊</small>
          </button>
          {live.length > 0 && <h2 className="dv-h">專題<small>{live.length}</small></h2>}
          {live.map(topicBtn)}
          {old.length > 0 && <h2 className="dv-h dv-h-old">較早的專題<small>{old.length}</small></h2>}
          <div className="dv-old">{old.map(topicBtn)}</div>
        </div>
      </aside>

      <div className="dv-main">
        <div id="view-briefs" hidden={view !== "briefs"}>
          <div className="dv-filter" id="filters" role="group" aria-label="依層篩選">
            {["全部", ...DATA.layers.map((l) => l.id)].map((c) => (
              <button key={c} className={c === cat ? "on" : undefined} aria-pressed={c === cat} onClick={() => go("briefs", c)} style={c === "全部" ? undefined : { "--c": layerOf(c).hex } as React.CSSProperties}>
                {c === "全部" ? "全部" : layerOf(c).name}<small className="num">{c === "全部" ? DAILY.briefs.length : COUNT[c]}</small>
              </button>
            ))}
          </div>
          <div className="feed" id="feed">
            {days.length === 0 && <p className="feed-empty">這個分類目前沒有快訊。</p>}
            {days.map((d, di) => {
              const items = list.filter((b) => b.d === d);
              return (
                <section className={di === 0 ? "day" : "day day-c"} key={d}>
                  <header className="day-head"><h2>{fmtDate(d)}</h2><span>{items.length} 則</span></header>
                  {items.map((b) => {
                    const L = layerOf(b.layer);
                    if (di > 0) return (
                      <details className="brief-c" key={b.url + b.t} style={{ "--c": L.hex } as React.CSSProperties}>
                        <summary><span className="br-layer">{L.name}</span><b>{b.t}</b><i aria-hidden="true" /></summary>
                        <div className="brc-body">
                          <p className="br-s"><G>{b.s}</G></p>
                          {b.i && <p className="br-i"><span className="br-ih">對估價的影響</span><G>{b.i}</G></p>}
                          <div className="src"><SrcLink src={b.src} url={b.url} /></div>
                        </div>
                      </details>
                    );
                    return (
                      <article className="brief" key={b.url + b.t} style={{ "--c": L.hex } as React.CSSProperties}>
                        <div className="br-meta"><span className="br-layer">{L.name}</span>{b.tag && <span className="br-tag">{b.tag}</span>}</div>
                        <div className="br-body">
                          <h3>{b.t}</h3>
                          <p className="br-s"><G>{b.s}</G></p>
                          {b.i && <p className="br-i"><span className="br-ih">對估價的影響</span><G>{b.i}</G></p>}
                          <div className="src"><SrcLink src={b.src} url={b.url} /></div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              );
            })}
            {rest > 0 && <button className="btn ghost dv-more" onClick={() => setMore(true)}>看更早的快訊（還有 {rest} 則）</button>}
          </div>
        </div>

        {DAILY.topics.map((t) => <TopicView key={t.id} t={t} hidden={view !== t.id} onBack={() => go("briefs")} />)}
      </div>
    </div>
  );
}

/** 粗估閱讀時間：中文一分鐘約 400 字 */
const readMin = (t: Topic) => Math.max(1, Math.round(JSON.stringify(t).replace(/https?:[^"]+/g, "").replace(/[\u0000-\u007f]/g, "").length / 400));

function TopicView({ t, hidden, onBack }: { t: Topic; hidden: boolean; onBack: () => void }) {
  const L = layerOf(t.layer);
  const { groups, themes } = t;
  return (
    <div id={`topic-${t.id}`} hidden={hidden} style={{ "--c": L.hex } as React.CSSProperties}>
      <button className="dv-back" onClick={onBack}>← 回到每日快訊</button>
      <div className="topic-head" style={{ "--c": L.hex } as React.CSSProperties}>
        <span className="ld-label">專題・{L.name}<span className="th-date">{t.date}・約 {readMin(t)} 分鐘讀完</span></span>
        <h2>{t.title}</h2>
        <div className="status">{t.status}</div>
        <p><G>{t.summary}</G></p>
      </div>
      {groups?.map((g) => (
        <div className="tgroup" key={g.name}>
          <h3>{g.name}</h3>
          <div className="tgrid">
            {g.items.map((it) => (
              <div className="titem" key={it.t}><b>{it.t}</b><p><G>{it.s}</G></p><div className="src"><SrcLink src={it.src} url={it.url} /></div></div>
            ))}
          </div>
        </div>
      ))}
      {themes && (
        <div className="themes">
          {themes.map((th, i) => (
            <details className="theme" key={th.t} open={i === 0}>
              <summary><span className="n">{String(i + 1).padStart(2, "0")}</span><span><b>{th.t}</b><small>{th.s}</small></span></summary>
              <div className="pos">
                {th.positions.map((p) => (
                  <div className="p" key={p.who + p.say}>
                    <div className="who">{p.who}</div>
                    <div className="say"><G>{p.say}</G></div>
                    <div className="src"><SrcLink src={p.src} url={p.url} />{p.date ? `　${p.date}` : ""}</div>
                  </div>
                ))}
              </div>
              {th.note && <div className="tnote">{th.note}</div>}
              {th.i && <div className="impact"><G>{th.i}</G></div>}
            </details>
          ))}
        </div>
      )}
      {t.columns && t.columns.length > 0 && (
        <div className="tgroup tcols">
          <h3>專欄怎麼寫</h3>
          <div className="tgrid">
            {t.columns.map((c) => {
              const ext = /^https?:/.test(c.url);
              const inner = (
                <>
                  <span className="tcol-meta">{c.venue}{c.d ? "・" + c.d : ""}</span>
                  <b>{c.t}</b>
                  <p><G>{c.note ?? ""}</G></p>
                  <span className="tcol-go">{ext ? "讀全文" : "看重點摘要"}</span>
                </>
              );
              return ext
                ? <a key={c.url} className="titem tcol" href={c.url} target="_blank" rel="noopener">{inner}</a>
                : <Link key={c.url} className="titem tcol" href={siteHref(c.url)}>{inner}</Link>;
            })}
          </div>
        </div>
      )}
      <div className="two-col topic-foot">
        <div><h3>估價師怎麼讀</h3><p><G>{t.appraiser}</G></p></div>
        <div><h3>接下來看什麼</h3><div className="bullets" style={{ marginTop: 10 }}>{(t.watch ?? []).map((w) => <div key={w}><G>{w}</G></div>)}</div></div>
      </div>
    </div>
  );
}
