/* 燈塔日誌 Email：寄信、訂閱名單都交給 Resend（https://resend.com）。
   名單與「取消訂閱」由 Resend 的 Contacts／Segments 管，網站不存任何 Email。
   需要的環境變數（放在 Vercel，見 README「每日推播」）：
     RESEND_API_KEY     Resend 的 API 金鑰
     RESEND_SEGMENT_ID  訂閱者名單（Segment）的 ID
     DIGEST_FROM        寄件人，例如「價值島 <isle@zonetai.com>」，網域要先在 Resend 驗證
     SUBSCRIBE_SECRET   確認信連結用的簽章密鑰，隨便一串長亂碼即可
     CRON_SECRET        Vercel 排程呼叫 /api/digest 時帶的密碼 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { DAILY } from "@/data/daily";
import type { Brief } from "@/data/daily-types";
import { DATA } from "@/data/site";
import { SITE_URL } from "@/lib/site";

const env = (k: string) => process.env[k]?.trim() || "";
export const mailReady = () => Boolean(env("RESEND_API_KEY") && env("RESEND_SEGMENT_ID") && env("DIGEST_FROM") && env("SUBSCRIBE_SECRET"));

/** 呼叫 Resend API；失敗時丟出含狀態碼的錯誤 */
export async function resend(path: string, method: string, body?: unknown) {
  const r = await fetch("https://api.resend.com" + path, {
    method,
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`Resend ${method} ${path} ${r.status}: ${JSON.stringify(j).slice(0, 300)}`), { status: r.status });
  return j as Record<string, unknown>;
}

/* ---------- 確認信的簽章：連結裡帶 email 與簽章，不必存任何資料 ---------- */
const sign = (email: string) => createHmac("sha256", env("SUBSCRIBE_SECRET")).update("subscribe:" + email.toLowerCase()).digest("base64url").slice(0, 32);
export const confirmUrl = (email: string) => `${SITE_URL}/api/subscribe/confirm?e=${encodeURIComponent(email)}&t=${sign(email)}`;
export function verify(email: string, token: string) {
  const a = Buffer.from(sign(email)), b = Buffer.from(token || "");
  return a.length === b.length && timingSafeEqual(a, b);
}
export const validEmail = (e: string) => e.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(e);

/* ---------- 信件版型：純表格與行內樣式，Gmail、Outlook、手機都能正常顯示 ---------- */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const LAYER = Object.fromEntries(DATA.layers.map((l) => [l.id, { name: l.name, hex: l.hex }])) as Record<string, { name: string; hex: string }>;
const FONT = "'PingFang TC','Microsoft JhengHei','Noto Sans TC',sans-serif";
const WK = ["日", "一", "二", "三", "四", "五", "六"];
/* 日期字串當成 UTC 午夜來算月日與星期，不受伺服器時區影響 */
const zhDate = (d: string) => { const t = new Date(d + "T00:00:00Z"); return `${t.getUTCMonth() + 1} 月 ${t.getUTCDate()} 日（${WK[t.getUTCDay()]}）`; };

function shell(inner: string, footer: string) {
  return `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#f7f5f0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f5f0;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fffefb;border:1px solid #e2ddd2;border-top:3px solid #004953;font-family:${FONT};color:#17211f;">
${inner}
<tr><td style="padding:20px 28px 28px;border-top:1px solid #e2ddd2;font-size:12px;line-height:1.8;color:#5c6460;">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

/** 每日一封：當天的快訊清單，每則附「對估價」與出處 */
export function digestHtml(briefs: Brief[], day: string) {
  const items = briefs.map((b) => {
    const L = LAYER[b.layer] ?? { name: b.layer, hex: "#47514e" };
    return `<tr><td style="padding:18px 28px;border-top:1px solid #e2ddd2;">
<div style="font-size:12px;letter-spacing:1px;color:${L.hex};font-weight:bold;margin-bottom:6px;">${esc(L.name)}${b.tag ? `・${esc(b.tag)}` : ""}</div>
<a href="${esc(b.url)}" style="font-size:17px;line-height:1.5;font-weight:bold;color:#17211f;text-decoration:none;">${esc(b.t)}</a>
${b.s ? `<p style="margin:6px 0 0;font-size:14px;line-height:1.8;color:#47514e;">${esc(b.s)}</p>` : ""}
${b.i ? `<p style="margin:8px 0 0;font-size:14px;line-height:1.8;color:#17211f;"><b style="color:#004953;">對估價</b>　${esc(b.i)}</p>` : ""}
<p style="margin:6px 0 0;font-size:12px;color:#5c6460;">出處：<a href="${esc(b.url)}" style="color:#5c6460;">${esc(b.src)}</a></p>
</td></tr>`;
  }).join("\n");
  const inner = `<tr><td style="padding:24px 28px 18px;">
<div style="font-size:12px;letter-spacing:3px;color:#004953;">價值島・燈塔日誌</div>
<div style="font-size:24px;font-weight:bold;letter-spacing:2px;margin-top:6px;font-family:'Noto Serif TC','PMingLiU',serif;">${zhDate(day)}</div>
<div style="font-size:14px;color:#47514e;margin-top:6px;line-height:1.7;">今天有 ${briefs.length} 則影響房價的新聞，估價師都寫了對估價的影響。</div>
</td></tr>
${items}
<tr><td style="padding:20px 28px 8px;border-top:1px solid #e2ddd2;"><a href="${SITE_URL}/daily" style="display:inline-block;background:#004953;color:#ffffff;text-decoration:none;font-size:14px;padding:10px 18px;border-radius:2px;">看完整的每日觀測與專題</a></td></tr>`;
  const footer = `中泰不動產智庫整理。只整理、不預測，也不評論哪一方好壞；內容僅供參考，不構成任何投資或買賣建議。<br>你收到這封信，是因為你在價值島訂閱了燈塔日誌。<a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#5c6460;">取消訂閱</a>`;
  return shell(inner, footer);
}

export function confirmHtml(email: string) {
  const inner = `<tr><td style="padding:28px;">
<div style="font-size:12px;letter-spacing:3px;color:#004953;">價值島・燈塔日誌</div>
<div style="font-size:22px;font-weight:bold;margin-top:8px;">再按一下就完成訂閱</div>
<p style="font-size:15px;line-height:1.9;color:#47514e;margin:12px 0 20px;">按下面的按鈕確認後，每天早上 7 點左右會收到一封當天的燈塔日誌：影響房價的新聞，每則附估價師寫的「對估價的影響」。</p>
<a href="${confirmUrl(email)}" style="display:inline-block;background:#004953;color:#ffffff;text-decoration:none;font-size:15px;padding:12px 22px;border-radius:2px;">確認訂閱</a>
</td></tr>`;
  return shell(inner, "如果你沒有訂閱，直接刪掉這封信就好，不會再收到任何信。");
}

/** 台北時間的今天 YYYY-MM-DD */
export const taipeiToday = (now = new Date()) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);

/** 寄出的候選：最近三天的快訊（新到舊），排除已寄過的 key */
export function candidates(sent: Set<string>, today = taipeiToday()) {
  const from = new Date(Date.parse(today + "T00:00:00Z") - 2 * 86400_000).toISOString().slice(0, 10);
  return DAILY.briefs.filter((b) => b.d >= from && !sent.has(briefKey(b))).slice(0, 10);
}
export const briefKey = (b: Brief) => createHmac("sha1", "brief").update(b.url + "|" + b.t).digest("hex").slice(0, 20);
