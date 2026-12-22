import type { NextRequest } from "next/server";
import { lineApi, lineReady, retryKeyOf, weekFlex } from "@/lib/server/line";
import { taipeiToday } from "@/lib/server/mail";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * 每週一早上由 Vercel 排程呼叫（vercel.json 的 crons：星期日 UTC 23 點＝台北星期一 7 點多），
 * 群發一則「本週重點」給所有好友。群發按人數計入每月訊息則數：免費方案每月 200 則，約 50 位好友。
 * 加上 ?preview=1 回傳要送出的 Flex 訊息 JSON（可以貼到 LINE 的 Flex Message Simulator 看樣子），不送出。
 */
export async function GET(req: NextRequest) {
  const today = taipeiToday();
  const msg = weekFlex(today);
  if (req.nextUrl.searchParams.get("preview")) return reply(msg ?? { skipped: "這一週沒有快訊" });
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return reply({ error: "unauthorized" }, 401);
  if (!lineReady()) return reply({ skipped: "LINE 還沒設定" });
  if (!msg) return reply({ skipped: "這一週沒有快訊" });
  try {
    await lineApi("broadcast", { messages: [msg] }, retryKeyOf("weekly:" + today));
    return reply({ sent: true });
  } catch (e) {
    /* 409：同一把 retry key 已經送過（排程跑了兩次），當作成功 */
    if ((e as { status?: number }).status === 409) return reply({ skipped: "這週已經送過" });
    console.error("LINE 週報失敗", e);
    return reply({ error: "送出失敗" }, 502);
  }
}
