# 價值島 Value Isle｜中泰不動產智庫的每日房市觀測

**每天早上 6 點、傍晚 5 點半，估價師把影響房價的新聞整理好，每則都寫出對估價的影響。**

網站分兩條線，島是兩條線的入口：
- **天天用**：每日觀測（燈塔日誌）＋訂閱（Email、RSS）。這是讓人常回來的理由。
- **學估價**：四層市場（國際海象、政策氣候、市場潮位、個別條件）是看新聞的框架；估價師手記、依身分讀、小測與辭典、島民故事、蓋高樓是深入的入口。

正式網址：https://value-isle.zonetai.com （舊網址 `zonetai.com/value-isle/*` 已公告過，由官網轉址過來，那段轉址要一直留著；`vercel.app` 的副本標為不收錄）

## 架構

- Next.js（App Router）＋ React，部署在 Vercel（中泰團隊的 `value-isle` 專案），函式區域是東京 `hnd1`（`vercel.json`），跟對外資料庫 `zonetai_public` 同一區
- 每一頁的文字內容在建置時就寫進網頁（搜尋引擎與 AI 搜尋不跑 JavaScript 也讀得到）；季節切換、篩選、播放、3D 島嶼、情境推演等互動在瀏覽器端
- 舊網址（`daily.html`、`/value-isle/daily`）在 `next.config.ts` 轉址到新網址
- 兩個姊妹站維持靜態網頁，原樣放在 `public/` 底下，網址不變

## 主站頁面

| 網址 | 內容 |
|---|---|
| `/` 島嶼 | Three.js 3D 島嶼、勘查手冊、「如果…」情境推演、估價師帶路；下面接燈塔日誌（今天的快訊＋訂閱）與學估價入口 |
| `/daily` 每日觀測 | 每日快訊（最新一天展開、較早的只列標題）、專題、訂閱 |
| `/weather` 估價氣象台 | 四個儀表與本季判讀 |
| `/market` 市場潮位 | 實價登錄：12 區單價、逐季走勢、季度判讀 |
| `/policy` 政策時間軸 | 2020 年起的政策事件，可播放 |
| `/global` 國際海象 | 傳導圖與六股力量的傳導路徑 |
| `/notes` 估價師手記 | 專欄、投書與論文摘要 |
| `/roles` 依身分讀 | 一般委託人與專業人士的看價路線 |
| `/drill` 小測與辭典 | 分類測驗、辭典、估價小卡 |
| `/feed.xml` | RSS：每日快訊 |
| `/about` 關於 | 整理方式、資料與知識來源 |

## 要改主站內容，改這幾個檔

- 每日觀測與情境推演的「目前方向」：`data/daily.ts`，由每日排程自動更新（保留 45 天、60 則）。改完跑 `npm run check:daily` 檢查
- 市場數字、政策時間軸、國際海象、季節判讀、情境推演、島上勘查點、身分、辭典：`data/site.ts`
- 手記、小測題庫、路人小知識：`data/knowledge.ts`
- 圖示：`data/icons.ts`（自繪線條 icon）。`data/site.ts` 的 `icon`／`ico` 欄位填這裡的名稱，例如 `ico:"bank"`
- 3D 島嶼：`lib/island-scene.js`；樣式：`app/globals.css`
- 站內連結寫路徑，例如 `"/daily"`
- 辭典（`data/site.ts` 的 `glossary`）裡的名詞，會在各頁內文第一次出現時加上虛線「名詞小註」

改完推上 `main`，Vercel 會先跑每日資料檢查、再建置發布；檢查或建置失敗就不發布，網站維持上一版。到 Vercel 專案的 Deployments 頁面看結果。

## 姊妹站：容積代金學堂（`public/far-payment/`）

容積移轉與容積代金的學習網站，線上版 https://value-isle.zonetai.com/far-payment/ 。九站學習路線：故事、法令、縣市、估價試算、範本、審議與找碴、標購、數據、小測。

- `public/far-payment/assets/data.js`：全站內容（時間軸、縣市、範本規則、題庫、辭典、示範案）
- `public/far-payment/assets/calc.js`：雙情境土地開發分析計算與檢核引擎（示範案數字與 114 上期末考解答檔一致）
- `public/far-payment/assets/scene.js`：首頁雙塔場景；`common.js`、`style.css` 為共用程式與樣式
- 新增頁面時照樣加 canonical 與 vercel.app 的 noindex 腳本

## 姊妹站：權變沙盤（`public/renewal-sandbox/`）

都市更新權利變換分配的學習與試算網站，線上版 https://value-isle.zonetai.com/renewal-sandbox/ 。五站：計算鏈、市價怎麼決定、分回試算、共同負擔試算、法規依據；首頁依地主、實施者、專業服務者三條路線進站。另有「十分鐘看懂權利變換」投影片導覽（`intro.html`，22 張、可自動播放、附講稿，投影片內容在該頁的 `S` 陣列）。架構與分期見 `public/renewal-sandbox/PLAN.md`。

- `public/renewal-sandbox/assets/data.js`：全站內容（示範基地、燈號文字、審查清單、辭典）
- `public/renewal-sandbox/assets/calc.js`：A、B、C 與分回的計算引擎、三情境、敏感度、燈號；規則庫 `RULES` 與計算分離
- `public/renewal-sandbox/assets/burden.js`：共同負擔案件試算引擎，`CITY` 規則庫收錄臺北市費用提列總表與工程造價要項、新北市提列基準與營建單價，換版本只改規則庫
- `public/renewal-sandbox/assets/common.js`、`style.css`：共用程式與樣式，主色深青；試算輸入值以網址參數 `?s=` 分享，共同負擔以 `?b=`，帶入共負比以 `?d=`
- 示範基地是教學用區間中值組合，不對應實際案件；門檻標明「教學門檻」者非審議標準

兩個姊妹站共用主站的線條圖示 `public/assets/icons.js`（頁面裡寫的是 `../assets/icons.js`）。改了姊妹站 `assets/` 裡的樣式或程式，記得把各頁 `?v=` 的版本號加 1，瀏覽器才會抓新檔。

## 蓋高樓排行榜

玩家在遊戲結束時自己取暱稱、按「送出」才會上傳；榜單分「本週」（台灣時間星期一開始）與「歷史」，每台裝置取最好的一局。

- `lib/stack-rules.mjs`：疊樓板的規則，遊戲與伺服器共用。**改規則只改這裡**，兩邊不一致會讓正常玩家上不了榜；改完跑 `npm test`
- `lib/server/tower.ts`：開局通行證、重算層數、時間檢查、次數限制、暱稱過濾（`BLOCKED`）、查榜
- `app/api/tower/`：`run`（開局）、`score`（送出）、`leaderboard`（查榜，CDN 快取 15 秒）
- `db/migrations/`：資料表。新增一個編號較大的 `.sql`，Vercel 建置時會自動套用；已經上線的檔案不要改
- 資料庫在對外資料庫 `zonetai_public` 的 `value_isle`，連線用 Vercel Production 的 `DATABASE_URI`、`DATABASE_SCHEMA`（由中控產生）。沒設定或連不上時，遊戲與網站其他頁面照常
- 只存暱稱、層數、時間與裝置隨機代碼的雜湊；網路位址只存雜湊，用來限制送出次數，有人送出新成績時會清掉一天前的
- 要把某位玩家從榜上拿掉：`update value_isle.tower_players set hidden = true where name = '…';`

本機測試用自己的 Postgres，不要連正式資料庫：在資料庫建好 `value_isle` schema，設定 `DATABASE_URI` 指向它，跑 `npm run db:migrate` 再 `npm run dev`。

## 每日推播（燈塔日誌：Email 每天、LINE 每週）

訂閱者每天早上 7 點多收到一封當天的快訊。名單、寄信與「取消訂閱」都交給 [Resend](https://resend.com)，網站本身不存任何 Email；資料庫只記哪些快訊寄過（`db/migrations/002_digest.sql`），避免隔天重寄。

- `components/Subscribe.tsx`：訂閱框（首頁燈塔日誌、每日觀測頁）。正式站在 Resend 的環境變數設好前只顯示 RSS
- `app/api/subscribe/`：填 Email → 寄確認信；按信裡的連結（`/api/subscribe/confirm`）才加進名單
- `app/api/digest/`：每天由 Vercel 排程呼叫（`vercel.json` 的 `crons`，UTC 23 點＝台北 7 點多），寄出還沒寄過的最近快訊；`/api/digest?preview=1` 可以直接看信件版面
- `lib/server/mail.ts`：信件版型、確認連結的簽章

第一次開通（做一次就好）：
1. 用公司信箱註冊 Resend，到 Domains 加入 `zonetai.com`，把它給的幾筆 DNS 紀錄（SPF、DKIM）交給管網域的人加上，等驗證通過
2. 到 Audience 建一個 Segment（例如「燈塔日誌」），記下它的 ID；到 API Keys 建一把金鑰
3. 到 Vercel 專案的 Settings → Environment Variables（Production）加上：
   `RESEND_API_KEY`、`RESEND_SEGMENT_ID`、`DIGEST_FROM`（例如 `價值島 <isle@zonetai.com>`）、`SUBSCRIBE_SECRET`（一串長亂碼）、`CRON_SECRET`（一串長亂碼）
4. 重新部署一次，訂閱框就會出現

費用：Resend 免費方案的行銷信（Broadcasts）以聯絡人數計，1,000 人以內免費；確認信算交易信，每天 100 封以內免費。

### LINE 官方帳號

- 好友按圖文選單「今天的燈塔日誌」或傳「今天」「快訊」，就回當天的快訊卡片（`app/api/line/webhook/`）。用 Reply API 回覆，**不算訊息則數、不用錢**；其他訊息不回，留給真人客服或自動回應
- 每週一早上 7 點多群發一則「本週重點」，四層各挑一則（`app/api/line/weekly/`，`vercel.json` 的 crons）。群發按好友人數計費：免費方案每月 200 則，約 50 位好友；中用量每月 1,000 元、3,000 則，約 750 位好友（2026 年 11 月起的價格）
- `/api/line/weekly?preview=1` 會回傳這週要送的 Flex 訊息 JSON，可以貼到 LINE 的 Flex Message Simulator 看樣子
- `lib/server/line.ts`：卡片版型、簽章驗證

第一次開通：
1. 在 LINE Official Account Manager 建一個官方帳號（建議價值島獨立一個，不跟本所客服帳號混用），到「設定 → Messaging API」啟用
2. 到 LINE Developers 的這個 channel：Basic settings 取得 Channel secret；Messaging API 分頁發行 Channel access token（long-lived）
3. 同一頁的 Webhook URL 填 `https://value-isle.zonetai.com/api/line/webhook`，打開 Use webhook，按 Verify
4. 回到 Official Account Manager：「回應設定」打開 Webhook、關掉「自動回應訊息」（不然會多回一則罐頭訊息）；「圖文選單」做一顆「今天的燈塔日誌」，動作選「文字」，內容填「今天」
5. 到 Vercel 的 Environment Variables（Production）加上 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`LINE_ADD_URL`（加好友網址，在 Official Account Manager 的「加入好友工具」可以複製），重新部署後，訂閱框下面就會出現「LINE 每週重點」連結

## 每日自動更新

每天 6:00 與 17:30 由不關機電腦上的 Claude 排程執行（傍晚場只補當天下午的新消息）：搜新聞、更新 `data/daily.ts`（含情境推演的目前方向），跑 `npm run check:daily` 通過才推上 `main`。任務說明在 `docs/daily-task-prompt.md`。

## 本機開發

```bash
npm install
npm run dev        # http://localhost:3301
npm run build      # 正式建置
npm run check:daily
```

## 資料來源

- 內政部地政司 不動產交易實價查詢服務系統（政府資料開放授權條款第 1 版）
- 中央銀行、財政部、內政部、金管會公開新聞稿
- 每日觀測：各則附原始出處

本站內容為一般性資訊整理，不構成估價意見、投資或法律建議。
