import assert from "node:assert/strict";
import { ssd } from "../ssd.js";
let worst = 0;
for (const xs of [
  [1, 0.2, -0.5, 0.8],
  [0, 0, 0, 0],
  Array.from({ length: 31 }, (_, i) => Math.sin(i * 7)),
]) {
  for (const p of [0, 0.05, 0.75, 1, 2]) {
    for (const length of [1, 2, 3, 4, 8, 32]) {
      const { frames } = ssd(xs, p, length);
      let h = [0, 0];
      for (const [t, x] of xs.entries()) {
        const dt = x > 0.5 ? p : p / 5;
        h = [h[0] * Math.exp(-dt) + dt * x, h[1] * Math.exp(-dt) + dt * x * x];
        const m = frames[4 * t].ssd;
        for (const y of [m.recurrent, m.dense, m.blocked]) {
          worst = Math.max(worst, Math.abs(y - (h[0] - x * h[1])));
        }
        if (length === 1)
          assert.ok(Math.abs(m.local - dt * x * (1 - x * x)) < 1e-12);
        if (length >= xs.length) assert.equal(m.history, 0);
      }
    }
  }
}
assert.ok(worst < 1e-12);
console.log("SSD max absolute difference", worst);
