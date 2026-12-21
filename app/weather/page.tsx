import Link from "next/link";
import { FlowChain } from "@/components/FlowChain";
import { G } from "@/components/Gloss";
import { PageHero } from "@/components/LayerBlocks";
import { Gauges, SeasonPicker, VerdictText } from "@/components/SeasonParts";
import { DATA } from "@/data/site";
import { DAILY } from "@/data/daily";
import { md, pageMeta } from "@/lib/site";

export const metadata = pageMeta("估價氣象台", "四個儀表對應估價師每天在看的四股力量：資金活水、政策氣壓、市場潮位、條件分化。選一個市場季節，看指針與判讀怎麼變。", "/weather");

/** 四層各自最新的一則每日觀測：排在儀表正下方，一欄對一欄 */
function DailyStrip() {
  return (
    <div className="daily-strip" id="dailyStrip">
      {DATA.gauges.map((g) => {
        const L = DATA.layers.find((l) => l.id === g.id)!;
        const list = DAILY.briefs.filter((b) => b.layer === g.id);
        const latest = list[0];
        return (
          <Link key={g.id} className="ds-cell" href={L.page.includes("#") ? L.page : L.page + "#layerDaily"} style={{ "--c": L.hex } as React.CSSProperties}>
            <span className="ds-k">{L.name}・最新動態</span>
            <b>{latest ? latest.t : "近期沒有新動態"}</b>
            <small>{latest ? `${md(latest.d)}・這一層共 ${list.length} 則` : ""}<i aria-hidden="true">→</i></small>
          </Link>
        );
      })}
    </div>
  );
}

export default function WeatherPage() {
  return (
    <>
      <PageHero en="MARKET WEATHER" title="估價氣象台" extra={<SeasonPicker />}>
        四個儀表，對應估價師每天在看的四股力量。本所目前判讀市場在「{DATA.seasons[DATA.currentSeason].name}」；也可以切換季節，看指針、島上天色和判讀怎麼跟著變。
      </PageHero>
      <section className="section wx-body">
        <div className="container">
          <div className="wx-board">
            <Gauges />
            <DailyStrip />
          </div>
          <p className="wx-hint">點儀表可以打開這一層的觀測項目；點下方的最新動態會帶你到該層頁面。</p>

          <div className="wx-verdict">
            <div>
              <VerdictText />
              <FlowChain />
            </div>
            <div>
              <h3>怎麼讀這四個儀表</h3>
              <p><G>{"「資金活水」與「政策氣壓」是一般因素，決定需求曲線的位置；「市場潮位」是區域因素與期日修正，決定比較法案例的水位；「條件分化」提醒估價師這一季要在個別因素上花多少篇幅。四個儀表都偏右時，是最容易做出過度樂觀估值的季節。"}</G></p>
              <p className="disclaimer">儀表數值是依季節設定的示意判讀，不是量化指標。</p>
            </div>
          </div>

          <div className="wx-method">
            <header className="hs-head hs-row">
              <div>
                <span className="kicker">Monthly method</span>
                <h2>估價師每個月怎麼看一般因素</h2>
              </div>
              <p><G>{DATA.macroMethod}</G></p>
            </header>
          </div>
        </div>
      </section>
    </>
  );
}
