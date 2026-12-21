import type { NextRequest } from "next/server";
import { confirmHtml, mailReady, resend, validEmail } from "@/lib/server/mail";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** POST { email }：寄一封確認信。按了信裡的連結（/api/subscribe/confirm）才會加進名單。 */
export async function POST(req: NextRequest) {
  if (!mailReady()) return reply({ error: "Email 訂閱還在設定中，先用 RSS 或直接看每日觀測頁" }, 503);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "格式不對" }, 415);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return reply({ error: "資料太大" }, 413);
  let body: { email?: unknown; website?: unknown } = {};
  try { body = JSON.parse(await req.text()); } catch {}
  /* 機器人會把隱藏欄位填滿：假裝成功、什麼都不做 */
  if (typeof body.website === "string" && body.website) return reply({ ok: true });
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!validEmail(email)) return reply({ error: "Email 格式不對，再檢查一下" }, 400);
  try {
    await resend("/emails", "POST", { from: process.env.DIGEST_FROM, to: [email], subject: "確認訂閱價值島燈塔日誌", html: confirmHtml(email) });
    return reply({ ok: true });
  } catch (e) {
    console.error("寄確認信失敗", e);
    return reply({ error: "確認信暫時寄不出去，請稍後再試" }, 502);
  }
}
