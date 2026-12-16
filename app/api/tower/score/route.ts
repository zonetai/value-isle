import type { NextRequest } from "next/server";
import { dbReady } from "@/lib/server/db";
import { submit, TowerError } from "@/lib/server/tower";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** POST { run, name, player, drops }：重算這一局、寫進排行榜，回傳最新名次 */
export async function POST(req: NextRequest) {
  if (!dbReady()) return reply({ error: "排行榜還沒開放" }, 503);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "格式不對" }, 415);
  if (Number(req.headers.get("content-length") ?? 0) > 100_000) return reply({ error: "資料太大" }, 413);
  let body: unknown;
  try { body = JSON.parse(await req.text()); } catch { body = null; }
  if (!body || typeof body !== "object") return reply({ error: "格式不對" }, 400);
  /* 在 Vercel 上這個標頭由平台填，訪客改不了 */
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  try {
    return reply(await submit(body, ip));
  } catch (e) {
    if (e instanceof TowerError) return reply({ error: e.message }, e.status);
    console.error("送出成績失敗", e);
    return reply({ error: "排行榜暫時連不上，等一下再試" }, 503);
  }
}
