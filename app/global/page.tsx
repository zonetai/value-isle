import { G } from "@/components/Gloss";
import { GlobalExplorer } from "@/components/GlobalExplorer";
import { LayerDaily, PageHero } from "@/components/LayerBlocks";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("國際海象", "聯準會利率、新臺幣匯率、美國關稅、油價、AI 出口與地緣政治，怎麼經由資金成本、匯率與營建成本，一路傳到臺灣不動產價格。", "/global");

export default function GlobalPage() {
  return (
    <>
      <PageHero en="GLOBAL CURRENTS" title="國際海象" badge="第 2 層・一般因素" color="var(--c-intl)">
        國際局勢怎麼透過利率、匯率、出口與營建成本，一路流到估價的參數。
      </PageHero>
      <section className="section" style={{ paddingTop: 28 }}>
        <div className="container">
          <LayerDaily layer="intl" title="國際海象的最新動態" />
          <div className="section-head" style={{ marginTop: 8 }}>
            <div><h2>國際情勢怎麼傳到一塊地的價格</h2><p><G>{"由左到右：外部力量、傳導管道、估價參數、價格。點任一格，看它的上下游。"}</G></p></div>
          </div>
          <GlobalExplorer />
          {/* 這一層的觀測項目跟上面九張傳導卡重複，改由島上的「國際海象」索引提供 */}
        </div>
      </section>
    </>
  );
}
