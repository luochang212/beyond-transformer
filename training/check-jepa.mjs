import { image, jepa } from "../jepa.js";
import refs from "./jepa-reference.json" with { type: "json" };
import assert from "node:assert/strict";
let largest = 0;
function compare(a, b) {
  assert.equal(a.length, b.length);
  a.forEach((x, i) => (largest = Math.max(largest, Math.abs(x - b[i]))));
}
for (const [c, v, o, q, ...expected] of refs.images)
  compare(image(c, v, o, q), expected);
for (const [i, p, k, rows] of refs.language) {
  const run = jepa(p, false, i + 4 * k);
  rows.forEach((row, t) => {
    const {
      after,
      jepa: { before },
    } = run.frames[t * 4 + 3];
    compare([...before.pred, before.lm, before.distance, ...after], row);
  });
}
assert.ok(largest < 1e-12);
for (const q of [0, 1]) {
  const stream = (p) =>
    jepa(p, true, q)
      .frames.filter((_, i) => i % 4 === 3)
      .map((r) => r.jepa);
  assert.deepEqual(
    stream(0.5).map((x) => x.decode),
    [true, false, !q, !!q],
  );
  assert.ok(stream(0.5).every((x) => x.shown === x.truth));
  assert.equal(stream(1).at(-1).calls, 1);
  assert.equal(stream(0).at(-1).calls, 4);
}
console.log("JEPA vs PyTorch max absolute difference", largest);
