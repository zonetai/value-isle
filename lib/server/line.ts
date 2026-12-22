/* 燈塔日誌 LINE：好友按選單或傳「今天」就回當天的快訊（Reply API，不算訊息則數），每週一早上群發一則本週重點。
   需要的環境變數（放在 Vercel，見 README「每日推播」）：
     LINE_CHANNEL_SECRET        Messaging API channel 的 Channel secret（驗證 webhook 簽章）
     LINE_CHANNEL_ACCESS_TOKEN  Channel access token（長期）
     LINE_ADD_URL               加好友連結，例如 https://line.me/R/ti/p/@xxxx（網站上的「加入 LINE 好友」按鈕） */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { DAILY } from "@/data/daily";
import type { Brief } from "@/data/daily-types";
import { DATA } from "@/data/site";
import { SITE_URL } from "@/lib/site";

const env = (k: string) => process.env[k]?.trim() || "";
export const lineReady = () => Boolean(env("LINE_CHANNEL_SECRET") && env("LINE_CHANNEL_ACCESS_TOKEN"));

/** webhook 簽章：用 channel secret 對「原始」request body 做 HMAC-SHA256，base64 後跟 x-line-signature 比對 */
export function verifyLine(body: string, signature: string | null) {
  if (!signature) return false;
  const a = Buffer.from(createHmac("sha256", env("LINE_CHANNEL_SECRET")).update(body, "utf8").digest("base64"));
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function lineApi(path: string, body: unknown, retryKey?: string) {
  const r = await fetch("https://api.line.me/v2/bot/message/" + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("LINE_CHANNEL_ACCESS_TOKEN")}`, "Content-Type": "application/json", ...(retryKey ? { "X-Line-Retry-Key": retryKey } : {}) },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!r.ok) throw Object.assign(new Error(`LINE ${path} ${r.status}: ${(await r.text()).slice(0, 300)}`), { status: r.status });
}

/* 同一週算出同一把 retry key（UUID 格式）：排程不小心跑兩次時，LINE 會擋掉第二次，好友不會收到兩則 */
export function retryKeyOf(seed: string) {
  const h = createHash("sha256").update("value-isle:" + seed).digest("hex").slice(0, 32).split("");
  h[12] = "4"; h[16] = "89ab"[parseInt(h[16], 16) % 4];
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

const LAYER = Object.fromEntries(DATA.layers.map((l) => [l.id, { name: l.name, hex: l.hex }])) as Record<string, { name: string; hex: string }>;
const WK = ["日", "一", "二", "三", "四", "五", "六"];
export const zhDate = (d: string) => { const t = new Date(d + "T00:00:00Z"); return `${t.getUTCMonth() + 1} 月 ${t.getUTCDate()} 日（${WK[t.getUTCDay()]}）`; };
const md = (d: string) => d.slice(5).replace("-", "/");
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** 一張 Flex 卡片，跟網站同一套版面：米白底、深色細線、每則左邊一條該層的顏色。
    每則只留標題和一句「對估價」（各最多兩行），點了就開原始出處；底下一顆按鈕到每日觀測頁。 */
export function digestFlex(briefs: Brief[], o: { kicker: string; title: string; sub: string; more?: number; max?: number }) {
  const items = briefs.slice(0, o.max ?? 5).map((b, i) => {
    const L = LAYER[b.layer] ?? { name: b.layer, hex: "#47514e" };
    return {
      type: "box", layout: "horizontal", spacing: "md", ...(i ? { margin: "xl" } : {}),
      action: { type: "uri", label: "出處", uri: b.url },
      contents: [
        { type: "box", layout: "vertical", width: "3px", backgroundColor: L.hex, contents: [] },
        { type: "box", layout: "vertical", flex: 1, spacing: "xs", contents: [
          { type: "text", text: `${L.name}${b.tag ? "・" + b.tag : ""}`, size: "xxs", color: L.hex, weight: "bold" },
          { type: "text", text: cut(b.t, 60), size: "md", weight: "bold", wrap: true, maxLines: 2, color: "#17211f" },
          ...(b.i ? [{ type: "text", text: cut(b.i, 90), size: "xs", wrap: true, maxLines: 2, color: "#5c6460" }] : []),
        ] },
      ],
    };
  });
  const more = o.more ?? 0;
  return {
    type: "flex",
    altText: cut(`${o.title} ${o.sub}｜${briefs[0]?.t ?? ""}${briefs.length > 1 ? ` 等 ${briefs.length} 則` : ""}`, 380),
    contents: {
      type: "bubble", size: "giga",
      header: { type: "box", layout: "vertical", paddingAll: "20px", paddingBottom: "0px", backgroundColor: "#fffefb", contents: [
        { type: "text", text: o.kicker, size: "xxs", color: "#004953", weight: "bold" },
        { type: "box", layout: "baseline", margin: "sm", spacing: "md", contents: [
          { type: "text", text: o.title, size: "xl", weight: "bold", color: "#17211f", flex: 0 },
          { type: "text", text: o.sub, size: "sm", color: "#5c6460", flex: 0 },
        ] },
        { type: "separator", margin: "lg", color: "#17211f" },
      ] },
      body: { type: "box", layout: "vertical", paddingAll: "20px", backgroundColor: "#fffefb", contents: items },
      footer: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "20px", paddingTop: "0px", backgroundColor: "#fffefb", contents: [
        { type: "separator", color: "#e2ddd2" },
        { type: "button", style: "link", color: "#004953", height: "sm", margin: "sm",
          action: { type: "uri", label: more > 0 ? `還有 ${more} 則，看完整的每日觀測` : "看完整的每日觀測", uri: SITE_URL + "/daily" } },
      ] },
    },
  };
}

/** 當天（最新一天）的快訊 */
export function todayFlex() {
  const day = DAILY.briefs[0]?.d;
  const list = DAILY.briefs.filter((b) => b.d === day);
  if (!day || !list.length) return { type: "text", text: `最近沒有新的快訊。可以到網站看專題與過去的觀測：${SITE_URL}/daily` };
  return digestFlex(list, { kicker: "價值島・燈塔日誌", title: zhDate(day).replace(/^(\d+) 月 (\d+) 日/, "$1/$2"), sub: `${list.length} 則快訊`, more: list.length - 5 });
}

/** 本週重點：最近 7 天，四層各挑最新一則（哪一層這週沒有，就用最新的補滿 4 則） */
export function weekFlex(today: string) {
  const from = new Date(Date.parse(today + "T00:00:00Z") - 7 * 86400_000).toISOString().slice(0, 10);
  const week = DAILY.briefs.filter((b) => b.d >= from && b.d < today);
  if (!week.length) return null;
  const pick: Brief[] = [];
  for (const l of DATA.layers) { const b = week.find((x) => x.layer === l.id); if (b) pick.push(b); }
  for (const b of week) { if (pick.length >= 4) break; if (!pick.includes(b)) pick.push(b); }
  const last = week[0].d, first = week[week.length - 1].d;
  return digestFlex(pick, { kicker: "價值島・燈塔日誌 週報", title: "本週重點", sub: `${md(first)}–${md(last)}`, more: week.length - pick.length, max: 4 });
}
