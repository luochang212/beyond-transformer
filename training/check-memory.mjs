import assert from "node:assert/strict";
import reference from "./memory-reference.json" with { type: "json" };
import { recall } from "../matrix-memory.js";
let max = 0;
function close(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((v, i) => (max = Math.max(max, Math.abs(v - expected[i]))));
}
for (const [kind, cases] of Object.entries(reference)) {
  for (const { names, values, states, normal, outputs } of cases)
    for (const [i, lookup] of [..."ABC"].entries()) {
      const settings = {
        names: [...names],
        second: values.map((v) => v[1]),
        lookup,
      };
      const xs = values.map((v) => v[0]);
      const { frames } = recall(kind, xs, settings);
      assert.equal(frames.length % 4, 0, kind + " 的帧数不是 4 的倍数");
      const changed = recall(
        kind,
        xs.map((x, j) => (j === 2 ? 1 : x)),
        settings,
      );
      assert.deepEqual(changed.frames.slice(0, 8), frames.slice(0, 8));
      for (const [j, s] of states.entries()) {
        const f = frames[j * 4 + 3];
        close(f.memory.matrix, s.flat());
        if (kind === "mlstm") close(f.memory.normal, normal[j]);
        close(f.values, outputs[j][i]);
        close(changed.frames[j * 4 + 3].memory.matrix.slice(4), s[1]);
        if (j) assert.deepEqual(frames[j * 4].before, frames[j * 4 - 1].after);
      }
    }
}
assert(max < 1e-10);
console.log("Memory states and reads vs PyTorch, max absolute difference", max);
