/* ============================================================
   蓋高樓的規則：遊戲畫面（lib/stack-game.js）與排行榜伺服器（lib/server/tower.ts）共用同一份。
   伺服器拿玩家每次放樓板的偏移量重算一遍，層數要對得上才能上榜；改規則只改這裡，兩邊才會一致。
   ============================================================ */
export const STEP = 1;               /* 一次放下 1 層 */
export const BASE = 2.3;             /* 一開始的樓板大小 */
export const RANGE = 2.7;            /* 樓板來回移動的範圍 */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/* 蓋到第 n 層時樓板移動的速度（每秒） */
export const speedOf = n => 1.7 + 1.6 * (1 - Math.exp(-n / 120)) + (n > 237 ? Math.min(1.6, (n - 237) / 250) : 0);
export const axisOf = n => n % 2 ? 'z' : 'x';
export const newTop = () => ({ x: 0, z: 0, w: BASE, d: BASE });

/* 放下一塊樓板：top 是目前最上層、delta 是沿移動方向的偏移。沒疊到回傳 null */
export function place(top, n, combo, delta) {
  const ax = axisOf(n), key = ax === 'x' ? 'w' : 'd', size = top[key], ov = size - Math.abs(delta);
  if (ov <= 0.02) return null;
  const hard = clamp((n - 237) / 400), tol = Math.max(0.16 - hard * 0.07, size * (0.1 - hard * 0.035));   /* 差一點點也算完美，自動吸過去 */
  const placed = { x: top.x, z: top.z, w: top.w, d: top.d };
  if (Math.abs(delta) < tol) {
    /* 完美：對齊；連續兩次以上，樓板長回來一點 */
    const c = combo + 1;
    if (c >= 2) placed[key] = Math.min(BASE, placed[key] + 0.14);
    return { placed, combo: c, perfect: true, ov };
  }
  placed[key] = ov; placed[ax] = top[ax] + delta / 2;
  return { placed, combo: 0, perfect: false, ov };
}

/* 重算一整局。deltas 的最後一筆必須是沒疊到的那一塊（遊戲結束）。
   回傳層數與「最快也要花幾秒」；不合規則回傳 null */
export function replay(deltas) {
  let top = newTop(), n = 0, combo = 0, seconds = 0;
  for (let i = 0; i < deltas.length; i++) {
    const delta = deltas[i], pos = top[axisOf(n)] + delta;
    if (typeof delta !== 'number' || !Number.isFinite(delta) || Math.abs(pos) > RANGE + 1e-6) return null;
    seconds += (pos + RANGE) / speedOf(n);   /* 每塊樓板都從 -RANGE 出發 */
    const r = place(top, n, combo, delta);
    if (!r) return i === deltas.length - 1 ? { n, seconds } : null;
    top = r.placed; combo = r.combo; n += STEP;
  }
  return null;
}
