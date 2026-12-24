import { DATA } from "@/data/site";
import { DAILY } from "@/data/daily";

/** Email 訂閱是否開放：正式站要在 Vercel 設好 Resend 的環境變數才顯示表單；本機開發一律顯示，方便看版面 */
export const MAIL_ON = process.env.NODE_ENV !== "production" || Boolean(process.env.RESEND_API_KEY && process.env.RESEND_SEGMENT_ID);

/** LINE 官方帳號的加好友連結：正式站要在 Vercel 設好 LINE_ADD_URL 才顯示按鈕；本機開發顯示一個示意按鈕 */
export const LINE_URL = process.env.LINE_ADD_URL?.trim() || (process.env.NODE_ENV !== "production" ? "#line" : "");

/** 正式網址（搜尋引擎收錄、分享用） */
export const SITE_URL = "https://value-isle.zonetai.com";

export type LayerId = "policy" | "intl" | "market" | "ind";
export type Layer = (typeof DATA.layers)[number];
export type { Brief } from "@/data/daily-types";
export type Season = keyof typeof DATA.seasons;

export const layerOf = (id: string): Layer => DATA.layers.find((l) => l.id === id) ?? DATA.layers[0];

/** 元/m² → 萬/坪（小數一位） */
export const toPing = (p: number) => Math.round((p * 3.3058) / 1000) / 10;
export const fmt = (n: number) => n.toLocaleString("zh-TW");
/** "2026-11-09" → "11/09" */
export const md = (d: string) => d.slice(5).replace("-", "/");
const WK = ["日", "一", "二", "三", "四", "五", "六"];
export const fmtDate = (d: string) => {
  const t = new Date(d + "T00:00:00");
  return `${t.getMonth() + 1} 月 ${t.getDate()} 日（${WK[t.getDay()]}）`;
};

/**
 * 每頁的 metadata：標題、說明、正式網址（canonical 一律指向 value-isle.zonetai.com，
 * 這樣 vercel.app 的副本不會搶搜尋排名）
 */
/** 分享到 LINE、Facebook 時的縮圖（public/og.jpg，1200×630）；網址相對於 metadataBase（value-isle.zonetai.com） */
export const OG_IMAGE = { url: "og.jpg?v=20261127", width: 1200, height: 630, alt: "價值島：一塊地的價格，從四層看起" };

/** 蓋高樓遊戲的分享縮圖（public/og-tower.jpg） */
export const TOWER_OG = { url: "og-tower.jpg?v=20261127", width: 1200, height: 630, alt: "價值島小遊戲：蓋高樓，你能蓋多高？" };

export const pageMeta = (title: string | null, description: string, path: string, image = OG_IMAGE) => {
  const url = SITE_URL + (path === "/" ? "" : path);
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: url },
    openGraph: { url, title: title ? `${title}｜價值島` : "價值島｜中泰不動產智庫的每日房市觀測", description, siteName: "價值島｜中泰不動產智庫", locale: "zh_TW", type: "website" as const, images: [image] },
    twitter: { card: "summary_large_image" as const, images: [image.url] },
  };
};

/** 頁尾的資料日期：取實價登錄整理日與每日觀測更新日較新的一個 */
export const dataAsOf = () => (DAILY.updated > DATA.asOf ? DAILY.updated : DATA.asOf);

/**
 * 導覽：五區。每日觀測是天天看的主線；四層市場是看懂新聞的框架；學估價放手記、身分與小測。
 * 有子頁的區（四層市場、學估價）在頁首下方顯示分頁列；
 * 「關於」放在頁尾與手機選單最後。
 */
export const NAV: { label: string; en: string; href: string; children?: { href: string; label: string }[] }[] = [
  { label: "島嶼", en: "ISLAND", href: "/" },
  { label: "每日觀測", en: "DAILY", href: "/daily" },
  {
    label: "四層市場", en: "FOUR LAYERS", href: "/weather",
    children: [
      { href: "/weather", label: "總覽・氣象台" },
      { href: "/policy", label: "政策氣候" },
      { href: "/global", label: "國際海象" },
      { href: "/market", label: "市場潮位" },
    ],
  },
  {
    label: "學估價", en: "LEARN", href: "/notes",
    children: [
      { href: "/notes", label: "估價師手記" },
      { href: "/roles", label: "依身分讀" },
      { href: "/drill", label: "小測與辭典" },
    ],
  },
  { label: "蓋高樓", en: "TOWER", href: "/tower" },
];
export const ABOUT = { href: "/about", label: "關於" };
/** 這個網址屬於哪一區 */
export const navOf = (path: string) => NAV.find((n) => n.href === path || n.children?.some((c) => c.href === path));
