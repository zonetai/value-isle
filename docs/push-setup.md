# 燈塔日誌推播：開通說明（給 PM）

程式已經寫好了。要上線，只剩下面三件事：
1. 開 Resend 帳號（寄 Email 用）
2. 開 LINE 官方帳號
3. 把幾組密碼填進 Vercel

這些都做完、重新部署之後，網站上的訂閱區就會出現，推播也會自己按時送出，平常不用有人顧。

> 前提：推播的程式在 `redesign` 分支，要等合併到 `main`、正式站更新後才能開通。LINE 的 webhook 驗證會連到正式網址，所以一定要先上線。

---

## 先看這裡

| | Email | LINE |
|---|---|---|
| 多久一次 | 每天早上 7 點多，一封 | 每週一早上 7 點多群發「本週重點」一則；好友隨時傳「今天」就回當天的快訊 |
| 內容 | 當天的快訊，每則附「對估價的影響」和出處 | 本週四層各挑一則；「今天」回當天最多 5 則 |
| 名單存在哪 | Resend（網站不存任何 Email） | LINE（網站不存好友資料） |
| 怎麼取消 | 信末「取消訂閱」，Resend 自動處理 | 封鎖官方帳號 |
| 費用 | 1,000 位訂閱者以內免費 | 約 40～50 位好友以內免費，詳見「四、費用」 |
| 沒設定時網站長怎樣 | 訂閱區顯示「Email 即將開放」，只留 RSS | 不顯示 LINE 按鈕 |

## 開通前要準備的

- [ ] 公司信箱一個，用來註冊 Resend（建議用共用信箱，不要用個人的）
- [ ] 能改 `zonetai.com` DNS 的人（IT 或網域代管商），Email 要加幾筆 DNS 紀錄
- [ ] 一個 LINE 帳號，用來建立官方帳號（之後可以再加其他管理員）
- [ ] Vercel 專案 `value-isle` 的權限，要能改 Environment Variables 和重新部署
- [ ] 一個密碼管理工具（例如 1Password、Bitwarden），用來產生和保存下面的密碼

---

## 一、Email（Resend）

### 1. 註冊並驗證寄件網域
1. 到 [resend.com](https://resend.com) 用公司信箱註冊
2. 左邊選 **Domains** → **Add Domain**
   - 建議填子網域，例如 `news.zonetai.com`，這樣電子報不會影響公司主網域的寄信信譽。Resend 官方也這樣建議
3. Resend 會列出幾筆 DNS 紀錄（MX、TXT），整頁截圖交給管 DNS 的人照著加
4. 加好後回到 Resend 按 **Verify**，等狀態變成 **Verified**。通常幾分鐘到幾小時

### 2. 建訂閱名單和 API 金鑰
1. 左邊 **Audience** → **Segments** → 新增一個，名稱填「燈塔日誌」，記下它的 **ID**
2. 左邊 **API Keys** → **Create API Key**
   - 名稱填「value-isle 正式站」
   - 權限選 **Full access**，因為要能新增聯絡人
   - 金鑰只會顯示一次，馬上存進密碼管理工具

### 3. 填進 Vercel（看「三、環境變數總表」）
要填的是：`RESEND_API_KEY`、`RESEND_SEGMENT_ID`、`DIGEST_FROM`、`SUBSCRIBE_SECRET`、`CRON_SECRET`

### 4. 測試
1. **看信件版面：** 打開 `https://value-isle.zonetai.com/api/digest?preview=1`，會直接顯示今天那封信的樣子，不會寄出
2. **訂閱一次：** 到 `/daily` 的訂閱區填自己的 Email → 收確認信 → 按連結 → 回到網站，上方顯示「訂閱完成」
3. **確認名單：** 到 Resend 的 Audience，應該看得到自己在「燈塔日誌」裡
4. 隔天早上 7～8 點收到第一封，就成功了
   - 不想等的話：Vercel 專案 → **Settings → Cron Jobs** → `/api/digest` 按 **Run**
   - 注意：這會真的寄給名單上所有人，而且同一天只會寄一次，所以最好在名單只有自己的時候測

---

## 二、LINE 官方帳號

### 1. 建帳號並啟用 Messaging API
1. 到 [LINE Official Account Manager](https://manager.line.biz) 建立官方帳號
   - 名稱：價值島
   - 建議另開一個專用帳號，不要跟公司客服帳號混在一起。這樣訊息不會混、免費額度也不會被用掉
2. 進帳號後，右上 **設定 → Messaging API → 啟用 Messaging API**
   - 要選一個「服務提供者」，新建一個「中泰不動產」即可

### 2. 拿兩組金鑰
1. 到 [LINE Developers](https://developers.line.biz/console/)，點進剛剛那個提供者底下的 channel
2. **Basic settings** 分頁 → 複製 **Channel secret**
3. **Messaging API** 分頁最下面 → **Channel access token (long-lived)** 按 **Issue** → 複製
4. 兩組都存進密碼管理工具

### 3. 設定 Webhook
在同一個 **Messaging API** 分頁：
1. **Webhook URL** 填 `https://value-isle.zonetai.com/api/line/webhook`
2. 打開 **Use webhook**
3. 先把下一步的 Vercel 環境變數填好、重新部署，再回來按 **Verify**，要顯示 Success

### 4. 調整官方帳號的回應設定（很重要，不然會重複回話）
回到 LINE Official Account Manager：
1. **設定 → 回應設定：** 打開 **Webhook**，關掉 **自動回應訊息**
2. **加入好友的歡迎訊息：** 關掉。網站會自己送歡迎詞和當天快訊，兩個都開的話好友會收到兩次
3. **圖文選單：** 建一個選單，放一顆按鈕「今天的燈塔日誌」，動作選「文字」，內容填 `今天`
4. **加入好友工具：** 複製「加入好友網址」（`https://lin.ee/…` 或 `https://line.me/R/ti/p/@…`），等一下要填進 Vercel

### 5. 填進 Vercel（看「三、環境變數總表」）
要填的是：`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`LINE_ADD_URL`
`CRON_SECRET` 跟 Email 共用，填過就不用再填。

### 6. 測試
1. **網站按鈕：** `/daily` 和首頁的訂閱區出現綠色「加入 LINE 好友」按鈕
2. **加好友：** 用手機加好友，應該馬上收到歡迎詞和當天的快訊卡片
3. **傳「今天」：** 傳「今天」或按圖文選單，會回當天的快訊。這是回覆訊息，不算額度
4. **看週報樣子：** 打開 `https://value-isle.zonetai.com/api/line/weekly?preview=1`
   - 會得到一段 JSON，不會送出
   - 整段貼到 [Flex Message Simulator](https://developers.line.biz/flex-simulator/) 就能看到好友收到的樣子
5. **週報：** 第一個星期一早上 7～8 點收到「本週重點」
   - 不想等可以到 Vercel → Cron Jobs → `/api/line/weekly` 按 **Run**
   - 注意：會真的群發給所有好友，而且會算進額度

---

## 三、環境變數總表

位置：Vercel → `value-isle` 專案 → **Settings → Environment Variables**

- 環境只勾 **Production**
- 全部加完後到 **Deployments**，最新一筆按 **⋯ → Redeploy**，設定才會生效

| 名稱 | 填什麼 | 從哪裡來 |
|---|---|---|
| `RESEND_API_KEY` | `re_` 開頭的金鑰 | Resend → API Keys |
| `RESEND_SEGMENT_ID` | 名單的 ID | Resend → Audience → Segments |
| `DIGEST_FROM` | 寄件人，例如 `價值島 <isle@news.zonetai.com>` | 網域要跟 Resend 驗證過的一樣 |
| `SUBSCRIBE_SECRET` | 一串 32 字以上的亂碼 | 密碼管理工具產生。確認信連結的簽章，之後不要改，不然還沒按的確認信會失效 |
| `CRON_SECRET` | 一串 32 字以上的亂碼 | 密碼管理工具產生。Vercel 排程呼叫推播時會自動帶上它，防止外人觸發寄信 |
| `LINE_CHANNEL_SECRET` | Channel secret | LINE Developers → Basic settings |
| `LINE_CHANNEL_ACCESS_TOKEN` | 長期 access token | LINE Developers → Messaging API |
| `LINE_ADD_URL` | 加好友網址 | Official Account Manager → 加入好友工具 |

只開 Email、先不開 LINE 也可以：LINE 那三個不填，網站就不會出現 LINE 按鈕，其他照常。

---

## 四、費用（2026 年 12 月查的價格）

**Email（Resend）**
- 每天的電子報算「行銷信」，按訂閱人數計費，1,000 人以內免費
- 確認信算「交易信」，每天 100 封、每月 3,000 封以內免費
- 超過再看 [Resend 價格頁](https://resend.com/pricing)

**LINE 官方帳號（台灣，2026 年 11 月起）**
- 群發每送給一位好友，就算一則
- 好友傳「今天」、加好友時的回覆，都不算則數

| 方案 | 月費 | 每月則數 | 每週一則的話，大約夠幾位好友 |
|---|---|---|---|
| 輕用量 | 免費 | 200 | 40～50 位 |
| 中用量 | NT$1,000 | 3,000 | 600～750 位 |
| 高用量 | NT$1,400 | 6,000 | 1,200～1,500 位，超過每則 NT$0.2 |

好友超過 40 位左右，就要升級中用量，不然當月額度用完後，週報會送不出去（網站不會壞，只是那週沒送）。
參考：[LINE 官方帳號 2026 費用整理](https://www.actgsys.com/zh/blog/line-bot-development-cost-guide-2026)。以 LINE 官方公告為準。

**Vercel**：用現有方案就好，多兩個排程不另外收費。

---

## 五、平常要做什麼

基本上不用做什麼。每日觀測一更新，推播就會自己帶最新內容出去。

| 想做的事 | 怎麼做 |
|---|---|
| 看有多少人訂閱 Email | Resend → Audience → 「燈塔日誌」 |
| 看每封信的開信、退信 | Resend → Broadcasts，每天一筆「燈塔日誌 YYYY-MM-DD」 |
| 把某人移出名單 | Resend → Audience 找到那個人 → Unsubscribe |
| 看 LINE 好友數、則數用量 | Official Account Manager → 分析、方案與用量 |
| 暫停 Email 推播 | 刪掉 Vercel 的 `RESEND_API_KEY` 再 Redeploy |
| 暫停 LINE 週報 | 刪掉 `LINE_CHANNEL_ACCESS_TOKEN` 再 Redeploy（好友傳「今天」也會一起停） |

---

## 六、出問題怎麼查

先到 Vercel → **Logs**，用網址篩選 `/api/digest`、`/api/line/weekly` 或 `/api/line/webhook`，看當時回了什麼。

| 狀況 | 可能原因 | 怎麼處理 |
|---|---|---|
| 網站還是顯示「Email 即將開放」 | 環境變數沒填齊，或填完沒重新部署 | 對照第三節補齊，再 Redeploy |
| 按訂閱後說「確認信暫時寄不出去」 | 網域還沒驗證完成，或 `DIGEST_FROM` 的網域跟驗證的不一樣 | 到 Resend → Domains 確認是 Verified |
| 確認信進了垃圾信件匣 | DNS 紀錄沒加齊 | 對照 Resend 的 Domains 頁，每一筆都要是綠勾勾 |
| Log 顯示 `unauthorized`（401） | `CRON_SECRET` 沒填，或改了沒重新部署 | 補上再 Redeploy |
| Log 顯示「今天已經寄過」 | 正常。一天只寄一次，重跑不會重寄 | 不用處理 |
| Log 顯示「沒有新的快訊」 | 正常。那天沒有新快訊，就不寄 | 不用處理 |
| 沒看到「加入 LINE 好友」按鈕 | `LINE_ADD_URL` 沒填或沒重新部署 | 補上再 Redeploy |
| LINE 的 Verify 失敗 | 金鑰沒填、填錯，或還沒重新部署 | 重新複製 Channel secret 和 token，Redeploy 後再按 Verify |
| 好友收到兩次歡迎詞，或多一則罐頭回覆 | 官方帳號的歡迎訊息或自動回應還開著 | 照第二節第 4 步關掉 |
| 好友傳別的話沒有回應 | 正常。只有「今天、快訊、最新」這類字會自動回 | 其他訊息可以在 Official Account Manager 用聊天功能人工回覆 |
| 週一沒收到週報 | 當月額度用完，或那一週沒有快訊 | 看 Official Account Manager 的用量，需要就升級方案 |

---

## 七、給工程師：程式在哪裡

| 檔案 | 做什麼 |
|---|---|
| `components/Subscribe.tsx` | 網站上的訂閱區（首頁、每日觀測頁） |
| `lib/site.ts` | `MAIL_ON`、`LINE_URL`：決定訂閱區要不要顯示 Email 和 LINE |
| `app/api/subscribe/`、`app/api/subscribe/confirm/` | 填 Email → 寄確認信 → 按連結才加進 Resend 名單（雙重確認） |
| `app/api/digest/` | 每天的 Email，`?preview=1` 看版面 |
| `lib/server/mail.ts` | 信件版型、確認連結簽章 |
| `db/migrations/002_digest.sql` | 記哪些快訊寄過，避免重寄。不存 Email |
| `app/api/line/webhook/` | LINE 加好友、傳「今天」時回覆 |
| `app/api/line/weekly/` | 每週一群發，`?preview=1` 看內容 |
| `lib/server/line.ts` | LINE 卡片版型、簽章驗證 |
| `vercel.json` 的 `crons` | 排程：每天 UTC 23:00 寄 Email；每週日 UTC 23:00 送 LINE 週報。換算成台北時間是隔天早上 7 點 |

Vercel 免費方案的排程只保證在那一個小時內執行，所以實際時間會落在台北 7:00～7:59。
