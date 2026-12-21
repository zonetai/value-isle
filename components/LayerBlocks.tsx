import Link from "next/link";
import { DAILY } from "@/data/daily";
import { layerOf, md } from "@/lib/site";
import { G } from "./Gloss";

/** 出處連結：有網址就開新分頁，附 ↗ */
export function SrcLink({ src, url }: { src?: string; url?: string }) {
  if (!url) return <>{src ?? ""}</>;
  return <a href={url} target="_blank" rel="noopener">{src} ↗</a>;
}

/** 頁首最上面的報頭條：刊名與日期，像報紙每一版的版頭 */
const WK = ["日", "一", "二", "三", "四", "五", "六"];
export function Folio({ label, en }: { label?: string; en?: string }) {
  const [y, m, d] = DAILY.updated.split("-").map(Number);
  const wk = WK[new Date(DAILY.updated + "T00:00:00").getDay()];
  return (
    <div className="ph-folio">
      <span className="ph-en">VALUE ISLE{en ? ` · ${en}` : ""}</span>
      {label && <span className="ph-zh">{label}</span>}
      <span className="ph-date">{y} 年 {m} 月 {d} 日　星期{wk}</span>
    </div>
  );
}

/** 頁首：標題、說明、屬於第幾層；mark 是右側淡淡的層次浮水印圖示，extra 放在說明下面（例如季節選擇器） */
export function PageHero({ title, en, children, badge, color, extra }: { title: string; en?: string; children: React.ReactNode; badge?: string; color?: string; mark?: string; extra?: React.ReactNode }) {
  return (
    <section className="page-hero">
      <div className="container">
        <Folio en={en} />
        <h1>{title}</h1>
        <p><G>{children}</G></p>
        {badge && <div className="layer-badge" style={{ "--c": color } as React.CSSProperties}><i />{badge}</div>}
        {extra}
      </div>
    </section>
  );
}

/** 專題摘要只取第一句 */
const firstLine = (t: string) => { const i = t.indexOf("。"); return i > 0 ? t.slice(0, i + 1) : t; };

/** 各層頁面上方的「最新動態」：左邊是這一層正在追的專題，右邊是最新快訊 */
export function LayerDaily({ layer, title, desc, n = 3, briefs = true }: { layer: string; title?: string; desc?: string; n?: number; briefs?: boolean }) {
  const L = layerOf(layer);
  const items = briefs ? DAILY.briefs.filter((b) => b.layer === layer).slice(0, n) : [];
  const topics = DAILY.topics.filter((t) => t.layer === layer && !t.archived);
  if (!items.length && !topics.length) return null;
  return (
    <div className="layer-daily" id="layerDaily" style={{ "--c": L.hex } as React.CSSProperties}>
      <header className="ld-head">
        <div>
          <span className="kicker">Latest · {md(DAILY.updated)} 更新</span>
          <h2>{title ?? L.name + "的最新動態"}</h2>
        </div>
        <p>{desc ?? "每日觀測裡屬於這一層的專題與快訊。每天早晚各整理一次，每則附出處與對估價的影響。"}</p>
        <Link className="ld-all" href={`/daily#layer-${layer}`}>看這一層全部動態 →</Link>
      </header>
      <div className={!items.length ? "ld-cols topics-only" : topics.length ? "ld-cols" : "ld-cols one"}>
        {topics.length > 0 && (
          <div className="ld-topics">
            <h3 className="ld-sub">正在追的專題</h3>
            {topics.map((t) => (
              <Link className="ld-topic" key={t.id} href={`/daily#${t.id}`}>
                <small>{t.date}</small>
                <b>{t.title}</b>
                <p><G>{firstLine(t.summary ?? "")}</G></p>
                <span className="go">看專題 →</span>
              </Link>
            ))}
          </div>
        )}
        {items.length > 0 && <div className="ld-briefs">
          <h3 className="ld-sub">最新快訊</h3>
          {items.map((b) => (
            <article className="ld-item" key={b.url + b.t}>
              <div className="ld-m"><span className="date">{md(b.d)}</span>{b.tag && <span className="ld-tag">{b.tag}</span>}</div>
              <div>
                <h4>{b.t}</h4>
                <p><G>{b.s}</G></p>
                {b.i && <p className="ld-i"><span className="ld-ih">對估價的影響</span><G>{b.i}</G></p>}
                <div className="src"><SrcLink src={b.src} url={b.url} /></div>
              </div>
            </article>
          ))}
        </div>}
      </div>
    </div>
  );
}

/** 「這一層的觀測項目」：編號清單，每項附對估價的影響 */
export function LayerItems({ layer }: { layer: string }) {
  const L = layerOf(layer);
  return (
    <ol className="obs-list" id="items" style={{ "--c": L.hex } as React.CSSProperties}>
      {L.items.map((i, k) => (
        <li key={i.t}>
          <span className="obs-n">{String(k + 1).padStart(2, "0")}</span>
          <div>
            <h3>{i.t}</h3>
            <p><G>{i.s}</G></p>
          </div>
          <p className="obs-i"><span className="obs-ih">對估價</span><G>{i.i}</G></p>
        </li>
      ))}
    </ol>
  );
}
