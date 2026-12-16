import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient } from "pg";
import { dbConfig } from "./db-config.mjs";

/* 對外資料庫的帳號最多 10 條連線，每個函式實例只拿 3 條；閒置時交還（attachDatabasePool） */
let pool: Pool | null = null;
let schema = "";

export const dbReady = () => Boolean(process.env.DATABASE_URI?.trim());

function getPool() {
  if (pool) return pool;
  const config = dbConfig();
  if (!config) throw new Error("沒有設定 DATABASE_URI");
  schema = config.schema;
  pool = new Pool({ ...config, max: 3, idleTimeoutMillis: 5000 });
  pool.on("error", (e) => console.error("資料庫閒置連線中斷", e.message));
  attachDatabasePool(pool);
  return pool;
}

/* 走 transaction pooler：連線會在交易之間換手，所以 search_path 要在每個交易裡設 */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await getPool().connect();
  let broken = false;
  try {
    await c.query("begin");
    await c.query(`set local search_path to "${schema}"`);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => { broken = true; });
    throw e;
  } finally {
    c.release(broken);
  }
}
