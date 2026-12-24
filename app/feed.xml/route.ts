import { DAILY } from "@/data/daily";
import { DATA } from "@/data/site";
import { SITE_URL } from "@/lib/site";

/* RSS：每則快訊一個項目。資料跟著每日觀測一起更新（每次更新都會重新建置網站） */
export const dynamic = "force-static";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
const LAYER = Object.fromEntries(DATA.layers.map((l) => [l.id, l.name])) as Record<string, string>;

export function GET() {
  const items = DAILY.briefs.slice(0, 60).map((b) => `    <item>
      <title>${esc(b.t)}</title>
      <link>${esc(b.url)}</link>
      <guid isPermaLink="false">${esc(b.d + "|" + b.url + "|" + b.t)}</guid>
      <pubDate>${new Date(b.d + "T06:00:00+08:00").toUTCString()}</pubDate>
      <category>${esc(LAYER[b.layer] ?? b.layer)}</category>
      <description>${esc(`${b.s}${b.i ? `\n對估價：${b.i}` : ""}\n出處：${b.src}`)}</description>
    </item>`).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>價值島・燈塔日誌</title>
    <link>${SITE_URL}/daily</link>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
    <description>中泰不動產智庫：每天早上 6 點、傍晚 5 點半，估價師把影響房價的新聞整理好，每則都寫出對估價的影響。</description>
    <language>zh-TW</language>
    <lastBuildDate>${new Date(DAILY.updated + "T06:00:00+08:00").toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
