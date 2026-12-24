import Link from "next/link";
import { DATA } from "@/data/site";
import { ABOUT, NAV, dataAsOf } from "@/lib/site";
import { Logo } from "./Icon";

export function Footer() {
  return (
    <footer>
      <div className="container">
        <div className="ft-brand">
          <Link className="ft-logo" href="/"><Logo className="logo" /><span><b>價值島</b><small>VALUE ISLE</small></span></Link>
          <p>
            中泰不動產智庫的每日房市觀測。估價師每天整理影響房價的新聞，並把看價格的方法攤開來。
          </p>
          <p className="ft-note">
            本站內容為一般性資訊整理，不構成估價意見、投資或法律建議；個案估價請委託不動產估價師出具報告。
          </p>
        </div>
        <nav className="ft-nav" aria-label="站內頁面">
          {NAV.map((n) => (
            <div key={n.href}>
              <Link className="ft-h" href={n.href}>{n.label}</Link>
              {n.children && (
                <ul>
                  {n.children.map((c) => <li key={c.href}><Link href={c.href}>{c.label}</Link></li>)}
                </ul>
              )}
            </div>
          ))}
          <div><Link className="ft-h" href={ABOUT.href}>{ABOUT.label}</Link></div>
        </nav>
        <div className="ft-src">
          <span className="ft-h">資料來源</span>
          <ul>
            <li>內政部地政司 不動產交易實價查詢服務系統（政府資料開放授權條款第 1 版）</li>
            <li>中央銀行、財政部、內政部、金管會公開新聞稿</li>
            <li>每日觀測：各則附原始出處</li>
          </ul>
        </div>
      </div>
      <div className="container ft-base">
        <span>{DATA.brand}</span>
        <span>資料整理至 {dataAsOf()}</span>
      </div>
    </footer>
  );
}
