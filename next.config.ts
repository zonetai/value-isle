import type { NextConfig } from "next";

/**
 * 同一份程式有兩種建置方式（搬到 Vercel 的過渡期，兩邊並存）：
 * - GitHub Pages（.github/workflows/pages.yml、本機 npm run build）：output: "export"，匯出靜態 HTML 到 out/。
 * - Vercel（建置環境有 VERCEL=1）：一般的 Next.js，可以用 API 與資料庫。函式區域在 vercel.json，
 *   設為東京 hnd1，跟對外資料庫 zonetai_public 同一區。
 * 官網 zonetai.com 把 /value-isle/* 轉接到其中一邊；確定切到 Vercel 後，可以拿掉靜態匯出這一半。
 *
 * basePath 是 /value-isle，跟官網轉接的路徑一致。改這個值要同步改 lib/site.ts 的 BASE。
 */
const PAGES = "daily|weather|market|policy|global|notes|roles|drill|about|tower";

const onVercel: NextConfig = {
  /* 官網會轉接到結尾有斜線的 /value-isle/；不關掉的話會被導回 /value-isle，跟官網的轉接互相繞圈 */
  skipTrailingSlashRedirect: true,
  /* 舊網址 daily.html 照樣能開。用 rewrites 不用 redirects：官網目前把 /daily 轉接到 daily.html，導回 /daily 會繞圈 */
  async rewrites() {
    return [
      { source: "/index.html", destination: "/" },
      { source: `/:page(${PAGES}).html`, destination: "/:page" },
    ];
  },
  /* 姊妹站是相對路徑的靜態頁，資料夾網址要送到 index.html */
  async redirects() {
    return [{ source: "/:site(far-payment|renewal-sandbox){/}?", destination: "/:site/index.html", permanent: false }];
  },
};

const nextConfig: NextConfig = {
  basePath: "/value-isle",
  ...(process.env.VERCEL ? onVercel : { output: "export" }),
};

export default nextConfig;
