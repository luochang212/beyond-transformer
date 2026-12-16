import denoisers from "./denoiser.json" with { type: "json" };
import sample from "./mamba-example.json" with { type: "json" };
import j from "./jepa-weights.json" with { type: "json" };
import { visualFeatures } from "./jepa.js";
const col = (x) => x.map((v) => [v]);
const transpose = (x) => x[0].map((_, i) => x.map((r) => r[i]));
const split = (x, n) =>
  Array.from({ length: x.length / n }, (_, i) => x.slice(i * n, (i + 1) * n));
const times = (a, b) => a.map((v, i) => v * b[i]);
export function operations(id, alt, frames, index, p) {
  const steps = frames.filter((_, i) => i % 4 === 0),
    t = Math.floor(index / 4),
    f = steps[t],
    list = [];
  function op(names, a, b, operator = "×", expected) {
    const dot = operator === "×",
      width = dot ? b[0].length : a[0].length;
    const cells = a.flatMap((row, r) =>
      Array.from({ length: width }, (_, c) => {
        const terms = (dot ? row : [row[c]]).map((x, k) => {
          const y = dot ? b[k][c] : b[r][c];
          return {
            x,
            y,
            left: r * row.length + (dot ? k : c),
            right: dot ? k * width + c : r * width + c,
            value: operator === "+" ? x + y : x * y,
          };
        });
        const value = terms.reduce((s, z) => s + z.value, 0);
        if (
          !Number.isFinite(value) ||
          (expected && !(Math.abs(value - expected[r * width + c]) < 1e-5))
        )
          throw Error("数值不一致 " + names);
        return { terms, value, r, c };
      }),
    );
    list.push({
      names: names.split(" "),
      a,
      b,
      operator,
      cells,
      result: split(
        cells.map((c) => c.value),
        width,
      ),
    });
    return list.at(-1).result;
  }
  if (f.predictions) {
    const rows = f.predictions,
      field = (k) => rows.map((r) => r[k]);
    op(
      "Q Kᵀ 点积",
      field("q"),
      transpose(field("k")),
      "×",
      field("scores")
        .flat()
        .map((x) => x * Math.sqrt(12)),
    );
    op(
      "注意力 V 上下文",
      field("attention"),
      field("v"),
      "×",
      field("context").flat(),
    );
    const model = denoisers[Number(alt)];
    const linear = op(
      "隐藏层 词表权重ᵀ 线性项",
      field("hidden"),
      transpose(model.output),
    );
    op(
      "线性项 偏置 词分数",
      linear,
      rows.map(() => model["output.bias"]),
      "+",
    );
  } else if (f.ssd) {
    const data = steps.map((s) => s.ssd);
    const L = data.map((u, i) =>
      data.map((v, k) =>
        k > i ? 0 : data.slice(k + 1, i + 1).reduce((a, b) => a * b.a, 1),
      ),
    );
    const paired = op(
      "读出C 写入Bᵀ 方向匹配",
      data.map((u) => u.c),
      transpose(data.map((u) => u.b)),
    );
    const mask = op("方向匹配 因果衰减L SSD核", paired, L, "⊙");
    op(
      "SSD核 Δx 输出y",
      mask,
      col(data.map((u) => u.delta * u.x)),
      "×",
      data.map((u) => u.recurrent),
    );
  } else if (id === "ssm") {
    const data = f.components
      ? sample
      : steps.map((s, i) => {
          const [x, d] = s.values;
          return {
            states: frames[i * 4 + 2].after,
            decay: [Math.exp(-d), Math.exp(-2 * d)],
            write: [d * x, 0.5 * d * x],
            C: [1, -1],
          };
        });
    const field = (k) => data.map((d) => d[k]);
    const prev = data.map((d, i) =>
      i ? data[i - 1].states : d.states.map(() => 0),
    );
    const keep = op("旧状态 保留率 保留项", prev, field("decay"), "⊙");
    const state = op(
      "保留项 写入量 新状态",
      keep,
      field("write"),
      "+",
      field("states").flat(),
    );
    op("新状态 读出C 各项贡献", state, field("C"), "⊙");
  } else if (f.memory) {
    const m = f.memory,
      mat = (x) => split(x, 4);
    const kept = op(
      "旧矩阵 保留系数 保留项",
      mat(m.old),
      [m.decay, m.decay],
      "⊙",
      m.kept,
    );
    if (m.kind === "rwkv7")
      op("保留项 低秩修正 修正后", kept, mat(m.correction), "+", m.corrected);
    if (m.kind === "mlstm") op("累计键n′ 查询q 分母内积", [m.normal], col(m.q));
    if (m.kind === "gdn" || m.kind === "kda")
      op("保留项 键k 旧预测", kept, col(m.key), "×", m.oldRead);
    op("修正后 写入外积 新矩阵", mat(m.corrected), mat(m.write), "+", m.matrix);
    op("新矩阵 查询q 原始读数", mat(m.matrix), col(m.q), "×", m.raw);
  } else if (f.example) {
    const e = f.example;
    for (const [offset, len, width, name] of alt
      ? [
          [0, 64, 4, "W₁"],
          [80, 64, 16, "W₂"],
        ]
      : [[0, 16, 4, "W"]]) {
      const mat = (v) => split(v.slice(offset, offset + len), width);
      op(
        name + " 负步长×梯度 更新后" + name,
        mat(e.initial),
        mat(e.grad.map((x) => -e.eta * x)),
        "+",
        e.updated.slice(offset, offset + len),
      );
    }
    op("重建值 负目标 重建误差", [e.reconstruction], [e.v.map((x) => -x)], "+");
    op(
      "更新后W₁ 查询q 首层线性项",
      split(e.updated.slice(0, alt ? 64 : 16), 4),
      col(e.q),
    );
  } else if (f.jepa) {
    const m = f.jepa;
    if (alt) {
      const vs = steps.map(({ jepa: u }) =>
        visualFeatures(u.color, u.vertical, u.offset, u.seed),
      );
      for (const [i, key] of ["蓝", "橙"].entries())
        op(
          key + "通道 像素权重 加权像素",
          split(vs[t].pixels.slice(i * 36, i * 36 + 36), 6),
          split(j.visual[0][0].slice(i * 36, i * 36 + 36), 6),
          "⊙",
        );
      op(
        "隐藏层 投影W₂ᵀ 投影线性项",
        vs.map((v) => v.hidden),
        transpose(j.predict[0]),
      );
      const s = steps.map((r) => r.jepa.pred);
      op("各帧表征 表征转置 余弦相似度", s, transpose(s));
    } else {
      op("预测器P 描述x 归一化前", split(f.before, 3), col(m.input));
      op("读出W 预测s 词分数", j.read, col(m.before.pred));
      op("预测s 目标u 余弦相似度", [m.before.pred], col(m.goal), "×", [
        1 - m.before.distance,
      ]);
      op(
        "预测器P 更新量 更新后P",
        split(f.before, 3),
        split(
          m.before.next.flat().map((x, i) => x - f.before[i]),
          3,
        ),
        "+",
        m.before.next.flat(),
      );
    }
  } else {
    const old = steps.map((r) => r.before.slice(0, 2)),
      keys = steps.map((r) => r.values.slice(0, 2));
    const kept = op(
      "旧记忆 保留率 保留项",
      old,
      old.map(() => (id === "linear" ? [0.9, alt ? 0.5 : 0.9] : [p, p])),
      "⊙",
    );
    const next = steps.map((_, i) => frames[i * 4 + 2].after.slice(0, 2));
    op(
      "保留项 净修正 新记忆",
      kept,
      next.map((r, i) => r.map((v, k) => v - kept[i][k])),
      "+",
      next.flat(),
    );
    op("写入键 键转置 键相似度", keys, transpose(keys));
  }
  return list;
}
