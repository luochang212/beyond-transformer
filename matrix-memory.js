import heads from "./memory-weights.json" with { type: "json" };

const dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0);
const vec = (a) => a.map((v) => +v.toFixed(4)).join("　");
const fmt = (x) => String(+x.toFixed(4));
const product = (a, b) => a.flatMap((v) => b.map((w) => v * w));
const apply = (matrix, q) => [
  dot(matrix.slice(0, 4), q),
  dot(matrix.slice(4, 8), q),
];
const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const scale = (x, k) => x.map((v) => v * k);
const labels = {
  rwkv7: "RWKV-7 · WKV",
  mlstm: "xLSTM · mLSTM",
  gdn: "Gated DeltaNet",
  kda: "Kimi Linear · KDA",
};
export const kinds = { rnn: ["rwkv7", "mlstm"], linear: ["gdn", "kda"] };
export const defaults = () => ({
  names: [..."ABAC"],
  second: [-0.4, 0.9, 0.3, -0.7],
  lookup: "A",
});
export function recall(kind, xs, { names, second, lookup }) {
  const head = heads[kind];
  const rw = kind === "rwkv7",
    ml = kind === "mlstm";
  const frames = [],
    latest = { A: [0, 0], B: [0, 0], C: [0, 0] };
  let state = Array(ml ? 12 : 8).fill(0);
  const queryIndex = "ABC".indexOf(lookup);
  const q = head.query[queryIndex];
  names.forEach((name, round) => {
    const id = "ABC".indexOf(name);
    const key = head.key[id],
      value = [xs[round], second[round]];
    const decay = Array.from(
      { length: 4 },
      (_, i) => head.decay[id][i] ?? head.decay[id][0],
    );
    const old = state.slice(0, 8);
    const kept = old.map((x, i) => x * decay[i % 4]);
    const beta = head.write?.[id][0] ?? 1;
    const remove = head.remove?.[id];
    const oldRead = apply(rw ? old : kept, remove ?? key);
    const error = sub(value, oldRead);
    const correction = rw
      ? product(
          scale(oldRead, -1),
          remove.map((x, i) => x * head.rate[id][i]),
        )
      : Array(8).fill(0);
    const corrected = add(kept, correction);
    const write = product(scale(ml || rw ? value : error, beta), key);
    const matrix = add(corrected, write);
    const normal = ml
      ? add(scale(state.slice(8), decay[0]), scale(key, beta))
      : [];
    const next = matrix.concat(normal);
    const outGate = head.output?.[id] ?? [1, 1];
    const denominator = ml ? Math.max(1, Math.abs(dot(normal, q))) : 1;
    const raw = apply(matrix, q);
    const answer = raw.map((v, i) => (v * outGate[i]) / denominator);
    latest[name] = value;
    const target = latest[lookup];
    const memory = {
      kind,
      name,
      lookup,
      key,
      value,
      q,
      old,
      decay,
      kept,
      beta,
      oldRead,
      error,
      correction,
      corrected,
      write,
      matrix,
      normal,
      denominator,
      outGate,
      raw,
      answer,
      target,
    };
    function emit(title, values, formula, explain, after = state) {
      frames.push({
        name: title,
        values,
        formula,
        explain,
        round,
        before: state,
        after,
        memory,
      });
      state = after;
    }
    emit(
      "定位记录",
      key,
      "T" + (round + 1) + " · 写入 " + name + "，查询 " + lookup,
      "每个键对应一个四维写入方向。两个数分别写入矩阵的两行，读取时用查询向量加权求和。",
    );
    if (rw)
      emit(
        "低秩移除",
        corrected,
        "M = SD − (Sκ)(a ⊙ κ)ᵀ",
        "旧记忆一边逐列衰减，一边沿归一化方向 κ 读出并扣除旧关联。两项都用更新前的 S。",
      );
    else if (ml)
      emit(
        "归一化向量",
        normal,
        "n′ = fn + ik",
        "累计键和记忆矩阵共享遗忘门 f 与输入门 i。读取时，累计键决定分母。",
      );
    else
      emit(
        "预测误差",
        error,
        kind === "kda" ? "M = S diag(α) · e = v − Mk" : "M = αS · e = v − Mk",
        kind === "kda"
          ? "每一列先乘自己的保留系数。用衰减后的矩阵读取写入键，算出两项误差。"
          : "所有列使用同一保留系数。先按当前键检索，再从新值减去检索结果。",
      );
    emit(
      rw || ml ? "外积写入" : "残差写入",
      matrix,
      rw ? "S′ = M + vkᵀ" : ml ? "C′ = fC + ivkᵀ" : "S′ = M + βekᵀ",
      "点选矩阵中的一个格子，核对保留项与本次写入。第一行对应第一个数，第二行对应第二个数。",
      next,
    );
    emit(
      "查询 " + lookup,
      answer,
      ml ? "y = o ⊙ C′q / max(1, |n′ᵀq|)" : "y = S′q",
      "用同一个查询向量分别读取两行。目标是所查键最后写入的两个数。还没写过的键以零为目标。",
    );
  });
  return {
    frames,
    scope:
      labels[kind] +
      " · 在三键覆盖任务上训练的 2 × 4 记忆单元，未加载原始语言模型。",
  };
}
export function memoryView(frame, phase, cell) {
  const m = frame.memory;
  const rw = m.kind === "rwkv7",
    ml = m.kind === "mlstm";
  let entries;
  if (phase === 0)
    entries = [
      ["写入 " + m.name, m.value],
      ["写入键 k", m.key],
      ["查询 " + m.lookup + " · q", m.q],
    ];
  if (phase === 1)
    entries = rw
      ? [
          ["逐列保留", m.decay],
          ["移除方向上的读数", m.oldRead],
          ["低秩修正 · 第 1 行", m.correction.slice(0, 4)],
        ]
      : ml
        ? [
            ["遗忘门 f　输入门 i", [m.decay[0], m.beta]],
            ["累计键 n′", m.normal],
            ["读出分母", [m.denominator]],
          ]
        : [
            ["保留系数 α", m.kind === "kda" ? m.decay : [m.decay[0]]],
            ["预测 Mk", m.oldRead],
            ["误差 v − Mk", m.error],
          ];
  if (phase === 2)
    entries = [
      [
        "第 " +
          (1 + Math.floor(cell / 4)) +
          " 行 · 第 " +
          (1 + (cell % 4)) +
          " 列",
        fmt(m.corrected[cell]) +
          " + (" +
          fmt(m.write[cell]) +
          ") = " +
          fmt(m.matrix[cell]),
      ],
      ["写入后 · 第一行", m.matrix.slice(0, 4)],
      ["写入后 · 第二行", m.matrix.slice(4)],
    ];
  if (phase === 3)
    entries = [
      ["最近写入 " + m.lookup, m.target],
      ["模型读出", m.answer],
      ["绝对误差", sub(m.target, m.answer).map(Math.abs)],
    ];
  return (
    '<section class="learnValues">' +
    entries
      .map(
        ([label, v]) =>
          `<small>${label}</small><div>${typeof v === "string" ? v : vec(v)}</div>`,
      )
      .join("") +
    "</section>"
  );
}

export function matrixControls(settings) {
  const opts = (list, current) =>
    list
      .map((v) => `<option ${v === current ? "selected" : ""}>${v}</option>`)
      .join("");
  const letters = [..."ABC"],
    range = Array.from({ length: 21 }, (_, i) => (i - 10) / 10);
  return `<section class="memoryControls"><label>计算方式<select class="memoryMode"><option value="trained">训练后 · 2 × 4</option><option value="manual">手算 · 1 × 2</option></select></label>
 <label class="lookupLabel">查询键<select class="lookup">${opts(letters, settings.lookup)}</select></label></section>
 <section class="records"><div>键 ${settings.names.map((name, i) => `<select data-key="${i}" aria-label="T${i + 1} 写入键">${opts(letters, name)}</select>`).join("")}</div>
 <div>值₂ ${settings.second.map((v, i) => `<select data-second="${i}" aria-label="T${i + 1} 第二项">${opts(range, v)}</select>`).join("")}</div></section>`;
}
