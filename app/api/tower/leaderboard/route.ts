import type { NextRequest } from "next/server";
import { dbReady } from "@/lib/server/db";
import { leaderboard } from "@/lib/server/tower";

/** GET ?period=week|all：前 20 名。CDN 快取 15 秒，人多時不會每次都打到資料庫 */
export async function GET(req: NextRequest) {
  const period = req.nextUrl.searchParams.get("period") === "all" ? "all" : "week";
  if (!dbReady()) return Response.json({ error: "排行榜還沒開放" }, { status: 503 });
  try {
    return Response.json(await leaderboard(period), { headers: { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=60" } });
  } catch (e) {
    console.error("讀取排行榜失敗", e);
    return Response.json({ error: "排行榜暫時連不上，等一下再試" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
