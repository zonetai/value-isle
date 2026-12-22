import type { NextRequest } from "next/server";
import { lineApi, lineReady, todayFlex, verifyLine } from "@/lib/server/line";
import { SITE_URL } from "@/lib/site";

/* 傳這些字就回當天的燈塔日誌；其他訊息不回，留給官方帳號的真人客服或自動回應 */
const ASK = /今天|今日|日誌|快訊|燈塔|最新|新聞/;

type LineEvent = { type: string; replyToken?: string; message?: { type: string; text?: string }; postback?: { data?: string } };

/**
 * LINE 官方帳號的 webhook（在 LINE Developers 的 Messaging API 設定填 https://value-isle.zonetai.com/api/line/webhook）。
 * 用 Reply API 回覆：回覆訊息不算進每月的訊息則數。
 * - 加好友：歡迎詞＋當天的燈塔日誌
 * - 圖文選單按「今天的燈塔日誌」（postback data=digest），或傳「今天」「快訊」等字：回當天的燈塔日誌
 */
export async function POST(req: NextRequest) {
  if (!lineReady()) return new Response("LINE not configured", { status: 503 });
  const body = await req.text();   // 一定要用原始字串驗簽章，不能先 JSON.parse 再轉回來
  if (!verifyLine(body, req.headers.get("x-line-signature"))) return new Response("bad signature", { status: 401 });
  let events: LineEvent[] = [];
  try { events = JSON.parse(body).events ?? []; } catch {}
  await Promise.all(events.map(async (ev) => {
    if (!ev.replyToken) return;
    const ask = (ev.type === "message" && ev.message?.type === "text" && ASK.test(ev.message.text ?? "")) || (ev.type === "postback" && ev.postback?.data === "digest");
    if (ev.type === "follow") {
      await lineApi("reply", { replyToken: ev.replyToken, messages: [
        { type: "text", text: `歡迎來到價值島！\n每週一早上會傳一則本週重點；想看當天的快訊，隨時傳「今天」或按下方選單。\n每天早上 6 點、傍晚 5 點半更新：${SITE_URL}/daily` },
        todayFlex(),
      ] }).catch((e) => console.error("LINE 歡迎訊息失敗", e));
    } else if (ask) {
      await lineApi("reply", { replyToken: ev.replyToken, messages: [todayFlex()] }).catch((e) => console.error("LINE 回覆失敗", e));
    }
  }));
  return new Response("ok");
}
