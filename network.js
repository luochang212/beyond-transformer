import snapshot from "./mamba-network.json" with { type: "json" };
import { visualFeatures } from "./jepa.js";
import weights from "./denoiser.json" with { type: "json" };
const colors = ["#65dfff", "#ac95ff", "#ffba68", "#49edbd"];
const num = (x) => Number(x.toPrecision(5));
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export function networkGraph(id, alt, frames) {
  const steps = frames.filter((_, i) => i % 4 === 0);
  const nodes = [];
  function add(name, phase, x, y, values, parents = [], z = 0, cols) {
    const rows = steps.map((s, i) => [values(s, i)].flat(Infinity));
    if (rows.some((row) => row.some((v) => !Number.isFinite(v))))
      throw Error("无效张量 " + name);
    const node = { name, phase, pos: [x, y, z], rows, parents, cols };
    nodes.push(node);
    return node;
  }
  const f = steps[0];
  if (f.components) {
    let last;
    snapshot.layers.forEach((layer, i) => {
      const level = Math.floor(i / 9),
        col = i % 9;
      last = add(
        i ? "第 " + i + " 层" : "词嵌入",
        i < 12 ? 0 : i === 12 ? 1 : i < 25 ? 2 : 3,
        (level % 2 ? 4 - col : col - 4) * 1.33,
        2.92 - level * 2.92,
        (_, t) => layer[t],
        last ? [last] : [],
        (level - 1) * 0.7,
        4,
      );
      last.layer = i;
    });
    add(
      "词表 Top 3",
      3,
      4.6,
      -2.92,
      (_, t) => snapshot.tokens[t].predictions.map((pair) => pair[1]),
      [last],
      0.7,
      1,
    );
  } else if (f.ssd) {
    const x = add("Δx", 0, -5.25, 0, (s) => s.ssd.delta * s.ssd.x);
    const b = add("写入 B", 0, -4, 2, (s) => s.ssd.b);
    const w = add("ΔxB", 0, -3, 0, (s) => s.ssd.write, [x, b]);
    const c = add("读出 C", 1, -2.1, 3.1, (s) => s.ssd.c);
    const a = add("共享衰减", 1, -2, -2.45, (s) => s.ssd.a);
    const tri = add(
      "下三角贡献",
      1,
      -0.4,
      1.5,
      (s) => s.ssd.row,
      [w, a, c],
      -0.7,
    );
    const carry = add(
      "块边界状态",
      2,
      0.2,
      -2.15,
      (s) => s.ssd.carry,
      [w, a],
      0.6,
    );
    const local = add("块内", 2, 2.4, 1.6, (s) => s.ssd.local, [tri]);
    const history = add("跨块", 2, 2.45, -1.65, (s) => s.ssd.history, [
      carry,
      c,
      a,
    ]);
    add("分块输出", 3, 5, 0, (s) => s.ssd.blocked, [local, history]);
  } else if (f.memory) {
    const m = (key) => (s) => s.memory[key];
    const old = add("旧状态", 0, -5.12, 0.25, m("old"), [], 0, 4);
    const gate = add(
      id === "linear" && alt ? "逐列 α" : "保留门",
      0,
      -4.7,
      2.95,
      m("decay"),
    );
    const key = add("键 k", 0, -4.7, -2.7, m("key"));
    const keep = add("保留项", 1, -2.65, 1.8, m("kept"), [old, gate], 0, 4);
    const value = add("值 v", 0, -2.85, -3.15, m("value"));
    let update,
      base = keep,
      norm;
    if (id === "rnn" && !alt) {
      const read = add("旧读数", 1, -2.65, -0.62, m("oldRead"), [old]);
      const correction = add(
        "低秩修正",
        1,
        -0.6,
        -0.42,
        m("correction"),
        [read],
        0.35,
        4,
      );
      base = add(
        "移除后",
        2,
        -0.38,
        2.32,
        m("corrected"),
        [keep, correction],
        0,
        4,
      );
    } else if (id === "rnn") {
      norm = add("累计键 n′", 1, 0.2, 3, m("normal"), [key, gate], -0.85);
      add("输出门", 2, 3.25, -2.55, m("outGate"));
    } else {
      const pred = add("预测 Mk", 1, -2.15, -0.55, m("oldRead"), [keep, key]);
      update = add("残差 e", 1, -0.48, -1, m("error"), [value, pred]);
    }
    const write = add(
      "外积写入",
      2,
      0.2,
      -2.92,
      m("write"),
      [update || value, key],
      0.3,
      4,
    );
    const state = add(
      "新状态",
      2,
      1.45,
      0.42,
      m("matrix"),
      [base, write],
      0.25,
      4,
    );
    const q = add("查询 q", 3, 2.83, 2.9, m("q"));
    const raw = add("点积", 3, 3.3, 0.5, m("raw"), [q, state]);
    const denom =
      norm && add("分母", 3, 4.9, 2.45, m("denominator"), [q, norm]);
    add(
      "读出",
      3,
      5.15,
      -0.7,
      m("answer"),
      denom ? [raw, denom, nodes.find((n) => n.name === "输出门")] : [raw],
    );
  } else if (f.example) {
    const field = (k) => (s) => s.example[k];
    const input = add("输入", 0, -5.5, 0, field("x"));
    const key = add("键 k", 0, -4, 2.8, field("k"), [input]);
    const value = add("目标 v", 0, -4, 0, field("v"), [input]);
    const q = add("查询 q", 0, -4, -2.85, field("q"), [input]);
    const w = add(
      "初始参数",
      0,
      -2.55,
      1.55,
      field("initial"),
      [],
      0.4,
      alt ? 13 : 5,
    );
    const h = alt
      ? add("GELU", 1, -1.4, 3.25, field("hidden"), [w, key], -0.5, 4)
      : key;
    const rec = add("重建", 1, -0.68, 0.8, field("reconstruction"), [h, w]);
    const loss = add("内层损失", 1, -0.55, -1.35, field("loss"), [value, rec]);
    const grad = add(
      "反向梯度",
      2,
      1.36,
      2.45,
      field("grad"),
      [loss, w],
      -0.2,
      alt ? 13 : 5,
    );
    const updated = add(
      "更新参数",
      2,
      2.05,
      -0.3,
      field("updated"),
      [grad, w],
      0.25,
      alt ? 13 : 5,
    );
    const query = add("查询结果", 3, 3.55, -2.4, field("query"), [q, updated]);
    add("复述", 3, 5.25, 0.2, field("prediction"), [query]);
  } else if (f.predictions) {
    const field = (k) => (s) => s.predictions.map((r) => r[k]);
    const input = add("词＋位置", 0, -5.3, 0, field("features"), [], 0, 12);
    const qkv = ["q", "k", "v"].map((k, i) =>
      add(k.toUpperCase(), 0, -3.36, (1 - i) * 2.85, field(k), [input], 0, 12),
    );
    const att = add(
      "双向注意力",
      0,
      -1.45,
      1.6,
      field("attention"),
      qkv.slice(0, 2),
      -0.55,
      (s) => s.before.length,
    );
    const ctx = add(
      "加权 V",
      1,
      -1.1,
      -1.64,
      field("context"),
      [att, qkv[2]],
      0.35,
      12,
    );
    const hid = add(
      "隐藏层",
      1,
      0.96,
      -1.76,
      field("hidden"),
      [input, ctx],
      0,
      24,
    );
    const probs = add(
      "词表分布",
      1,
      1.35,
      1.6,
      field("probability"),
      [hid],
      0,
      weights[+alt].vocab.length - 1,
    );
    const rank = add(
      "置信度",
      2,
      3.56,
      1.88,
      (_, i) => frames[4 * i + 2].values,
      [probs],
    );
    const result = add(
      alt ? "块末检查" : "提交",
      3,
      4.65,
      -0.8,
      (s) => s.result.map((x) => weights[+alt].vocab.indexOf(x)),
      [rank, probs],
      0.3,
    );
    result.words = steps.map((s) => s.result);
  } else if (f.jepa && alt) {
    const features = steps.map(({ jepa: m }) =>
      visualFeatures(m.color, m.vertical, m.offset, m.seed),
    );
    const pixels = [0, 1].map((i) =>
      add(
        i ? "橙通道" : "蓝通道",
        0,
        -5,
        1.65 - i * 3.3,
        (_, t) => features[t].pixels.slice(36 * i, 36 * i + 36),
        [],
        0,
        6,
      ),
    );
    const q = add("问题", 0, -3.1, 3, (s) => [1 - s.jepa.seed, s.jepa.seed]);
    const h = add(
      "视觉＋问题",
      1,
      -2.7,
      0,
      (_, t) => features[t].hidden,
      [...pixels, q],
      0,
      4,
    );
    const pred = add("预测方向", 1, -0.6, 0.15, (s) => s.jepa.pred, [h]);
    const prev = add("上帧方向", 1, -0.6, -2.42, (_, t) =>
      t ? steps[t - 1].jepa.pred : [],
    );
    const variance = add("双帧方差", 2, 1.45, -1.1, (s) => s.jepa.variance, [
      prev,
      pred,
    ]);
    const decision = add("选择解码", 3, 3.3, 0.26, (s) => +s.jepa.decode, [
      variance,
    ]);
    const answer = add(
      "显示答案",
      3,
      5.05,
      1.7,
      (s) => ["蓝色", "橙色", "横向", "纵向"].indexOf(s.jepa.shown),
      [decision, pred],
    );
    answer.words = steps.map((s) => [s.jepa.shown]);
  } else if (f.jepa) {
    const text = add("描述 x", 0, -5, 1.8, (s) => s.jepa.input);
    const target = add("代码 u", 0, -4.9, -1.9, (s) => s.jepa.goal);
    const w = add("预测器 P", 0, -3.35, 0.45, (s) => s.before, [], 0, 3);
    const s = add("预测方向", 1, -1.56, 1.55, (r) => r.jepa.before.pred, [
      text,
      w,
    ]);
    const probs = add("词概率", 1, 0.2, 3, (r) => r.jepa.before.probs, [s]);
    const lm = add("交叉熵", 2, 1.95, 2, (r) => r.jepa.before.lm, [probs]);
    const cosine = add(
      "余弦距离",
      2,
      -0.48,
      -1.9,
      (r) => r.jepa.before.distance,
      [s, target],
    );
    const loss = add("联合损失", 2, 2.15, -0.9, (r) => r.jepa.before.loss, [
      cosine,
      lm,
    ]);
    const updated = add(
      "更新 P",
      3,
      4.62,
      0.4,
      (r) => r.jepa.before.next,
      [loss, w],
      0,
      3,
    );
    add("新概率", 3, 4.65, 2.86, (r) => r.jepa.after.probs, [updated, text]);
  } else {
    let parent = add("进入状态", 0, -5.4, 0, (s) => s.before);
    for (let i = 0; i < 4; i++)
      parent = add(
        frames[i].name,
        i,
        -3.24 + 2.62 * i,
        i % 2 ? -1.38 : 1.38,
        (_, t) => frames[t * 4 + i].values,
        [parent],
      );
  }
  return nodes;
}

export function networkScene(g, root, id, alt, frames, seek) {
  const nodes = networkGraph(id, alt, frames);
  const measured = !!frames[0].components;
  const count = frames.length / 4;
  const legend = root.querySelector(".sceneLegend");
  const byPhase = seq(4, (i) => nodes.filter((n) => n.phase === i));
  const depth = (t) => (t - (count - 1) / 2) * (measured ? 0.39 : 0.55);
  const at = (n, t) => [n.pos[0], n.pos[1], n.pos[2] + depth(t)];
  const bar = document.createElement("div");
  bar.className = "netProgress";
  root.append(bar);
  for (const n of nodes) {
    const [x, y, z] = n.pos;
    const max = Math.max(1e-8, ...n.rows.flat().map(Math.abs));
    const width = Math.max(
      ...n.rows.map((r, t) =>
        typeof n.cols === "function"
          ? n.cols(frames[t * 4])
          : n.cols || Math.ceil(Math.sqrt(r.length)),
      ),
    );
    const height = Math.ceil(Math.max(...n.rows.map((r) => r.length)) / width);
    const dx = Math.min(0.4, (measured ? 0.91 : 1.43) / width);
    const dy = Math.min(0.35, 1.35 / Math.max(1, height));
    n.planes = n.rows.map((r, t) => {
      const cols = typeof n.cols === "function" ? n.cols(frames[t * 4]) : width;
      const cells = r.map((v, k) => {
        const decoded =
          measured && n.layer === undefined
            ? snapshot.tokens[t].predictions[k][0]
            : n.words?.[t][k];
        const coord =
          n.layer !== undefined
            ? "通道 " + 48 * k + "–" + (48 * k + 47) + " RMS"
            : (decoded ??
              "[" + (1 + Math.floor(k / cols)) + "," + ((k % cols) + 1) + "]");
        return {
          select: () =>
            seek(
              t * 4 + n.phase,
              undefined,
              (byPhase[n.phase]
                .filter((node) => node.rows[t].length)
                .indexOf(n) +
                0.5) /
                byPhase[n.phase].filter((node) => node.rows[t].length).length,
            ),
          i: t * 4 + n.phase,
          pos: [
            x + ((k % cols) - (cols - 1) / 2) * dx,
            y +
              ((Math.ceil(r.length / cols) - 1) / 2 - Math.floor(k / cols)) *
                dy,
            z + depth(t),
          ],
          color: v < 0 ? "#ff678f" : colors[n.phase],
          strength: 0.2 + 0.66 * Math.sqrt(Math.abs(v) / max),
          tip:
            (frames[4 * t].token || "T" + (t + 1)) +
            " · " +
            n.name +
            " · " +
            coord +
            " = " +
            num(v),
        };
      });
      if (!cells.length) return;
      const mesh = g.cells(cells, [dx * 0.88, dy * 0.86, 0.105]);
      const wires = n.parents
        .filter((parent) => parent.rows[t].length)
        .map((parent) => g.wire(at(parent, t), at(n, t), colors[n.phase]));
      return { mesh, wires, cells };
    });
    g.text(
      [x, y + (dy * height) / 2 + 0.38, z],
      n.layer > 0 ? "L" + n.layer : n.name,
      colors[n.phase],
    );
  }
  let previous, lit;
  const detail = root.closest(".studio").querySelector(".detail");
  const info = document.createElement("section");
  info.className = "netInfo";
  detail.before(info);
  const follow = document.createElement("button");
  follow.className = "netFollow";
  follow.textContent = "跟随";
  follow.setAttribute("aria-pressed", "true");
  follow.onclick = (e) => {
    e.stopPropagation();
    follow.setAttribute(
      "aria-pressed",
      follow.getAttribute("aria-pressed") !== "true",
    );
  };
  root.append(follow);
  function manual() {
    follow.setAttribute("aria-pressed", "false");
  }
  let lastLine;
  let activeCenter;
  const summary = document.createElement("section");
  summary.className = "layerSummary";
  if (measured) info.after(summary);
  function layerChart(t, active) {
    if (summary.dataset.token !== String(t)) {
      summary.dataset.token = t;
      const values = snapshot.layers
        .slice(1)
        .map((l) => Math.hypot(...l[t]) / 4);
      const max = Math.max(...values);
      summary.innerHTML = `<small>残差流 RMS · 点击定位层</small><div class="layerBars"></div><div class="layerTicks"><span>L1</span><span>L12</span><span>L24</span></div><small>下一词 · 最终分布前三名</small>`;
      values.forEach((v, i) => {
        const b = document.createElement("button");
        b.title = "L" + (i + 1) + " · " + num(v);
        b.setAttribute("aria-label", b.title);
        b.style.setProperty("--level", (100 * v) / max + "%");
        b.onclick = (e) => {
          e.stopPropagation();
          nodes[i + 1].planes[t].cells[0].select();
        };
        summary.querySelector(".layerBars").append(b);
      });
      for (const [word, prob] of snapshot.tokens[t].predictions) {
        const line = document.createElement("div");
        line.className = "topWord";
        const label = document.createElement("b");
        label.textContent = word.trim();
        const meter = document.createElement("meter");
        meter.value = prob;
        line.append(label, meter, (prob * 100).toFixed(2) + "%");
        summary.append(line);
      }
    }
    summary
      .querySelectorAll("button")
      .forEach((button, i) =>
        button.setAttribute("aria-pressed", active.layer === i + 1),
      );
  }

  function update(index, progress) {
    const t = Math.floor(index / 4),
      phase = index % 4;
    const batch = byPhase[phase].filter((n) => n.rows[t].length),
      cursor = Math.min(batch.length - 0.00001, progress * batch.length);
    const active = batch[Math.floor(cursor)],
      u = cursor % 1;
    if (previous !== index) {
      for (const n of nodes)
        n.planes.forEach((plane, r) => {
          if (!plane) return;
          const on = r === t;
          const mat = plane.mesh.material;
          mat.transparent = true;
          mat.depthWrite = on;
          mat.opacity = on ? 1 : 0.13;
          plane.mesh.renderOrder = on ? 2 : 0;
          for (const wire of plane.wires) wire.visible(on);
        });
      previous = index;
    }
    for (const n of nodes) {
      const plane = n.planes[t];
      if (!plane) continue;
      const hot = n === active;
      const done =
        n.phase < phase ||
        (n.phase === phase && nodes.indexOf(n) < nodes.indexOf(active));
      plane.mesh.material.color.setScalar(hot ? 1.55 : done ? 0.97 : 0.48);
      plane.mesh.material.emissive.set(hot ? colors[phase] : "#000000");
      plane.mesh.material.emissiveIntensity = hot
        ? 0.18 + 0.16 * Math.sin(Math.PI * u)
        : 0;
      for (const wire of plane.wires) wire.pulse(hot, u);
    }
    const plane = active.planes[t];
    const glowing = plane?.cells[Math.floor(u * plane.cells.length)];
    if (lit !== glowing) {
      lit?.paint();
      glowing?.paint("#fff7d7");
      lit = glowing;
    }
    const token = frames[t * 4].token || "T" + (t + 1);
    const best = measured ? snapshot.tokens[t].predictions[0] : null;
    const caption = measured
      ? "24 层实测 · " +
        token +
        " → " +
        best[0].trim() +
        " " +
        (best[1] * 100).toFixed(1) +
        "%"
      : "教学网络 · " + token;
    const line =
      caption +
      "　/　" +
      active.name +
      "　" +
      (Math.floor(cursor) + 1) +
      " / " +
      batch.length;
    if (lastLine !== line) {
      lastLine = line;
      if (measured) layerChart(t, active);
      legend.textContent = line;
      const vector = active.rows[t];
      info.innerHTML = "<small></small><b></b><code></code>";
      info.children[0].textContent = measured
        ? "Mamba-130M · 固定输入实测"
        : "当前节点 · " + token;
      info.children[1].textContent =
        active.name + "  /  " + vector.length + " 项";
      info.children[2].textContent =
        measured && best && phase === 3
          ? snapshot.tokens[t].predictions
              .map(
                ([word, prob]) =>
                  word.trim() + " " + (prob * 100).toFixed(2) + "%",
              )
              .join("　")
          : vector.slice(0, 4).map(num).join("　") +
            (vector.length > 4 ? " …" : "");
    }
    activeCenter = at(active, t);
    bar.style.transform = "scaleX(" + (index + progress) / frames.length + ")";
  }
  return {
    update,
    manual,
    center() {
      return follow.getAttribute("aria-pressed") === "true"
        ? activeCenter
        : null;
    },
    destroy() {
      summary.remove();
      bar.remove();
      info.remove();
      follow.remove();
    },
  };
}
