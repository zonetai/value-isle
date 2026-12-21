import Link from "next/link";
import { G } from "@/components/Gloss";
import { FactDeck } from "@/components/FactDeck";
import { FlowChain } from "@/components/FlowChain";
import { IslandHero } from "@/components/IslandHero";
import { SrcLink } from "@/components/LayerBlocks";
import { VerdictText } from "@/components/SeasonParts";
import { StoryShelf } from "@/components/StoryShelf";
import { DAILY } from "@/data/daily";
import { DATA } from "@/data/site";
import { fmtDate, layerOf, pageMeta } from "@/lib/site";

export const metadata = pageMeta(null, "一塊地的價格，從四層看起：國際海象、政策氣候、市場潮位、個別條件。中泰不動產智庫整理的互動式市場觀測站，附每日觀測與估價師判讀。", "/");

/* 燈塔日誌：最新一天的快訊，最多 5 則 */
const LATEST = DAILY.briefs.filter((b) => b.d === DAILY.briefs[0]?.d).slice(0, 5);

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
            <p>每天早上 6 點、傍晚 5 點半，把影響房地產價格的新聞整理成一則一則，每則附「對估價的影響」和原始出處。</p>
            <dl className="hl-meta">
              <div><dt>最新一期</dt><dd>{fmtDate(DAILY.updated)}</dd></div>
              <div><dt>近 45 天</dt><dd><span className="num">{DAILY.briefs.length}</span> 則快訊</dd></div>
            </dl>
            <Link className="btn" href="/daily">翻開今天的日誌</Link>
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

      {/* 島民故事：書架 */}
      <section className="home-sec home-stories">
        <div className="container hs-grid">
          <header className="hs-head">
            <span className="kicker">Islanders · 9 stories</span>
            <h2>島民故事</h2>
            <p>島上住著九位島民：看房的年輕夫妻、房仲、老公寓屋主、銀行授信專員……每人有一本自己的故事書，講這份工作每天碰到什麼，旁邊附估價師的旁註。</p>
            <p className="hs-legend">書背顏色是這位島民最常碰到的那一層：<b className="lg-policy">政策氣候</b>、<b className="lg-market">市場潮位</b>、<b className="lg-ind">個別條件</b>。</p>
          </header>
          <StoryShelf />
        </div>
      </section>

      {/* 四層市場：索引 */}
      <section className="home-sec home-layers">
        <div className="container">
          <header className="hs-head hs-row">
            <div>
              <span className="kicker">Four layers</span>
              <h2>四層市場</h2>
            </div>
            <p>天上看政策，海上看國際，岸邊看市場潮位，最後才落到島上這塊地本身。前三層決定一個區域、一個時點的大水位；最後一層決定同一條街上、這一戶跟隔壁差多少。</p>
          </header>
          <ol className="layer-index">
            {DATA.layers.map((l) => (
              <li key={l.id} style={{ "--c": l.color } as React.CSSProperties}>
                <Link href={l.page}>
                  <span className="li-n num">{l.n}</span>
                  <span className="li-name"><b>{l.name}</b><small>{l.en}</small></span>
                  <span className="li-desc">{l.desc}</span>
                  <span className="li-go">{l.page.startsWith("/daily") ? "看最新動態" : `${l.items.length} 個觀測項目`}<i aria-hidden="true">→</i></span>
                </Link>
              </li>
            ))}
          </ol>
          <div className="home-verdict">
            <div className="hv-season">
              <VerdictText />
              <FlowChain />
            </div>
            <div className="hv-use">
              <h3>估價師怎麼用這座島</h3>
              <p>前三層決定「這個區域、這個時點」的大水位，是比較法裡的<b>期日修正</b>與<b>區域因素</b>；最後一層才是<b>個別因素</b>。同一條街、同一棟樓，差一個條件就差一個調整率。所以估價師先看海、看天、看潮，最後才拿尺量這塊地。</p>
            </div>
          </div>
        </div>
      </section>

      {/* 從你的身分讀起 */}
      <section className="home-sec home-roles">
        <div className="container">
          <header className="hs-head hs-row">
            <div>
              <span className="kicker">Read by role</span>
              <h2>從你的身分讀起</h2>
            </div>
            <p>同一座島，買房的人、銀行、建商、律師要看的地方都不一樣。選一個最接近你的身分，直接看該先讀哪一層、要注意什麼。</p>
          </header>
          <div className="rl-cols">
            {[{ h: "委託人", pro: false }, { h: "專業人士", pro: true }].map((g) => (
              <div key={g.h} className="rl-col">
                <h3>{g.h}</h3>
                <ul className="rl-list">
                  {DATA.roles.map((r, i) => (!!r.group === g.pro ? (
                    <li key={r.t}><Link href={`/roles#r${i}`}><b>{r.t}</b><span>{r.s}</span><i aria-hidden="true">→</i></Link></li>
                  ) : null))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 估價小卡＋蓋高樓 */}
      <section className="home-sec home-more">
        <div className="container hm-grid">
          <FactDeck />
          <Link className="hm-tower" href="/tower">
            <span className="kicker">Mini game</span>
            <b>蓋高樓</b>
            <span>看準時機放下樓層，從透天厝蓋到台北 101。你能蓋多高？</span>
            <span className="hm-go">開始蓋 →</span>
          </Link>
        </div>
      </section>
    </>
  );
}
