import { pct } from "./denoiser.js";
const cyan = "#63dfff",
  mint = "#57f1bb",
  gold = "#ffba72",
  pink = "#ff87a6",
  violet = "#baaaff",
  muted = "#92a9c7",
  grid = "#354963";
const fmt = (x) => (typeof x === "number" ? String(+x.toFixed(3)) : x);
const txt = (x, y, value, color = muted, size = 15, align = "middle") =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${align}">${value}</text>`;
const line = (x, y, u, v, color = grid, width = 1, dash = "") =>
  `<path d="M ${x} ${y} L ${u} ${v}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" />`;
const box = (x, y, w, h, color, alpha = 1, r = 6) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}" fill-opacity="${alpha}"/>`;
const dot = (x, y, c, r = 5) =>
  `<circle cx="${x}" cy="${y}" r="${r + 6}" fill="${c}" opacity=".13"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const curve = (points, c, width = 2) =>
  `<polyline fill="none" stroke="${c}" stroke-width="${width}" points="${points.map((p) => p.join(",")).join(" ")}"/>`;
const range = (n) => Array.from({ length: n }, (_, i) => i);
const label = (x, y, s, c) =>
  box(x - 42, y - 19, 84, 31, c, 0.12) + txt(x, y + 2, s, c, 16);
function memory(rows, t, alt) {
  if (alt) {
    let g =
      txt(226, 21, "各次写入对输出的贡献", cyan) + txt(455, 21, "合计 y", mint);
    const weights = rows.map((r) => rows.map((_, j) => r[0].ssd.row[j] ?? 0));
    weights.forEach((row, i) => {
      const y = 76 + i * 68;
      g += txt(45, y + 5, "T" + (i + 1), i === t ? mint : muted);
      row.forEach((v, j) => {
        const x = 106 + j * 80,
          c = v;
        if (i === 0) g += txt(x, 46, "T" + (j + 1));
        g += box(
          x - 37,
          y - 21,
          74,
          52,
          j < rows[i][0].ssd.start ? violet : cyan,
          j > i ? 0.03 : 0.12 + Math.min(0.45, Math.abs(c) * 0.43),
        );
        if (j <= i) g += txt(x, y + 10, fmt(c), i === t ? "white" : muted);
      });
      g += label(455, y + 7, fmt(rows[i][0].ssd.dense), i === t ? mint : muted);
    });
    return (
      g +
      box(5, 55 + t * 68, 504, 52, mint, 0.06) +
      txt(
        260,
        345,
        "历史 " +
          fmt(rows[t][0].ssd.history) +
          "　＋　块内 " +
          fmt(rows[t][0].ssd.local) +
          "　＝　" +
          fmt(rows[t][0].ssd.blocked),
        mint,
      ) +
      txt(260, 375, "紫色为跨块历史，青色为块内贡献", muted)
    );
  }
  const max = Math.max(
    0.01,
    ...rows.flatMap((r) => [...r[2].values, ...r[1].values].map(Math.abs)),
  );
  let g =
    txt(95, 24, "旧状态", muted) +
    txt(258, 24, "衰减后", violet) +
    txt(422, 24, "写入后", mint);
  for (let j = 0; j < 2; j++) {
    const y = 116 + j * 164;
    const values = [
      rows[t][0].before[j],
      rows[t][1].values[j],
      rows[t][2].values[j],
    ];
    const ys = values.map((v) => y - (v * 48) / max);
    g +=
      txt(20, y + 5, j ? "h₂" : "h₁", cyan) +
      line(45, y, 485, y, grid, 1, "4 4");
    g += curve(
      ys.map((yy, k) => [95 + 163 * k, yy]),
      grid,
      3,
    );
    values.forEach((v, k) => {
      const c = [muted, violet, mint][k],
        x = 95 + 163 * k;
      g +=
        line(x, y, x, ys[k], c, 9) +
        dot(x, ys[k], c) +
        txt(x, ys[k] + (v < 0 ? 25 : -15), fmt(v), c, 17);
    });
    g += txt(340, y - 37, "Δ " + fmt(values[2] - values[1]), gold, 13);
  }
  return g;
}
function columnDecay(rows, t) {
  let g =
    txt(58, 45, "位置") +
    txt(168, 45, "旧值", violet) +
    txt(296, 45, "衰减后", gold) +
    txt(431, 45, "写入后", mint);
  for (let j = 0; j < 2; j++) {
    const factor = j ? 0.5 : 0.9,
      y = 80 + j * 158;
    g += txt(16, y, "第 " + (j + 1) + " 列 × " + factor, cyan, 15, "start");
    rows.forEach((r, i) => {
      const cy = y + 22 + 27 * i,
        old = r[0].before[j];
      if (i === t) g += box(8, cy - 17, 504, 25, cyan, 0.085);
      g += txt(57, cy, "T" + (i + 1), i === t ? "white" : muted);
      [old, factor * old, r[2].after[j]].forEach((v, k) => {
        const x = 168 + 131 * k,
          c = [violet, gold, mint][k];
        g +=
          box(x - 52, cy - 15, 104, 21, grid, 0.28) +
          box(x - 52, cy - 15, 104 * Math.min(1, Math.abs(v)), 21, c, 0.18) +
          txt(x, cy, fmt(v), i === t ? c : "white");
      });
    });
  }
  return g;
}
function normalized(r) {
  const C = r[2].after[0],
    n = r[2].after[2],
    d = Math.max(1, Math.abs(n));
  const scale = 195 / Math.max(1, Math.abs(C), d);
  let g = txt(260, 35, "第一列的值与累计键", cyan, 18);
  [
    [C, "C₁", cyan],
    [n, "n₁", violet],
    [d, "分母", gold],
    [C / d, "读出", mint],
  ].forEach(([v, s, c], i) => {
    const y = 90 + i * 71;
    g +=
      line(60, y, 455, y, grid) +
      line(260, y - 16, 260, y + 16, muted) +
      txt(29, y + 5, s, c);
    g +=
      line(260, y, 260 + scale * v, y, c, 11) +
      txt(265 + scale * v, y - 14, fmt(v), c, 17);
  });
  return g + txt(260, 362, "分母 = max(1, |n₁|)　 ·　 读出 = C₁ / 分母");
}
function keys(r, linear, p) {
  const [a, b, v] = r[0].values,
    old = r[0].before,
    after = r[2].after;
  const delta = after.slice(0, 2).map((x, i) => x - old[i]);
  const scale =
    105 /
    Math.max(
      1,
      ...old.slice(0, 2).map(Math.abs),
      ...after.slice(0, 2).map(Math.abs),
    );
  const xy = ([x, y]) => [154 + scale * x, 177 - scale * y];
  let g = range(9)
    .map(
      (i) =>
        line(34 + i * 30, 57, 34 + i * 30, 297) +
        line(34, 57 + i * 30, 274, 57 + i * 30),
    )
    .join("");
  g += line(28, 177, 284, 177, muted) + line(154, 45, 154, 309, muted);
  const end = xy(after),
    start = xy(old);
  g +=
    line(154, 177, 154 + 105 * a, 177 - 105 * b, cyan, 2, "5 4") +
    txt(154 + 105 * a, 161 - 105 * b, "k", cyan);
  g +=
    line(154, 177, ...start, violet, 3) +
    line(...start, ...end, gold, 3) +
    line(154, 177, ...end, mint, 2) +
    dot(...start, violet) +
    dot(...end, mint);
  const entries = linear
    ? [
        ["衰减后读值", r[1].values[0]],
        ["待修正误差", r[1].values[1]],
        ["查询结果", r[3].values[0]],
      ]
    : [
        ["旧值 × 保留率", old[0] * p],
        ["低秩修正后", r[1].values[0]],
        ["写入后", after[0]],
      ];
  entries.forEach(([s, n], i) => {
    g +=
      txt(395, 65 + i * 95, s) +
      txt(395, 101 + i * 95, fmt(n), [violet, gold, mint][i], 25);
  });
  return (
    g +
    txt(156, 25, "两个记忆分量", cyan) +
    txt(
      262,
      348,
      `紫 · 旧值　 橙 · 变化 [${delta.map(fmt).join(", ")}]　 绿 · 新值`,
      muted,
      14,
    )
  );
}
function learner(rows, t) {
  const e = rows[t][0].example;
  const samples = range(81).map((i) => e.lossAt(i / 400));
  const max = Math.max(...samples, 1e-10);
  const y = (v) => 170 - (109 * v) / max;
  let g = txt(260, 24, "本轮重建损失 · 固定更新前的梯度", cyan, 17);
  g +=
    line(55, 170, 465, 170) +
    curve(
      samples.map((v, i) => [55 + i * 5, y(v)]),
      violet,
      3,
    );
  for (const rate of [0, 0.05, 0.1, 0.15, 0.2])
    g += txt(55 + rate * 2000, 192, rate);
  const x = 55 + e.eta * 2000;
  g +=
    line(x, 50, x, 170, gold, 1, "3 4") +
    dot(x, y(e.afterLoss), gold) +
    txt(x, y(e.afterLoss) - 14, fmt(e.afterLoss), gold);
  g += txt(260, 232, "复述结果与实际输入", cyan, 17);
  g += txt(64, 296, "目标", muted) + txt(64, 337, "复述", mint);
  rows.forEach((r, i) => {
    const x = 145 + i * 94;
    const v = r[0].example;
    if (i === t) g += box(x - 44, 247, 88, 110, mint, 0.1);
    g +=
      txt(x, 268, "T" + (i + 1)) +
      txt(x, 296, fmt(v.target), "#fff", 16) +
      txt(x, 337, fmt(v.prediction), mint, 17);
  });
  return g;
}
function denoise(rows, t, step, alt) {
  let g = "",
    r = rows[t],
    y = 88;
  const active = step === 3 ? r[3].after : r[0].before;
  const origin = alt && active.length === 3 ? 151 : 40;
  g += txt(260, 30, alt ? "当前可见的生成块" : "双向条件预测", cyan, 18);
  for (let i = 0; i < active.length; i++) {
    const x = origin + 74 * i,
      c = active[i] === "□" ? muted : mint;
    g += box(x, y - 29, 65, 55, c, 0.16) + txt(x + 32, y + 7, active[i], c, 25);
    if (alt && i === 3) g += line(x - 5, 51, x - 5, 282, gold, 2, "4 5");
    const score = r[2].values[i];
    if (!score) continue;
    const locked = r[3].after[i] !== "□";
    g +=
      line(x + 32, y + 30, x + 32, 153, grid, 2) +
      txt(x + 32, 178, r[1].values[i], gold, 21);
    g +=
      box(x + 5, 209, 55, 9, grid) +
      box(x + 5, 209, 55 * score, 9, locked ? mint : violet) +
      txt(x + 32, 247, pct(score), locked ? mint : muted);
  }
  g += txt(260, 288, "绿色进度条 · 本轮提交　 紫色 · 留待下轮");
  const width = 420 / rows.length;
  rows.forEach((s, i) => {
    g +=
      box(50 + i * width, 317, width - 4, 38, i === t ? mint : grid, 0.23) +
      txt(
        48 + (i + 0.5) * width,
        342,
        s[3].after.filter((v) => v === "□").length,
        i === t ? mint : muted,
      );
  });
  return g + txt(260, 376, "每轮结束后尚未填入的位置数");
}
function embedding(rows, t, alt, p) {
  const m = rows[t][0].jepa;
  if (alt) {
    let g = txt(
      260,
      24,
      m.seed ? "条纹是什么方向？" : "条纹是什么颜色？",
      cyan,
      18,
    );
    rows.forEach(([f], i) => {
      const x = 83 + 118 * i,
        u = f.jepa;
      g += box(x - 53, 36, 106, 299, mint, i === t ? 0.09 : 0);
      for (let k = 0; k < 36; k++) {
        const a = k % 6,
          b = Math.floor(k / 6),
          d = u.vertical ? a : b;
        g += box(
          x - 36 + a * 12,
          50 + b * 12,
          10,
          10,
          d >= u.offset && d < u.offset + 2 ? (u.color ? gold : cyan) : grid,
          1,
          1,
        );
      }
      g +=
        txt(x, 148, "T" + (i + 1), muted) +
        box(x - 21, 275 - u.variance * 110, 42, 110 * u.variance, violet, 0.8) +
        txt(
          x,
          266 - u.variance * 110,
          u.variance > 0 && u.variance < 0.00001
            ? "&lt;0.00001"
            : u.variance.toFixed(5),
          violet,
          14,
        ) +
        txt(
          x,
          307,
          (u.decode ? "读 " : "沿用 ") + u.shown,
          u.truth !== u.shown ? pink : u.decode ? mint : muted,
        );
    });
    return (
      g +
      line(24, 275 - p * 110, 496, 275 - p * 110, gold, 1.6, "4 4") +
      txt(260, 365, "橙线为阈值 " + p + "　·　紫柱为相邻两帧方差", gold)
    );
  }
  let g = txt(260, 30, "同一个预测器，两种训练信号", cyan, 18);
  ["语言损失", "余弦距离"].forEach((name, j) => {
    const key = j ? "distance" : "lm",
      x = 42 + j * 251;
    const values = [
      rows[0][0].jepa.before[key],
      ...rows.map(([f]) => f.jepa.after[key]),
    ];
    const points = values.map((v, i) => [
      x + 48 * i,
      263 - (v * 144) / Math.max(...values, 1e-7),
    ]);
    g +=
      txt(x + 96, 76, name, j ? violet : cyan, 17) +
      line(x, 263, x + 192, 263) +
      curve(points, j ? violet : cyan, 2);
    points.forEach(([a, b], i) => {
      g +=
        dot(a, b, i === t + 1 ? mint : j ? violet : cyan, 4) +
        txt(a, 290, i ? "T" + i : "初始", muted, 13);
      if (i === t + 1) g += txt(a, b - 18, fmt(values[i]), mint);
    });
  });
  return (
    g +
    txt(
      260,
      338,
      "T" +
        (t + 1) +
        " 更新后　正确词概率 " +
        (m.after.probs[m.id] * 100).toFixed(2) +
        "%",
      mint,
      17,
    ) +
    txt(260, 370, "两图纵轴分别按各自最大值缩放")
  );
}
export function mechanism(id, frames, index, alt, p, component) {
  const rows = range(frames.length / 4).map((i) =>
    frames.slice(i * 4, i * 4 + 4),
  );
  const t = Math.floor(index / 4),
    r = rows[t];
  const g = frames[index].components
    ? replayGrid(rows, t, component)
    : frames[index].memory
      ? ledger(frames[index].memory)
      : id === "ssm"
        ? memory(rows, t, alt)
        : id === "linear" || id === "rnn"
          ? alt
            ? id === "linear"
              ? columnDecay(rows, t)
              : normalized(r)
            : keys(r, id === "linear", p)
          : id === "ttt"
            ? learner(rows, t)
            : id === "diffusion"
              ? denoise(rows, t, index % 4, alt)
              : embedding(rows, t, alt, p);
  return `<svg role="img" aria-label="第 ${t + 1} 轮完整计算对照" viewBox="0 0 520 390">${g}</svg>`;
}

function ledger(m) {
  const cols = [
    m.old,
    m.kept,
    ...(m.kind === "rwkv7" ? [m.correction] : []),
    m.write,
    m.matrix,
  ];
  const titles = [
    "旧记忆",
    "保留",
    ...(m.kind === "rwkv7" ? ["修正"] : []),
    "写入",
    "更新后",
  ];
  let svg = txt(
    260,
    24,
    "写 " + m.name + "  ·  查询 " + m.lookup + "  ·  每一列对应一个键分量",
    cyan,
  );
  cols.forEach((a, i) => {
    const y = 54 + i * 48;
    svg += txt(53, y + 11, titles[i], i === cols.length - 1 ? mint : muted);
    a.forEach((v, j) => {
      const x = 154 + 98 * (j % 4),
        top = y + 21 * Math.floor(j / 4),
        c = v < 0 ? pink : cyan;
      svg +=
        box(
          x - 46,
          top - 15,
          92,
          20,
          c,
          0.09 + Math.min(0.35, Math.abs(v) * 0.3),
          2,
        ) + txt(x, top, fmt(v), c, 14);
    });
  });
  svg += line(18, 287, 502, 287) + txt(53, 310, "查询 q", gold);
  m.q.forEach((v, j) => (svg += txt(154 + j * 98, 310, fmt(v), gold)));
  svg += txt(
    260,
    344,
    "逐行点积　" +
      m.raw.map(fmt).join("　") +
      (m.normal.length ? "　÷ " + fmt(m.denominator) + " × 输出门" : ""),
    violet,
  );
  return (
    svg +
    txt(
      260,
      375,
      "读出　" +
        m.answer.map(fmt).join("　") +
        "　目标　" +
        m.target.map(fmt).join("　"),
      mint,
    )
  );
}

function replayGrid(rows, t, component) {
  const max = Math.max(...rows.flatMap(([f]) => f.components.map(Math.abs)));
  let g = txt(260, 24, "第 12 层 · 通道 0 的 16 个状态分量", cyan, 17);
  rows.forEach(([f], i) => {
    const x = 90 + i * 88;
    g += txt(x, 53, f.token, i === t ? mint : muted);
    f.components.forEach((v, j) => {
      const y = 65 + 18 * j;
      if (!i && j === component) g += box(4, y - 1, 486, 18, gold, 0.22, 3);
      if (!i) g += txt(27, y + 12, j, j === component ? gold : muted, 12);
      g += box(
        x - 42,
        y,
        84,
        16,
        v < 0 ? pink : cyan,
        0.07 + 0.72 * Math.sqrt(Math.abs(v) / max),
        2,
      );
      if (i === t || j === component)
        g += txt(x, y + 12, v.toFixed(6), j === component ? gold : "#fff", 12);
    });
  });
  return g + txt(260, 378, "青色为正，粉色为负。亮度随绝对值增大。", muted, 14);
}
