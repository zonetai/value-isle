import { dbReady } from "@/lib/server/db";
import { newRun } from "@/lib/server/tower";

/** POST：開局時領一張通行證（簽名＋開局時間），不寫資料庫 */
export async function POST() {
  if (!dbReady()) return Response.json({ error: "排行榜還沒開放" }, { status: 503 });
  return Response.json({ run: newRun() }, { headers: { "Cache-Control": "no-store" } });
}
