const colors = ["#55dfff", "#bc9bff", "#ffb762", "#62f2bf"];
const fmt = (x) => Number(x.toFixed(5));
export function attentionScene(g, frame, focus, block) {
  const rows = frame.predictions,
    n = rows.length,
    start = frame.round * 4;
  const [cyan, violet, gold, mint] = colors;
  const center = (i, count) => i - (count - 1) / 2;
  const gap = (i) => (block && n > 3 ? (i < 3 ? 0.09 : -0.09) : 0);
  const row = (i) => -center(i, n) * 0.31 + gap(i);
  const selected = rows[focus];
  function tile(key, name, x, y, z, step, color, spacing = 0.2) {
    const width = rows[0][key].length;
    const point = (i, j) => [x + center(j, width) * spacing, y + row(i), z];
    const max = Math.max(
      0.000001,
      ...rows.flatMap((r) => r[key].map(Math.abs)),
    );
    const cells = [];
    rows.forEach((r, i) =>
      r[key].forEach((v, j) => {
        const hot = i === focus;
        const value =
          key === "probability"
            ? r.vocab[j + 1] + " · " + (100 * v).toFixed(3) + "%"
            : fmt(v);
        const detail =
          key === "attention"
            ? "　Q·K / √12 = " + fmt(r.scores[j])
            : key === "context"
              ? "　Σ A × V"
              : "";
        cells.push({
          pos: point(i, j),
          color: v < 0 ? "#ff7395" : color,
          strength:
            (hot ? 0.5 : 0.15) +
            (hot ? 0.5 : 0.55) * Math.sqrt(Math.abs(v) / max),
          i: start + step,
          component: frame.before[i] === "□" ? i : undefined,
          tip: name + " [" + (i + 1) + ", " + (j + 1) + "]　" + value + detail,
        });
      }),
    );
    g.cells(cells, [spacing * 0.9, 0.265, 0.15]);
    g.text([x, y + row(0) + 0.46, z], name + "  " + n + "×" + width, color);
    return (i, side) => [x + (side * width * spacing) / 2, y + row(i), z];
  }
  const input = tile("features", "输入", -5, 0, 0, 0, cyan, 0.17);
  const q = tile("q", "Q", -2.05, 2.85, 0, 0, cyan);
  const k = tile("k", "K", -2.05, 0, 0, 0, violet);
  const v = tile("v", "V", -2.05, -2.85, 0, 0, gold);
  const a = tile("attention", "注意力", 1.05, 1.8, 0, 0, violet, 0.34);
  const out = tile("context", "AV", 1.05, -1.75, 0, 1, mint);
  const hidden = tile(
    "hidden",
    "隐藏层",
    4.45,
    -1.75,
    0,
    1,
    cyan,
    Math.min(0.2, 2.75 / rows[0].hidden.length),
  );
  const prob = tile("probability", "词表概率", 4.45, 1.8, 0, 1, mint, 0.16);
  for (const f of [q, k, v])
    g.flow(input(focus, 1), f(focus, -1), cyan, start, 0.12, 0.52);
  g.flow(q(focus, 1), a(focus, -1), cyan, start, 0.15, 0.8);
  selected.attention.forEach((weight, j) => {
    g.flow(k(j, 1), a(focus, -1), violet, start, 0.12, 0.34 + weight);
    g.flow(
      v(j, 1),
      out(focus, -1),
      gold,
      start + 1,
      -0.16,
      0.23 + weight * 1.8,
    );
  });
  g.flow(a(focus, 1), out(focus, 1), violet, start + 1, 0.1, 0.65);
  g.flow(input(focus, -1), hidden(focus, 1), cyan, start + 1, -4.6, 0.32);
  g.flow(out(focus, 1), hidden(focus, -1), mint, start + 1, 0.1, 0.85);
  g.flow(hidden(focus, 1), prob(focus, 1), mint, start + 1, 0.1, 0.72);
  g.text([-6.38, row(focus), 0], "→ " + (focus + 1), "white");
  const best = selected.choices[0];
  g.text(
    [4.45, 3.88, 0],
    "位置 " +
      (focus + 1) +
      " → " +
      best.word +
      " " +
      (best.p * 100).toFixed(1) +
      "%",
    mint,
  );
  return (
    (block ? "块内去噪" : "双向去噪") +
    " · 亮行是查询位置，粉色为负值 · 悬停查看单元"
  );
}
