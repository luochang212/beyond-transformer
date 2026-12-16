import assert from "node:assert/strict";
import reference from "./ttt-reference.json" with { type: "json" };
import { learn } from "../ttt.js";

let maxError = 0;
for (const [variant, cases] of reference.entries()) {
  const mlp = !!variant;
  for (const { xs, rate, frames } of cases) {
    const run = learn(xs, rate, mlp);
    frames.forEach((expected, i) => {
      const e = run.frames[4 * i].example;
      for (const [key, value] of Object.entries(expected)) {
        const actual = [e[key]].flat();
        const ref = [value].flat();
        assert.equal(actual.length, ref.length);
        ref.forEach((v, j) => {
          maxError = Math.max(maxError, Math.abs(v - actual[j]));
        });
      }
      assert.equal(e.grad.length, mlp ? 148 : 20);
      assert.equal(e.lossAt(0), e.loss);
      const h = 1e-6;
      const derivative = (e.lossAt(h) - e.lossAt(-h)) / (2 * h);
      const squared = e.grad.reduce((s, x) => s + x * x, 0);
      assert(Math.abs(derivative + squared) < 1e-5 * Math.max(1, squared));
      if (i) assert.deepEqual(e.initial, run.frames[4 * i - 1].after);
    });
  }
  const compare = (x, rate) =>
    learn([x, 0.2, -0.5, 0.8], rate, mlp).frames[7].example;
  assert.equal(compare(1, 0).prediction, compare(-1, 0).prediction);
  assert(compare(1, 0.1).prediction > 0.9);
  assert(compare(-1, 0.1).prediction < -0.8);
  assert.deepEqual(compare(1, 0.1).q, compare(-1, 0.1).q);
}
assert(maxError < 1e-9);
console.log(
  "TTT gradients, updates and readouts vs PyTorch, max absolute difference",
  maxError,
);
const baseline = learn([1, 0.2, -0.5, 0.8], 0.1, true);
const local = learn([1, 0.2, -0.5, 0.8], [0.1, 0.15, 0.1, 0.1], true);
const before = baseline.frames[7].example,
  after = local.frames[7].example;
assert.deepEqual(before.initial, after.initial);
assert.equal(before.loss, after.loss);
assert.equal(before.lossAt(0.15), after.afterLoss);
assert(after.afterLoss < before.afterLoss);
assert(
  Math.abs(after.prediction - after.target) >
    Math.abs(before.prediction - before.target),
);
assert.deepEqual(local.frames[8].before, after.updated);
