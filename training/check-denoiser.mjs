import assert from "node:assert/strict";
import { contexts, denoise } from "../denoiser.js";
import { trace } from "../traces.js";
import reference from "./denoiser-reference.json" with { type: "json" };
let largest = 0;
for (const [b, fixtures] of reference.entries()) {
  for (const sample of fixtures) {
    const rows = denoise([...sample.context], !!b);
    for (const [i, row] of rows.entries())
      for (const key of ["attention", "probability"]) {
        const values = row[key];
        assert.equal(values.length, sample[key][i].length);
        assert(Math.abs(values.reduce((a, x) => a + x, 0) - 1) < 1e-12);
        values.forEach(
          (v, j) =>
            (largest = Math.max(largest, Math.abs(v - sample[key][i][j]))),
        );
      }
  }
  for (const [seed, context] of contexts[b].entries())
    for (const k of [1, 2, 3]) {
      const { frames } = trace("diffusion", k, !!b, [], seed);
      assert.equal(frames[0].before.join(""), context);
      assert(frames.length <= 24);
      for (let i = 0; i < frames.length; i += 4) {
        const { before, predictions, result } = frames[i];
        const committed = before
          .map((v, j) => (v === "□" && result[j] !== "□" ? j : -1))
          .filter((j) => j >= 0);
        assert.equal(
          committed.length,
          Math.min(k, before.filter((x) => x === "□").length),
        );
        for (const [j, v] of before.entries()) {
          if (v !== "□") assert.equal(v, result[j]);
          if (committed.includes(j))
            assert.equal(result[j], predictions[j].choices[0].word);
          if (result[j] === "□")
            assert(
              committed.every(
                (x) =>
                  predictions[x].choices[0].p >= predictions[j].choices[0].p,
              ),
            );
        }
        if (result.length > before.length)
          assert(b && before.length === 3 && !result.includes("终"));
      }
      assert(!frames.at(-1).after.includes("□"));
    }
}
assert(largest < 1e-5);
console.log("PyTorch vs JS max absolute difference", largest);
