import type { Metadata, Viewport } from "next";
import { Footer } from "@/components/Footer";
import { GlossPop } from "@/components/GlossPop";
import { IconSprite } from "@/components/Icon";
import { Nav } from "@/components/Nav";
import { Reveal } from "@/components/Reveal";
import { SiteProvider } from "@/components/SiteProvider";
import { OG_IMAGE, SITE_URL } from "@/lib/site";
import { DATA } from "@/data/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL + "/"),
  title: { default: "價值島｜中泰不動產智庫的每日房市觀測", template: "%s｜價值島" },
  description: "中泰不動產智庫的房市觀測站：每天早上 6 點、傍晚 5 點半，估價師把影響房價的新聞整理好，每則都寫出對估價的影響。",
  applicationName: "價值島",
  alternates: { types: { "application/rss+xml": [{ url: "/feed.xml", title: "價值島・燈塔日誌" }] } },
  openGraph: { siteName: "價值島｜中泰不動產智庫", locale: "zh_TW", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
};

export const viewport: Viewport = { themeColor: "#f7f5f0" };

/* 字型：標題用昭源宋體（粗）、內文用昭源黑體、英文與數字用 Outfit，都從 Google Fonts 載入；
   中文字型由 Google 依頁面用到的字分片下載。樣式表用腳本非同步載入，不擋住畫面；
   還沒載入前先用各平台內建的中文字（蘋方、微軟正黑體）。 */
const FONTS = "https://fonts.googleapis.com/css2?family=Chiron+Sung+HK:wght@700;900&family=Chiron+Hei+HK:wght@400;500;700&family=Outfit:wght@300;400;500;600&display=swap";

/* 內容安全政策：只允許本站的腳本與資源、Google Fonts 的字型；不允許外嵌物件、改寫 base、送出表單 */
const CSP = [
  "default-src 'self'",
  /* 本機開發時 React 需要 eval 才能顯示除錯資訊；正式站不開 */
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

/* 在畫面出來前套上這位訪客上次選的季節（天色跟著變），並拿掉 no-js */
const BOOT = `document.documentElement.classList.remove("no-js");document.body.dataset.season="${DATA.currentSeason}"`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className="no-js" suppressHydrationWarning>
      <head>
        {/* 同一份內容只讓搜尋引擎收錄正式網址 value-isle.zonetai.com；vercel.app 的副本標為不收錄 */}
        <script dangerouslySetInnerHTML={{ __html: `if(/\\.vercel\\.app$/.test(location.hostname)){var m=document.createElement("meta");m.name="robots";m.content="noindex, follow";document.head.appendChild(m);}` }} />
        <meta httpEquiv="Content-Security-Policy" content={CSP} />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: `(function(){var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(FONTS)};document.head.appendChild(l)})()` }} />
        <noscript><link rel="stylesheet" href={FONTS} /></noscript>
      </head>
      <body data-season={DATA.currentSeason} suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <IconSprite />
        <a className="skip-link" href="#main">跳到主要內容</a>
        <SiteProvider>
          <Nav />
          <main id="main" tabIndex={-1}>{children}</main>
          <Footer />
        </SiteProvider>
        <Reveal />
        <GlossPop />
      </body>
    </html>
  );
}
