const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const sum = (a) => a.reduce((s, x) => s + x, 0);
const fmt = (x) => String(+x.toFixed(5));
const vector = (a) => a.map(fmt).join("　");
export function ssd(xs, multiplier, size = 2) {
  const steps = xs.map((x) => {
    const delta = multiplier * (x > 0.5 ? 1 : 0.2);
    return {
      x,
      delta,
      a: Math.exp(-delta),
      b: [1, x],
      c: [1, -x],
      write: [delta * x, delta * x * x],
    };
  });
  const fade = (start, end) =>
    steps.slice(start, end).reduce((v, u) => v * u.a, 1);
  let state = [0, 0],
    carry = [0, 0];
  const frames = [];
  for (let start = 0; start < xs.length; start += size) {
    const end = Math.min(start + size, xs.length);
    for (let t = start; t < end; t++) {
      const u = steps[t],
        before = state;
      state = before.map((v, i) => u.a * v + u.write[i]);
      const recurrent = dot(state, u.c);
      const row = steps
        .slice(0, t + 1)
        .map((v, j) => dot(u.c, v.b) * fade(j + 1, t + 1) * v.delta * v.x);
      const dense = sum(row);
      const local = sum(
        steps
          .slice(start, t + 1)
          .map((v, j) => dot(u.c, v.write) * fade(start + j + 1, t + 1)),
      );
      const history = dot(u.c, carry) * fade(start, t + 1);
      const blocked = local + history;
      const data = {
        ...u,
        start,
        size,
        row,
        recurrent,
        dense,
        local,
        history,
        blocked,
        carry,
      };
      function emit(name, values, formula, explain, updated) {
        frames.push({
          round: t,
          ssd: data,
          name,
          values,
          formula,
          explain,
          before: updated ? state : before,
          after: state,
        });
      }
      emit(
        "逐步递推",
        state,
        "h′ = ah + ΔxB",
        "同一头的两个分量共用保留率 a。先衰减，再沿 B 写入。最后用 C 与新状态做点积。",
      );
      emit(
        "展开整行",
        row,
        "y = Σ (CᵀBⱼ) ∏a · Δⱼxⱼ",
        "从每次写入开始，只乘它之后的保留率。每根柱是对当前输出的贡献，负值会抵消正值。",
        true,
      );
      emit(
        "跨块传递",
        [history, local],
        "y = Cᵀh边界 · ∏a + 块内贡献",
        "紫色部分只需上一个块末尾的两项状态。当前块独立算出青色部分，再把两项相加。",
        true,
      );
      emit(
        "核对输出",
        [recurrent, dense, blocked],
        "y递推 = y矩阵 = y分块",
        "调节步长或改动任一输入。三条路径分别计算，显示到小数点后五位。",
        true,
      );
    }
    carry = carry.map(
      (v, i) =>
        v * fade(start, end) +
        sum(
          steps
            .slice(start, end)
            .map((u, j) => u.write[i] * fade(start + j + 1, end)),
        ),
    );
  }
  return {
    frames,
    label: "状态 h",
    scope:
      "Mamba-2 · 单头 SSD 核心，B = [1, x]，C = [1, −x]，A = −1。用示例投影代替训练参数，省略卷积和输出门。",
  };
}
export function ssdView(frame, phase) {
  const m = frame.ssd;
  const fields = [
    [
      ["步长 Δ　保留率 a", [m.delta, m.a]],
      ["写入前 → 写入后", vector(frame.before) + " → " + vector(frame.after)],
      ["读出 Cᵀh", [m.recurrent]],
    ],
    [
      ["读出向量 C", m.c],
      ["各次写入贡献", m.row],
      ["合计", [m.dense]],
    ],
    [
      ["块首之前的状态", m.carry],
      ["历史　＋　块内", [m.history, m.local]],
      ["分块输出", [m.blocked]],
    ],
    [
      ["逐步递推", [m.recurrent]],
      ["矩阵乘法", [m.dense]],
      ["分块计算", [m.blocked]],
    ],
  ][phase];
  return (
    '<section class="learnValues">' +
    fields
      .map(
        ([l, v]) =>
          "<small>" +
          l +
          "</small><div>" +
          (typeof v === "string" ? v : vector(v)) +
          "</div>",
      )
      .join("") +
    "</section>"
  );
}
