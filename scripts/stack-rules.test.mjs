/* 蓋高樓規則的測試：npm test */
import assert from "node:assert/strict";
import test from "node:test";
import { RANGE, newTop, place, replay } from "../lib/stack-rules.mjs";

test("全部對齊：層數等於放成功的次數", () => {
  const r = replay([...Array(50).fill(0), 2.5]);
  assert.equal(r.n, 50);
  assert.ok(r.seconds > 50 * 2.7 / 3.3);
});
test("沒對齊會被切小，完美兩次以上會長回來", () => {
  const a = place(newTop(), 0, 0, 0.5);
  assert.ok(Math.abs(a.placed.w - 1.8) < 1e-9 && Math.abs(a.placed.x - 0.25) < 1e-9 && !a.perfect);
  assert.equal(place(a.placed, 1, 0, 0.05).combo, 1);
  assert.ok(place(a.placed, 2, 1, 0).placed.w > a.placed.w);
});
test("第一塊就沒疊到是 0 層", () => assert.equal(replay([-2.6]).n, 0));
test("不合規則的資料都不算", () => {
  assert.equal(replay([]), null);
  assert.equal(replay([0, 0, 0]), null, "沒有結束");
  assert.equal(replay([0, 2.5, 0, 2.5]), null, "結束後還有資料");
  assert.equal(replay([0, RANGE + 1]), null, "超出移動範圍");
  assert.equal(replay([0, NaN, 2.5]), null);
  assert.equal(replay(["0", 2.5]), null);
});
