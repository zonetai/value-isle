import type { NextRequest } from "next/server";
import { mailReady, resend, validEmail, verify } from "@/lib/server/mail";
import { SITE_URL } from "@/lib/site";

const go = (q: string) => Response.redirect(`${SITE_URL}/daily?${q}`, 303);

/** 確認信裡的連結：簽章對了就把這個 Email 加進 Resend 的訂閱名單（已在名單上就改回「訂閱中」） */
export async function GET(req: NextRequest) {
  const email = req.nextUrl.searchParams.get("e")?.trim() ?? "";
  const token = req.nextUrl.searchParams.get("t") ?? "";
  if (!mailReady() || !validEmail(email) || !verify(email, token)) return go("subscribed=invalid");
  const seg = process.env.RESEND_SEGMENT_ID!.trim();
  try {
    await resend("/contacts", "POST", { email, unsubscribed: false, segments: [{ id: seg }] });
  } catch {
    /* 已經是聯絡人（例如之前取消過）：改回訂閱中，並確保在名單裡 */
    try {
      await resend(`/contacts/${encodeURIComponent(email)}`, "PATCH", { unsubscribed: false });
      await resend(`/contacts/${encodeURIComponent(email)}/segments/${seg}`, "POST").catch(() => {});
    } catch (e) {
      console.error("加入訂閱名單失敗", e);
      return go("subscribed=error");
    }
  }
  return go("subscribed=1");
}
