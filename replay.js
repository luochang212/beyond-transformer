import sample from "./mamba-example.json" with { type: "json" };
export function replay(j = 0) {
  const frames = [];
  let state = [0];
  for (const [round, d] of sample.entries()) {
    const f = (name, values, formula, explain, after = state) => {
      frames.push({
        round,
        token: d.token,
        components: d.states,
        selectedComponent: j,
        name,
        values,
        formula,
        explain,
        before: state,
        after,
      });
      state = after;
    };
    f(
      "选择步长",
      [d.u, d.dt],
      "u, Δ",
      "局部特征和步长来自当前词元。16 个状态分量共享该通道的步长。",
    );
    f(
      "衰减旧状态",
      [d.decay[j] * state[0]],
      d.decay[j].toFixed(7) + " × " + state[0].toFixed(7),
      "紫色连线把上一位置的状态传到这里。不同分量的保留系数各不相同。",
    );
    f(
      "写入输入",
      [d.states[j]],
      "h′ = a h + (" + d.write[j].toFixed(7) + ")",
      "把本次写入与保留的旧值相加。点选其他方块可沿同一分量追踪。",
      [d.states[j]],
    );
    f(
      "投影读出",
      [d.gated],
      "g = (C · h + Du) SiLU(z)",
      "分量 " +
        j +
        " 的贡献为 " +
        d.C[j].toFixed(5) +
        " × " +
        d.states[j].toFixed(7) +
        " ≈ " +
        (d.C[j] * d.states[j]).toFixed(8) +
        "。16 项合计 " +
        d.read.toFixed(7) +
        "，再加直连项并门控。下方为该通道门控后的输出。",
    );
  }
  return {
    frames,
    label: "状态分量 " + j,
    scope: "Mamba-130M · 固定输入实测回放 · 第 12 层，通道 0，分量 " + j,
  };
}
