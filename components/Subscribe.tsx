"use client";

import { useEffect, useState } from "react";

/**
 * 訂閱燈塔日誌：填 Email → /api/subscribe 寄一封確認信 → 按信裡的連結才算訂閱（雙重確認，避免被別人代填）。
 * 每天早上 7 點左右寄出當天的快訊；信末可以一鍵取消。另附 RSS 與 LINE 官方帳號（每週一則，隨時傳「今天」看當天的）。
 */
export function Subscribe({ mail = true, line = "" }: { mail?: boolean; line?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const hp = (new FormData(e.currentTarget).get("website") as string) || "";
    setState("sending");
    try {
      const r = await fetch("/api/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, website: hp }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "暫時無法訂閱，請稍後再試");
      setState("ok");
      setMsg("確認信寄出了。到信箱按一下信裡的連結，明天早上就會收到第一封。");
    } catch (err) {
      setState("err");
      setMsg(err instanceof Error ? err.message : "暫時無法訂閱，請稍後再試");
    }
  };

  return (
    <div className="subscribe">
      <p className="sub-h"><b>每天早上 7 點寄到信箱</b><span>{mail ? "一天一封，隨時可以取消" : "Email 訂閱即將開放"}</span></p>
      {mail && (state === "ok" ? (
        <p className="sub-ok" role="status">{msg}</p>
      ) : (
        <form onSubmit={submit} className="sub-form">
          <label className="sr-only" htmlFor="sub-email">Email</label>
          <input id="sub-email" type="email" required autoComplete="email" inputMode="email" placeholder="你的 Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {/* 給機器人填的欄位，真人看不到 */}
          <input className="sub-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <button className="btn" type="submit" disabled={state === "sending"}>{state === "sending" ? "寄送中…" : "訂閱"}</button>
        </form>
      ))}
      {state === "err" && <p className="sub-err" role="alert">{msg}</p>}
      <p className="sub-alt">
        <span>{mail ? "不用 Email 的話" : "現在可以先用"}</span>
        {line && <a href={line} target={line.startsWith("http") ? "_blank" : undefined} rel="noopener">LINE 每週重點</a>}
        <a href="/feed.xml">RSS</a>
      </p>
    </div>
  );
}

/** 從確認信回到每日觀測頁時（?subscribed=…）顯示結果 */
export function SubscribedNotice() {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => { setV(new URLSearchParams(location.search).get("subscribed")); }, []);
  if (!v) return null;
  const text = v === "1" ? "訂閱完成。明天早上 7 點左右會收到第一封燈塔日誌。" : v === "invalid" ? "這個確認連結不完整或已失效，請回到下方重新訂閱一次。" : "訂閱暫時沒有成功，請稍後再按一次確認信裡的連結。";
  return <div className={v === "1" ? "sub-notice ok" : "sub-notice"} role="status"><div className="container">{text}</div></div>;
}
