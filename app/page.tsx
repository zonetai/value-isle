import Link from "next/link";
import { G } from "@/components/Gloss";
import { IslandHero } from "@/components/IslandHero";
import { SrcLink } from "@/components/LayerBlocks";
import { StoryShelf } from "@/components/StoryShelf";
import { Subscribe } from "@/components/Subscribe";
import { DAILY } from "@/data/daily";
import { fmtDate, layerOf, LINE_URL, MAIL_ON, pageMeta } from "@/lib/site";

export const metadata = pageMeta(null, "中泰不動產智庫的房市觀測站：每天早上 6 點、傍晚 5 點半，估價師把影響房價的新聞整理好，每則都寫出對估價的影響。", "/");

/* 燈塔日誌：最新一天的快訊，最多 5 則 */
const LATEST = DAILY.briefs.filter((b) => b.d === DAILY.briefs[0]?.d).slice(0, 5);

/* 學估價的其他入口 */
const LEARN = [
  { href: "/notes", t: "估價師手記", s: "歷年專欄與投書，從一件案子拆開來看" },
  { href: "/roles", t: "依身分讀", s: "買房、屋主、銀行、律師……各自先看哪幾層" },
  { href: "/drill", t: "小測與辭典", s: "用真實題目練估價直覺" },
  { href: "/tower", t: "小遊戲・蓋高樓", s: "從透天厝蓋到 101，你能蓋多高？" },
];

export default function HomePage() {
  return (
    <>
      <IslandHero />

      {/* 燈塔日誌：今天的觀測 */}
      <section className="home-sec home-log">
        <div className="container hl-grid">
          <header className="hs-head">
            <span className="kicker">Lighthouse log</span>
            <h2>燈塔日誌</h2>
            <p>每天早上 6 點、傍晚 5 點半，估價師把影響房價的新聞整理好，每則都寫出對估價的影響。</p>
            <p className="hl-date">最新一期・{fmtDate(DAILY.updated)}</p>
            <Link className="btn" href="/daily">看完整的每日觀測</Link>
            <Subscribe mail={MAIL_ON} line={LINE_URL} />
          </header>
          <ol className="hl-list">
            {LATEST.map((b) => {
              const L = layerOf(b.layer);
              return (
                <li key={b.url + b.t} style={{ "--c": L.color } as React.CSSProperties}>
                  <span className="hl-layer">{L.name}<em>{b.tag}</em></span>
                  <b>{b.t}</b>
                  <p className="hl-i"><span>對估價</span><G>{b.i}</G></p>
                  <small className="hl-src"><SrcLink src={b.src} url={b.url} /></small>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* 學估價：從島民的故事開始，再往下讀手記、身分、小測 */}
      <section className="home-sec home-stories">
        <div className="container">
          <div className="hs-grid">
            <header className="hs-head">
              <span className="kicker">Learn · 學估價</span>
              <h2>島民故事</h2>
              <p>九位島民，九本故事書：看房的夫妻、房仲、老公寓屋主、銀行授信專員……每本講一份工作每天碰到的價格問題，旁邊附估價師的旁註。</p>
            </header>
            <StoryShelf />
          </div>
          <ul className="learn-links">
            {LEARN.map((l) => (
              <li key={l.href}><Link href={l.href}><b>{l.t}</b><span>{l.s}</span><i aria-hidden="true">→</i></Link></li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
