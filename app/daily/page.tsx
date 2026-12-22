import { G } from "@/components/Gloss";
import { DailyView } from "@/components/DailyView";
import { Folio } from "@/components/LayerBlocks";
import { Subscribe, SubscribedNotice } from "@/components/Subscribe";
import { DAILY } from "@/data/daily";
import { DATA } from "@/data/site";
import { fmtDate, LINE_URL, MAIL_ON, pageMeta } from "@/lib/site";

const LATEST_DAY = DAILY.briefs[0]?.d ?? DAILY.updated;
const LATEST = DAILY.briefs.filter((b) => b.d === LATEST_DAY);

export const metadata = pageMeta("每日觀測", "每天早上與傍晚整理影響不動產價格的國際、政策、市場與個案新聞，每則附原始出處與「對估價的影響」；只整理、不預測，也不評論哪一方好壞。", "/daily");

export default function DailyPage() {
  return (
    <>
      <SubscribedNotice />
      <section className="page-hero daily-hero">
        <div className="container daily-hero-grid">
          <div>
            <Folio en="DAILY BRIEFING" label="燈塔日誌" />
            <h1>每日觀測</h1>
            <p><G>{"每天早上 6 點、傍晚 5 點半，估價師把影響房價的新聞整理好，每則都寫出對估價的影響和出處。"}</G></p>
          </div>
          <aside className="dh-today" aria-label="最新一期">
            <div className="dh-top"><span>最新一期</span><b>{fmtDate(LATEST_DAY)}</b></div>
            <ul>
              {DATA.layers.map((l) => (
                <li key={l.id} style={{ "--c": l.hex } as React.CSSProperties}><span>{l.name}</span><b className="num">{LATEST.filter((b) => b.layer === l.id).length}</b></li>
              ))}
            </ul>
            <p>{DAILY.schedule}・目前有 {DAILY.briefs.length} 則快訊、{DAILY.topics.filter((t) => !t.archived).length} 個專題</p>
          </aside>
        </div>
      </section>
      <section className="sub-band" aria-label="訂閱燈塔日誌">
        <div className="container"><Subscribe bar mail={MAIL_ON} line={LINE_URL} /></div>
      </section>
      <section className="section daily-body">
        <div className="container">
          <DailyView />
          <p className="disclaimer daily-disc">
            本頁為公開資訊的中立整理，每則附原始出處，內容以出處為準。選舉相關內容依議題列出各方公開主張，不預測選情、不代表任何立場；「對估價的影響」是一般性說明，不構成估價意見或投資建議。發現錯誤請以出處為準並告知更正。
          </p>
        </div>
      </section>
    </>
  );
}
