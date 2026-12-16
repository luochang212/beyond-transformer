import { pct } from "./denoiser.js";
export const palette = ["#56dcff", "#ae99ff", "#ffb666", "#5cf4bf"];
const [blue, purple, orange, green] = palette;
const rose = "#ff789b";
const at = (n, d) => Array.from({ length: n }, (_, i) => d(i));
const fmt = (v) => (typeof v === "number" ? String(+v.toFixed(3)) : v);

function scan(g, rows, t) {
  if (rows[0][0].components) {
    const max = Math.max(...rows.flatMap((r) => r[2].components.map(Math.abs)));
    const point = (i, j) => [
      (i - 2) * 2.25,
      (rows[i][2].components[j] * 1.9) / max,
      (7.5 - j) * 0.395,
    ];
    rows.forEach((r, i) => {
      const x = (i - 2) * 2.25,
        head = [x, 3, 0],
        out = [x, -2.9, 0];
      g.cube(head, [1, 0.4, 0.85], blue, i * 4);
      g.text([x, 3.7, 0], r[0].token, blue, i);
      r[2].components.forEach((v, j) => {
        const h = point(i, j);
        const focus = r[2].selectedComponent === j;
        if (i)
          g.flow(point(i - 1, j), h, focus ? orange : purple, i * 4 + 1, 0.18);
        g.cube(
          h,
          [focus ? 0.92 : 0.57, 0.29, 0.3],
          focus ? orange : v < 0 ? rose : blue,
          i * 4 + 2,
          1,
          j,
        );
        if (i === t) {
          g.line(head, h, orange);
          g.line(h, out, green);
        }
      });
      g.ball(out, 0.25, green, i * 4 + 3);
      g.text([x, -3.5, 0], r[3].values[0].toFixed(5), green, i);
    });
    return "实测回放 · 每列 16 个状态分量，橙色为所选分量";
  }

  const n = rows.length,
    channels = rows[0][2].after.length;
  const max = Math.max(
    0.00001,
    ...rows.flatMap((r) => r[2].after.map(Math.abs)),
  );
  const pos = (i, j) => [
    ((i - (n - 1) / 2) * 12) / n,
    (rows[i][2].after[j] / max) * 1.5,
    (j - (channels - 1) / 2) * 3.4,
  ];
  rows.forEach((r, i) => {
    const x = pos(i, 0)[0],
      head = [x, 3.1, 0],
      out = [x, -2.8, 0];
    g.cube(head, [1.16, 0.45, 1.16], blue, i * 4);
    g.text([x, 3.8, 0], r[0].token || "T" + (i + 1), blue, i);
    for (let j = 0; j < channels; j++) {
      const h = pos(i, j),
        keep = [x - 1.05, h[1], h[2]];
      if (i) g.flow(pos(i - 1, j), keep, purple, i * 4 + 1, 0.32);
      g.ball(keep, 0.16, purple, i * 4 + 1);
      g.flow(keep, h, purple, i * 4 + 1);
      g.flow(head, h, orange, i * 4 + 2);
      g.cube(h, [0.89, 0.48, 0.89], j === 0 ? orange : rose, i * 4 + 2);
      g.flow(h, out, green, i * 4 + 3);
      if (i === t)
        g.text(
          [x + 0.4, h[1] + 0.48, h[2] + 0.6],
          "h" + (j + 1) + " " + fmt(r[2].after[j]),
          orange,
          i,
        );
    }
    g.ball(out, 0.32, green, i * 4 + 3);
    g.text([x, -3.5, 0], fmt(r[3].values[0]), green, i);
  });
  return "沿横向读入 · 弧线传递旧状态，方块高度表示状态值";
}
function ssd(g, rows, t) {
  const scale =
    2.1 / Math.max(1, ...rows.flatMap((r) => r[0].ssd.row.map(Math.abs)));
  rows.forEach(([{ ssd: m }], i) => {
    const z = (i - 1.5) * 2.05,
      end = [5, 0.1, z];
    rows.forEach((_, j) => {
      const x = (j - 1.5) * 2.1,
        v = m.row[j],
        c = j < m.start ? purple : blue;
      if (!i) g.text([x, 0.35, -4.65], "写入 " + (j + 1), blue, j);
      if (v === undefined)
        return g.cube([x, 0, z], [1.9, 0.035, 1.8], "#334664", 4 * i, 0.22);
      const h = v * scale;
      g.cube(
        [x, h / 2, z],
        [1.77, Math.abs(h) + 0.065, 1.7],
        c,
        i * 4 + 1,
        i === t ? 1 : 0.6,
      );
      if (i === t) {
        g.text([x, Math.max(0, h) + 0.38, z], fmt(v), "#fff", i);
        g.flow([x, h, z], end, c, i * 4 + 2, 0.7);
      }
    });
    if (i && m.start === i)
      g.line([-4.4, 0.04, z - 1], [4.25, 0.04, z - 1], orange);
    g.ball(end, 0.27, green, 4 * i + 3);
    g.text([5, 0.9, z], fmt(m.blocked), green, i);
  });
  return "紫色跨块 · 青色块内 · 橙线分块 · 向下为负贡献";
}
function rwkv(g, rows, t, p) {
  const r = rows[t],
    m = r[0].before;
  const states = [m, m.map((x) => x * p), r[1].values, r[2].values];
  const scale = 2.7 / Math.max(1, ...states.flat().map(Math.abs));
  const pts = states.map(([a, b], i) => [
    (i - 1.5) * 2.9,
    a * scale,
    b * scale,
  ]);
  pts.forEach((v, i) => {
    const x = v[0],
      c = palette[i],
      zero = [x, 0, 0];
    for (let k = -3; k <= 3; k++) {
      g.line([x, k, -3], [x, k, 3], "#344968");
      g.line([x, -3, k], [x, 3, k], "#344968");
    }
    g.flow(zero, v, c, 4 * t + Math.max(i - 1, 0));
    g.ball(v, 0.24, c, 4 * t + Math.max(i - 1, 0));
    if (i) g.flow(pts[i - 1], v, c, 4 * t + i - 1, 0.38);
    g.text([x, 3.7, 0], ["旧记忆", "衰减", "低秩修正", "写入"][i], c);
    g.text([x, -3.7, 0], fmt(states[i][0]), c);
  });
  g.ball([pts[3][0], pts[3][1], 0], 0.15, green, t * 4 + 3);
  return "每张网格是一行记忆的两个坐标 · 下方读出第一列";
}
function lstm(g, rows, t) {
  const max = Math.max(1, ...rows.flatMap((r) => r[2].after.map(Math.abs)));
  rows.forEach((r, i) => {
    const x = (i - 1.5) * 2.7,
      S = r[2].after;
    for (let j = 0; j < 4; j++) {
      const v = S[j],
        z = (j - 1.5) * 1.48,
        y = (v * 3.5) / max;
      const c = j < 2 ? blue : purple;
      g.cube(
        [x, y / 2 - 1, z],
        [0.92, Math.abs(y) + 0.08, 0.96],
        v < 0 ? rose : c,
        4 * i + 1 + Number(j > 1),
      );
      if (!i) g.text([-5.5, -1, z], ["C₁", "C₂", "n₁", "n₂"][j], c);
      if (j % 2 === 0) g.flow([x, y - 1, z], [x, 3, 0], c, 4 * i + 3, 0.2);
    }
    g.ball([x, 3, 0], 0.27, green, 4 * i + 3);
    g.text([x, 3.65, 0], fmt(r[3].values[0]), green, i);
    g.ball([x, -2.45, 0], 0.19, orange, 4 * i);
    g.text([x, -3, 0], "T" + (i + 1), orange, i);
  });
  return "蓝色累积值 C 与紫色归一项 n 共同决定绿色读数";
}
function delta(g, rows, t, p) {
  const r = rows[t],
    k = r[0].values;
  const point = (x, z, y = 0) => [x * 3.5, y, -z * 3.5];
  const origin = [0, 0, 0];
  for (let j = 1; j <= 4; j++) g.ring(origin, j * 0.875, "#405675");
  const b = point(p, Math.sqrt(1 - p * p));
  for (let j = 0; j < 24; j++) {
    const angle = (j * Math.PI) / 12;
    g.line(
      point(0.96 * Math.cos(angle), 0.96 * Math.sin(angle)),
      point(1.05 * Math.cos(angle), 1.05 * Math.sin(angle)),
      "#6c85a4",
    );
  }
  for (let j = 0; j < 20; j++) {
    const a = (j * Math.acos(p)) / 20;
    const b = ((j + 1) * Math.acos(p)) / 20;
    g.line(
      point(0.52 * Math.cos(a), 0.52 * Math.sin(a)),
      point(0.52 * Math.cos(b), 0.52 * Math.sin(b)),
      orange,
    );
  }
  g.text(
    [-3.6, 1.5, -0.6],
    Math.round((180 * Math.acos(p)) / Math.PI) + "°",
    orange,
  );
  g.line([-3.5, -2.4, 0], [3.5, -2.4, 0], "#6c85a4");
  for (let j = -4; j <= 4; j++)
    g.line([j * 0.875, -2.5, 0], [j * 0.875, -2.3, 0], "#6c85a4");

  g.flow(origin, point(1, 0), blue, 4 * t);
  g.flow(origin, b, purple, 4 * t);
  g.text([4.1, 0.2, 0], "A", blue);
  g.text([b[0], 0.65, b[2]], "B", purple);
  const a = point(...r[0].before.map((v) => 0.9 * v), 1);
  const end = point(...r[2].after, 1);
  g.flow(origin, a, purple, 4 * t + 1);
  g.ball(a, 0.2, purple, 4 * t + 1);
  g.flow(a, end, orange, 4 * t + 2);
  g.ball(end, 0.24, orange, 4 * t + 2);
  g.text([a[0], a[1] + 1, a[2]], "衰减后", purple);
  const proj = [end[0], -2.4, 0];
  g.flow(end, proj, green, 4 * t + 3);
  g.flow([0, -2.4, 0], proj, green, 4 * t + 3);
  g.ball(proj, 0.2, green, 4 * t + 3);
  g.text([proj[0], -3.1, 0], "第一列 " + fmt(r[3].values[0]), green);
  g.ball(point(k[0], k[1]), 0.23, blue, 4 * t);
  return "单位圆内比较两把键 · 橙色线段沿当前键修正误差";
}
function kda(g, rows, t) {
  for (let j = 0; j < 2; j++) {
    const z = j ? 2.1 : -2.1;
    g.text([-5.2, 2.35, z], j ? "× 0.5" : "× 0.9", j ? purple : blue);
    rows.forEach((r, i) => {
      const x = (i - 1.5) * 2.7,
        c = j ? purple : blue;
      const old = r[0].before[j],
        val = r[2].after[j],
        a = old * (j ? 0.5 : 0.9);
      const before = [x - 0.85, 2 * a, z],
        after = [x + 0.5, 2 * val, z];
      g.cube(before, [0.38, 1.15, 0.92], c, 4 * i + 1);
      g.flow([x, 3, z], before, c, 4 * i);
      g.ball([x, 3, z], 0.14, c, 4 * i);
      if (i) g.flow([x - 2.2, 2 * old, z], before, c, 4 * i + 1, 0.44);
      g.flow(before, after, orange, 4 * i + 2, 0.35);
      g.ball(after, 0.26, orange, 4 * i + 2);
      if (i === t) g.text([x + 0.5, 2 * val + 0.8, z], fmt(val), orange, i);
      g.flow(after, [x, -2.4, 0], green, 4 * i + 3);
      if (!j) {
        g.ball([x, -2.4, 0], 0.23, green, 4 * i + 3);
        g.text([x, -3.1, 0], fmt(r[3].values[0]), green, i);
      }
    });
  }
  return "两条记忆通路 · 每次经过闸门，分别保留 90% 和 50%";
}
function parameterGrid(g, rows, t, mlp, focus, phase) {
  const e = rows[t][0].example;
  const values = [e.initial, e.grad, e.updated, e.updated][phase];
  const scale = Math.max(1e-9, ...values.map(Math.abs));
  const current = phase === 3 ? e.q : e.k,
    result =
      phase === 3 ? e.query : phase === 2 ? e.trained.output : e.reconstruction;
  const color = (v) => (v < 0 ? rose : blue);
  function cell(i, x, z, width, depth) {
    const value = values[i],
      height = (value / scale) * 1.9;
    g.cube(
      [x, height / 2, z],
      [width, Math.abs(height) + 0.08, depth],
      i === focus ? orange : color(value),
      4 * t + 2,
      0.92,
      i,
    );
    return [x, height, z];
  }
  if (!mlp) {
    const coords = at(4, (i) => -2.4 + i * 1.6);
    coords.forEach((x, j) => {
      const z = coords[j];
      g.ball([x, 2.9, -3.9], 0.23, color(current[j]), 4 * t);
      g.text([x, 3.55, -3.9], fmt(current[j]), blue);
      for (let i = 0; i < 4; i++) {
        const k = i * 4 + j;
        const node = cell(k, x, coords[i], 1.36, 1.36);
        if (i === (focus >= 16 ? focus - 16 : Math.floor(focus / 4))) {
          g.flow([x, 2.9, -3.9], node, blue, 4 * t, 0.25, 0.58);
          g.flow(node, [4.85, 0.55, coords[i]], green, 4 * t + 3, 0.4, 0.7);
        }
      }
      cell(16 + j, -4.35, z, 0.7, 1.35);
      g.ball([4.85, 0.55, z], 0.24, green, 4 * t + 3);
      g.text([4.85, 1.17, z], fmt(result[j]), green);
    });
    g.text([-4.35, 1.55, -3.4], "偏置", purple);
    g.text([0, -2, 3.5], "4 × 4", orange);
  } else {
    for (let i = 0; i < 16; i++) {
      const z = (i - 7.5) * 0.46;
      const h =
        phase === 3
          ? e.queryHidden[i]
          : phase === 2
            ? e.trained.h[i]
            : e.hidden[i];
      const center = [0, h * 0.75, z];
      g.ball(center, 0.13, color(h), 4 * t + 1);
      cell(64 + i, -1.05, z, 0.35, 0.37);
      for (let j = 0; j < 4; j++) {
        const a = 4 * i + j,
          b = 80 + j * 16 + i;
        const left = cell(a, -4.5 + 0.89 * j, z, 0.72, 0.36);
        const right = cell(b, 1.5 + 0.89 * j, z, 0.72, 0.36);
        if (
          (focus < 64 && Math.floor(focus / 4) === i) ||
          (focus >= 64 && focus < 80 && focus - 64 === i) ||
          (focus >= 80 && focus < 144 && (focus - 80) % 16 === i)
        ) {
          g.flow(left, center, blue, 4 * t, 0.47, 0.58);
          g.flow(center, right, green, 4 * t + 3, 0.47, 0.58);
        }
      }
    }
    for (let j = 0; j < 4; j++)
      cell(144 + j, 4.96, (j - 1.5) * 1.66, 0.6, 1.36);
    g.text([-3, 2.45, 0], "W₁ · 16 × 4", blue);
    g.text([0, 2.45, 0], "GELU", orange);
    g.text([3.2, 2.45, 0], "W₂ᵀ · 16 × 4", green);
  }
  return (
    ["更新前权重", "当前梯度", "更新后权重", "查询时权重"][phase] +
    " · 蓝正粉负，点选柱体核算更新"
  );
}
function landscape(g, rows, t, mlp) {
  const e = rows[t][0].example;
  const sample = (u, v) => e.lossAt(0.4 * u - 0.1, 0.4 * v - 0.1);
  const N = 24;
  const heights = at(N + 1, (i) =>
    at(N + 1, (j) => Math.log1p(sample(i / N, j / N))),
  );
  const min = Math.min(...heights.flat()),
    max = Math.max(...heights.flat());
  const pos = (u, v, z) => [
    (u - 0.5) * 7.6,
    (3.75 * (z - min)) / Math.max(max - min, 1e-9) - 1.65,
    (v - 0.5) * 7.6,
  ];
  g.surface(
    (u, v) => pos(u, v, heights[Math.round(u * N)][Math.round(v * N)]),
    N,
    N,
    4 * t + 1,
  );
  const onPath = (rate) =>
    pos((rate + 0.1) / 0.4, (rate + 0.1) / 0.4, Math.log1p(e.lossAt(rate)));
  const start = onPath(0),
    end = onPath(e.eta);
  g.ball(start, 0.18, blue, 4 * t);
  g.ball(end, 0.18, orange, 4 * t + 2);
  for (let i = 0; i < 12; i++)
    g.line(onPath((i * e.eta) / 12), onPath(((i + 1) * e.eta) / 12), "#ffffff");
  g.text([start[0], start[1] + 0.75, start[2]], "更新前 " + fmt(e.loss), blue);
  g.text([end[0], end[1] + 0.5, end[2]], "更新后 " + fmt(e.afterLoss), orange);
  g.text([4.25, 0, 3.7], mlp ? "第一层" : "权重", blue);
  g.text([-4.15, 0, 3.65], mlp ? "第二层" : "偏置", purple);
  return "沿两组负梯度改变步长 · 高度为当前样本的 log(1 + 损失)";
}
function masks(g, rows, t, alt, focus) {
  const n = rows.length;
  rows.forEach((r, i) => {
    const z = (i - (n - 1) / 2) * 1.6;
    const coord = (j) => (j - 2.5) * 1.6 + (alt ? (j < 3 ? -0.6 : 0.6) : 0);
    r[3].after.forEach((ch, j) => {
      const x = coord(j),
        score = r[2].values[j] || 0;
      const locked = ch !== "□",
        fresh = score && locked;
      const c = locked ? (fresh ? green : blue) : purple;
      g.cube(
        [x, -1.2, z],
        [1.32, 0.35, 1.3],
        c,
        4 * i + 3,
        locked ? 0.95 : 0.26,
      );
      if (i === t || i === n - 1) g.text([x, -0.9, z], ch, "#fff", i);
      if (i === t && score) {
        const pt = [x, score * 2.2 + 0.75, z];
        g.flow([x, -0.9, z], pt, orange, i * 4 + 1);
        g.ball(
          pt,
          j === focus ? 0.34 : 0.21,
          j === focus ? blue : orange,
          i * 4 + 2,
          j,
        );
        g.text(
          [x, pt[1] + 0.58, z],
          r[1].values[j] + " " + pct(score),
          orange,
          i,
        );
      }
      if (i === t && j === focus) {
        const weights = r[0].predictions[j].attention;
        weights.forEach((w, k) => {
          const start = [coord(k), -1, z];
          if (k !== j)
            g.flow(
              start,
              [x, -1, z],
              blue,
              4 * i,
              0.45 + Math.abs(j - k) * 0.22,
              0.3 + 3 * Math.sqrt(w),
            );
          else g.ring([x, -0.96, z], 0.65, blue);
        });
      }
    });
    g.text([-5.7, -1.2, z], "T" + (i + 1), i === t ? green : purple, i);
  });
  if (alt) g.line([0, -1.1, -4.7], [0, -1.1, 4.7], orange);
  return alt
    ? "分块解码 · 先填左块，遇到「终」停止"
    : "每排为一轮提交结果 · 候选球高度表示置信度";
}
function directions(g, rows, t) {
  const m = rows[t][0].jepa,
    origin = [-2.4, 0, 0],
    pos = ([x, y, z]) => [-z, y, x].map((value, i) => origin[i] + 2.65 * value);
  for (let j = -4; j < 5; j++) {
    const a = (j * Math.PI) / 10;
    g.ring([-2.4, 0, 2.65 * Math.sin(a)], 2.65 * Math.cos(a), "#344c69", "xy");
    g.ring(origin, 2.65, "#344c69", a);
  }
  const base = 4 * t;
  g.ball(origin, 0.12, blue, base);
  for (const [v, c, stage] of [
    [m.goal, orange, 0],
    [m.before.pred, purple, 1],
    [m.after.pred, green, 3],
  ]) {
    g.flow(origin, pos(v), c, base + stage);
    g.ball(pos(v), 0.16, c, base + stage);
  }
  rows.forEach(([f], i) => {
    const a = pos(f.jepa.before.pred),
      b = pos(f.jepa.after.pred);
    g.ball(a, 0.08, blue, 4 * i + 1);
    g.flow(a, b, blue, 4 * i + 3, 0.07);
  });
  g.flow(pos(m.before.pred), pos(m.goal), orange, base + 2, 0.16, 0.55);
  g.text([-2.4, 3.18, 0], "三维单位向量", blue);
  const tokens = ["len", "sum", "max", "min"];
  tokens.forEach((name, j) => {
    const x = 1.25 + j * 1.4;
    [m.before, m.after].forEach((r, i) => {
      const h = 0.04 + r.probs[j] * 3.5;
      g.cube(
        [x + i * 0.49, -1.7 + h / 2, 0],
        [0.39, h, 0.54],
        i ? green : purple,
        base + (i ? 3 : 1),
      );
    });
    g.text([x + 0.25, -2.24, 0], name, j === m.id ? green : "#93a7c1");
  });
  g.text([3.6, 2.43, 0], "函数词概率", green);
  return "橙色目标方向 · 紫色更新前，绿色更新后 · 右侧为词概率";
}
function video(g, rows, t, p) {
  rows.forEach(([f], i) => {
    const m = f.jepa,
      x = (i - 1.5) * 2.84;
    for (let k = 0; k < 36; k++) {
      const col = k % 6,
        row = Math.floor(k / 6),
        u = m.vertical ? col : row;
      const on = u >= m.offset && u < m.offset + 2;
      g.cube(
        [x + (col - 2.5) * 0.35, 1.37 + (2.5 - row) * 0.35, -1.9],
        [0.305, 0.305, on ? 0.28 : 0.08],
        on ? (m.color ? orange : blue) : "#283951",
        4 * i,
        on ? 0.98 : 0.32,
      );
    }
    const h = m.variance * 3.15;
    const start = [x, -0.03, -1.9],
      end = [x, -2.4 + h, 1.45];
    g.flow(start, end, purple, 4 * i + 1, 0.45);
    g.cube([x, -2.4 + h / 2, 1.45], [1.12, 0.055 + h, 0.85], purple, 4 * i + 2);
    g.ball(
      [x, 3.09, -1.9],
      m.decode ? 0.19 : 0.095,
      m.decode ? green : "#7386a3",
      4 * i + 3,
    );
    g.text(
      [x, 3.69, -1.9],
      (m.decode ? "读 " : "沿用 ") + m.shown,
      m.shown !== m.truth ? rose : m.decode ? green : "#9cacc1",
      i,
    );
    g.text(
      [x, -3.05, 1.45],
      m.variance > 0 && m.variance < 0.001 ? "<0.001" : fmt(m.variance),
      i === t ? "#fff" : purple,
      i,
    );
  });
  g.line([-5.55, -2.4 + 3.15 * p, 1.45], [5.55, -2.4 + 3.15 * p, 1.45], orange);
  return "上方为输入像素与显示答案 · 紫柱高于橙线时重新解码，首帧必读";
}
export function build(g, id, alt, frames, index, p, focus, terrain) {
  const rows = at(frames.length / 4, (i) => frames.slice(i * 4, i * 4 + 4)),
    t = Math.floor(index / 4);
  if (frames[index].memory)
    return associative(g, frames[index].memory, t, focus);
  return {
    ssm: alt ? ssd : scan,
    rnn: alt ? lstm : rwkv,
    linear: alt ? kda : delta,
    ttt: terrain ? landscape : parameterGrid,
    diffusion: masks,
    jepa: alt ? video : directions,
  }[id](
    g,
    rows,
    t,
    id === "rnn" || id === "linear" || id === "jepa" ? p : alt,
    focus,
    index % 4,
  );
}

function associative(g, m, t, focus) {
  const start = t * 4,
    write = start + 2;
  const tint = (v) => (v < 0 ? rose : blue);
  function block(pos, v, i, cell, w = 0.85) {
    const h = 0.18 + Math.min(1.25, Math.abs(v));
    g.cube(
      pos,
      [w, h, w],
      cell !== undefined && cell === focus ? orange : tint(v),
      i,
      0.88,
      cell,
    );
  }
  const x = (j) => (j - 1.5) * 1.48;
  if (m.kind === "rwkv7") {
    const layers = [m.kept, m.correction, m.write, m.matrix];
    layers.forEach((layer, l) => {
      const a = l === 3 ? 4 : -2.7,
        y = l === 3 ? 0 : (1 - l) * 2.45;
      const point = (x, y, j) => [
        x + ((j % 4) - 1.5) * 0.9,
        y,
        (Math.floor(j / 4) - 0.5) * 1.15,
      ];
      g.text(
        [a, y + 1.05, 0],
        ["逐列保留", "低秩修正", "新值外积", "更新后"][l],
        palette[l],
      );
      layer.forEach((v, j) => {
        const pos = point(a, y, j);
        block(pos, v, start + [1, 1, 2, 2][l], l === 3 ? j : undefined, 0.73);
        if (l < 3 && j === focus)
          g.flow(pos, point(4, 0, j), palette[l], write, 0.3);
      });
    });
    return "三项相加得到右侧矩阵 · 青正红负，橙色为选中格";
  }
  if (m.kind === "mlstm") {
    const divisor = [3, -1.8, 0];
    m.normal.forEach((v, j) => {
      const pos = [x(j) - 1.85, -1.8, 0];
      block(pos, v, start + 1);
      g.flow(pos, divisor, purple, start + 1, -0.8);
    });
    g.text([-2, -2.9, 0], "累计键 n′", purple);
    g.ball(divisor, 0.37, purple, start + 1);
    g.text([3, -2.65, 0], "分母 " + fmt(m.denominator), purple);
    m.raw.forEach((v, r) => {
      const sum = [3, 1.55, r * 2 - 1],
        end = [5.4, 0.3, r * 2 - 1];
      g.ball(sum, 0.24 + Math.abs(v) * 0.1, orange, write);
      g.flow(sum, end, orange, start + 3);
      g.flow(divisor, end, purple, start + 3);
      g.ball(end, 0.32, green, start + 3);
      g.text([5.4, 1.2, r * 2 - 1], fmt(m.answer[r]), green);
      m.q.forEach((q, j) => {
        const pos = [x(j) - 1.85, 1.5, r * 2 - 1];
        block(pos, m.matrix[r * 4 + j], write, r * 4 + j);
        g.flow(pos, sum, blue, start + 3, 0.7, Math.min(1.4, Math.abs(q)));
      });
    });
    g.text([-2, 2.95, 0], "矩阵 C′ × 查询", blue);
    return "上路累积值，下路累计键 · 相除再乘输出门得到绿球";
  }
  if (m.kind === "kda") {
    m.decay.forEach((v, j) => {
      const a = x(j) * 1.48;
      g.text([a, 3.25, -1.6], "α" + (j + 1) + " " + v.toFixed(4), purple);
      g.cube([a, 0.45, 0], [1.5, 0.1, 1.6], purple, start + 1, 0.55);
      for (let r = 0; r < 2; r++) {
        const i = 4 * r + j,
          b = [a + r - 0.5, 2, -1.7],
          c = [b[0], 0.6, 0],
          d = [b[0], -1.25, 1.65];
        block(b, m.old[i], start, undefined, 0.75);
        g.flow(b, c, purple, start + 1);
        g.flow(c, d, green, write);
        block(d, m.matrix[i], write, i, 0.8);
        const delta = [b[0], 0.45, 2.45];
        block(delta, m.write[i], write, undefined, 0.5);
        g.flow(delta, d, orange, write);
      }
    });
    return "四列各过一道紫色遗忘门 · 小块为残差写入，底部为新矩阵";
  }
  m.key.forEach((v, j) => {
    const k = [x(j), 2.65, -2.55];
    block(k, v, start);
    g.text([x(j), 3.4, -2.55], fmt(v), blue);
    m.error.forEach((e, r) => {
      const a = [-4.3, 0.45, r * 2 - 1],
        b = [x(j), 0.45, a[2]],
        c = [x(j), -1.75, a[2]];
      if (!j) {
        g.ball(a, 0.35, orange, start + 1);
        g.text([a[0], 1.25, a[2]], "误差 " + fmt(e), orange);
      }
      g.flow(a, b, orange, start + 1, 0.45);
      g.flow(k, b, blue, write);
      block(b, m.write[r * 4 + j], write, undefined, 0.6);
      g.flow(b, c, green, write);
      block(c, m.matrix[r * 4 + j], write, r * 4 + j);
    });
  });
  g.text([0, -2.95, 0], "S′ = " + fmt(m.decay[0]) + " S + βekᵀ", green);
  return "上方四个键分量与左侧两项误差交汇 · 中层写入，底层更新";
}
