import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { replay } from "@/lib/stack-rules.mjs";
import { tx } from "./db";

/* ============================================================
   蓋高樓排行榜（伺服器端）
   1. 開局時發一張簽過名的通行證，記下開局時間。
   2. 送分時附上每次放樓板的偏移量，伺服器照同一套規則重算層數，不採信瀏覽器報的數字。
   3. 開局到送分的時間，不能比樓板移動需要的時間還短。
   4. 一張通行證只能用一次；同一個網路十分鐘內有次數上限。
   這擋得住直接打 API 灌分；寫程式模擬整局、又照實等時間的人還是擋不住，榜上有怪的成績可以把玩家設為 hidden。
   ============================================================ */
export type Period = "week" | "all";
export type Row = { rank: number; name: string; floors: number; at: string; me: boolean };
export class TowerError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

const TOP = 20;
const MAX_DROPS = 3000;
const RUN_HOURS = 3;
const LIMIT_PER_10_MIN = 30;
const NAME_MAX = 12;

/* 簽章用的金鑰從資料庫連線字串推導，不用再多設一個環境變數。換資料庫密碼時，正在玩的那一局會送不上去，重玩即可 */
const mac = (purpose: string, text: string) =>
  createHmac("sha256", createHmac("sha256", process.env.DATABASE_URI ?? "").update("value-isle/tower/" + purpose).digest()).update(text).digest("base64url");

export function newRun(now = Date.now()) {
  const body = `${randomUUID()}.${now}`;
  return `${body}.${mac("run", body)}`;
}

function readRun(token: unknown, now: number) {
  const [id, at, sig] = typeof token === "string" && token.length < 200 ? token.split(".") : [];
  const want = Buffer.from(mac("run", `${id}.${at}`)), got = Buffer.from(sig ?? "");
  if (want.length !== got.length || !timingSafeEqual(want, got)) throw new TowerError("這一局的資料不完整，沒辦法上榜。再蓋一棟吧！");
  if (now - Number(at) > RUN_HOURS * 3600_000) throw new TowerError("這一局放太久了，沒辦法上榜。再蓋一棟吧！");
  return { id, elapsed: (now - Number(at)) / 1000 };
}

/* 暱稱：整理空白與看不見的字元，擋掉網址、電話、冒名與不雅字詞 */
const BLOCKED = /中泰|智庫|官方|管理員|客服|所長|admin|official|幹你|幹妳|操你|肏|靠北|靠杯|機掰|雞掰|屁眼|婊|妓|賤|智障|白痴|白癡|腦殘|去死|王八|他媽|她媽|你媽|妳媽|垃圾|納粹|洋流|fuck|shit|bitch|cunt|nigg|porn|sex/i;
export function cleanName(raw: unknown) {
  if (typeof raw !== "string" || raw.length > 100) throw new TowerError("請填暱稱");
  const name = raw.normalize("NFKC").replace(/[\p{C}\p{Zl}\p{Zp}ᅟᅠㅤﾠ]/gu, "").replace(/\p{M}{3,}/gu, "").replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(name)) throw new TowerError("請填暱稱");
  if ([...name].length > NAME_MAX) throw new TowerError(`暱稱最多 ${NAME_MAX} 個字`);
  const tight = name.replace(/[^\p{L}\p{N}]/gu, "");
  if (/\d{7,}/.test(tight) || /@|https?:|www\.|\.(com|tw|net|org|io|cc|me)\b/i.test(name)) throw new TowerError("暱稱會公開顯示，請不要放電話、信箱或網址");
  if (BLOCKED.test(tight)) throw new TowerError("這個暱稱不能用，換一個吧");
  return name;
}

/* 每位玩家只取最好的一局；同分先達到的在前面。一週從台灣時間星期一開始 */
const BOARD = `
  with best as (
    select distinct on (s.player_id) s.player_id, p.name, s.floors, s.created_at, s.id
    from tower_scores s join tower_players p on p.id = s.player_id
    where not p.hidden and ($1 = 'all' or s.created_at >= date_trunc('week', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')
    order by s.player_id, s.floors desc, s.created_at, s.id
  ), ranked as (select *, row_number() over (order by floors desc, created_at, id)::int as rank from best)
  select rank, name, floors, created_at, coalesce(player_id = $2::bigint, false) as me from ranked
  where rank <= ${TOP} or player_id = $2::bigint order by rank`;
type Db = Parameters<Parameters<typeof tx>[0]>[0];
async function readBoard(c: Db, period: Period, playerId: string | null) {
  const { rows } = await c.query(BOARD, [period, playerId]);
  const all: Row[] = rows.map((r) => ({ rank: r.rank, name: r.name, floors: r.floors, at: r.created_at.toISOString(), me: r.me }));
  return { top: all.filter((r) => r.rank <= TOP), me: all.find((r) => r.me) ?? null };
}
export const leaderboard = (period: Period) => tx((c) => readBoard(c, period, null));

export async function submit(input: { run?: unknown; name?: unknown; player?: unknown; drops?: unknown }, ip: string, now = Date.now()) {
  const run = readRun(input.run, now);
  const name = cleanName(input.name);
  if (typeof input.player !== "string" || !/^[0-9a-f-]{36}$/.test(input.player)) throw new TowerError("資料不完整，重新整理頁面再試一次");
  if (!Array.isArray(input.drops) || !input.drops.length || input.drops.length > MAX_DROPS) throw new TowerError("這一局的資料不完整，沒辦法上榜");
  const result = replay(input.drops as number[]);
  /* 通行證可能比開局晚幾秒才拿到（網路慢），所以留一點餘裕 */
  if (!result || result.n < 1 || run.elapsed + 5 < result.seconds * 0.97) throw new TowerError("這一局的成績對不起來，沒辦法上榜");

  const ipHash = mac("ip", ip), keyHash = mac("player", input.player);
  return tx(async (c) => {
    const { rows: [{ count }] } = await c.query("select count(*)::int as count from tower_scores where ip_hash = $1 and created_at > now() - interval '10 minutes'", [ipHash]);
    if (count >= LIMIT_PER_10_MIN) throw new TowerError("送出太多次了，過幾分鐘再試", 429);
    await c.query("update tower_scores set ip_hash = null where ip_hash is not null and created_at < now() - interval '1 day'");
    const { rows: [player] } = await c.query(
      "insert into tower_players (key_hash, name) values ($1, $2) on conflict (key_hash) do update set name = excluded.name, updated_at = now() returning id", [keyHash, name]);
    const added = await c.query("insert into tower_scores (player_id, run_id, floors, ip_hash) values ($1, $2, $3, $4) on conflict (run_id) do nothing", [player.id, run.id, result.n, ipHash]);
    if (!added.rowCount) throw new TowerError("這一局已經送出過了", 409);
    return { floors: result.n, name, week: await readBoard(c, "week", player.id), all: await readBoard(c, "all", player.id) };
  });
}
