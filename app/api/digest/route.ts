import type { NextRequest } from "next/server";
import { DAILY } from "@/data/daily";
import type { Brief } from "@/data/daily-types";
import { dbReady, tx } from "@/lib/server/db";
import { briefKey, candidates, digestHtml, mailReady, resend, taipeiToday } from "@/lib/server/mail";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/* 沒有資料庫時的退路：只寄最新一天的快訊（最新一天要是今天或昨天） */
function fallback(today: string): Brief[] {
  const latest = DAILY.briefs[0]?.d ?? "";
  const yesterday = new Date(Date.parse(today + "T00:00:00Z") - 86400_000).toISOString().slice(0, 10);
  return latest >= yesterday ? DAILY.briefs.filter((b) => b.d === latest).slice(0, 10) : [];
}

/**
 * 每天早上由 Vercel 排程呼叫（vercel.json 的 crons，UTC 23 點＝台北 7 點多），寄出當天的燈塔日誌。
 * 寄過的快訊記在資料庫，隔天不會重寄；一天只寄一次。
 * 加上 ?preview=1 只回傳信件的 HTML，不寄出（給人看版面用）。
 */
export async function GET(req: NextRequest) {
  const today = taipeiToday();
  if (req.nextUrl.searchParams.get("preview")) {
    const list = DAILY.briefs.filter((b) => b.d === DAILY.briefs[0]?.d).slice(0, 10);
    return new Response(digestHtml(list, DAILY.briefs[0]?.d ?? today), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return reply({ error: "unauthorized" }, 401);
  if (!mailReady()) return reply({ skipped: "Email 還沒設定" });

  let list: Brief[];
  if (dbReady()) {
    /* 先佔住今天：同一天被呼叫兩次時，第二次直接略過 */
    const claimed = await tx(async (c) => (await c.query("insert into digest_runs (day) values ($1) on conflict do nothing returning day", [today])).rowCount);
    if (!claimed) return reply({ skipped: "今天已經寄過" });
    const sent = await tx(async (c) => new Set<string>((await c.query("select key from digest_sent where day >= ($1::date - 5)", [today])).rows.map((r) => r.key)));
    list = candidates(sent, today);
  } else {
    list = fallback(today);
  }
  const release = () => (dbReady() ? tx((c) => c.query("delete from digest_runs where day = $1", [today])) : Promise.resolve());
  if (!list.length) { await release(); return reply({ skipped: "沒有新的快訊" }); }

  try {
    const b = await resend("/broadcasts", "POST", {
      segment_id: process.env.RESEND_SEGMENT_ID!.trim(),
      from: process.env.DIGEST_FROM!.trim(),
      subject: `燈塔日誌｜${list[0].t}${list.length > 1 ? `　等 ${list.length} 則` : ""}`,
      name: `燈塔日誌 ${today}`,
      html: digestHtml(list, list[0].d),
      send: true,
    });
    if (dbReady()) {
      await tx(async (c) => {
        await c.query("update digest_runs set broadcast = $2, briefs = $3 where day = $1", [today, String(b.id ?? ""), list.length]);
        for (const x of list) await c.query("insert into digest_sent (key, day) values ($1, $2) on conflict do nothing", [briefKey(x), today]);
      });
    }
    return reply({ sent: list.length, broadcast: b.id });
  } catch (e) {
    console.error("寄燈塔日誌失敗", e);
    await release().catch(() => {});
    return reply({ error: "寄送失敗" }, 502);
  }
}
