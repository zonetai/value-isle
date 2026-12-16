import type { NextConfig } from "next";

/**
 * 價值島部署在 Vercel，正式網址 https://value-isle.zonetai.com（網址定義在 lib/site.ts 的 SITE_URL）。
 * 函式區域在 vercel.json，設為東京 hnd1，跟對外資料庫 zonetai_public 同一區。
 *
 * 舊網址 zonetai.com/value-isle/* 已經公告過，由官網（Zonetai_Brand-Website 的 next.config.ts）轉址過來，那一段要一直留著。
 * 這裡也接受 /value-isle/*，免得有人把舊路徑接在新網域後面。
 */
const PAGES = "daily|weather|market|policy|global|notes|roles|drill|about|tower";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/value-isle", destination: "/", permanent: true },
      { source: "/value-isle/:path+", destination: "/:path+", permanent: true },
      /* 更早的靜態版網址：daily.html */
      { source: "/index.html", destination: "/", permanent: true },
      { source: `/:page(${PAGES}).html`, destination: "/:page", permanent: true },
      /* 姊妹站是相對路徑的靜態頁，資料夾網址要送到 index.html */
      { source: "/:site(far-payment|renewal-sandbox)", destination: "/:site/index.html", permanent: false },
    ];
  },
};

export default nextConfig;
