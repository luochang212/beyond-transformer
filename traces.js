const f = (x) => String(+x.toFixed(3));
const vec = (a) => "[" + a.map(f).join(", ") + "]";
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const xs = [1, 0.2, -0.5, 0.8];
export const variants = {
  jepa: ["LLM-JEPA"],
  ssm: ["Mamba", "Mamba-2"],
  rnn: ["RWKV-7", "xLSTM · mLSTM"],
  linear: ["Gated DeltaNet", "Kimi Linear · KDA"],
  ttt: ["TTT-Linear", "TTT-MLP"],

  diffusion: ["LLaDA / iLLaDA"],
};
export const parameters = {
  jepa: ["辅助权重 λ", 0.5, 1],
  ssm: ["步长倍率", 1, 2],
  rnn: ["保留率", 0.8, 1],
  linear: ["键相似度", 0.6, 1],
  ttt: ["学习率", 0.5, 1],

  diffusion: ["每轮填入", 1, 3],
};
export function trace(id, p, alt = false) {
  const frames = [];
  let state = [],
    round = 0;
  function step(name, values, formula, explain, next = state) {
    frames.push({
      name,
      values,
      formula,
      explain,
      before: state,
      after: next,
      round,
    });
    state = next;
  }
  let scope, label;
  if (id === "jepa") {
    scope =
      "LLM-JEPA · 固定编码器，训练一个预测方向。角度以弧度表示，示例语言损失固定为 1。";
    label = "预测方向 θ";
    state = [Math.PI / 2];
    for (round = 0; round < 4; round++) {
      const a = state[0],
        loss = 1 - Math.cos(a),
        next = a - 0.5 * p * Math.sin(a);
      step(
        "配对编码",
        [0, 1, 1, 0],
        "描述 → [0, 1] · 代码 → [1, 0]",
        "把同一个任务的文字描述与代码配成一对。前两格表示描述，后两格表示目标代码。",
      );
      step(
        "预测表示",
        [Math.cos(a), Math.sin(a)],
        "P(E(x)) = [cos θ, sin θ]",
        "用单位向量模拟预测器输出。目标方向固定在横轴正向。",
      );
      step(
        "联合损失",
        [loss, 1 + p * loss],
        "L = 1 + λ(1 − cos θ)",
        "第一格为余弦距离，第二格为总损失。表征越接近，辅助惩罚越小。",
      );
      step(
        "更新预测器",
        [next],
        "θ′ = θ − 0.5λ sin θ",
        "仅更新预测角度，学习率为 0.5。将 λ 设为零可观察停用辅助目标时的变化。",
        [next],
      );
    }
  } else if (id === "diffusion") {
    scope = "共享的掩码去噪机制 · 候选词和置信度为预设值，采用固定数量解锁策略";
    label = "序列";
    state = ["□", "□", "□", "□", "□", "□"];
    const words = [..."模型学习语言"];
    while (state.includes("□")) {
      const scores = [0.87, 0.78, 0.68, 0.73, 0.83, 0.95].map((s, i) =>
        state[i] === "□" ? Math.min(0.99, s + 0.01 * round) : 0,
      );
      const order = scores
        .map((_, i) => i)
        .filter((i) => scores[i])
        .sort((a, b) => scores[b] - scores[a])
        .slice(0, p);
      step(
        "双向上下文",
        state,
        "□ = MASK",
        "所有空位同时查看当前序列中已知的左右文。",
      );
      step(
        "并行预测",
        words.map((w, i) => (scores[i] ? w : "·")),
        "p(词元 | 当前序列)",
        "每个空位产生一个候选。这里用预设候选代替神经网络输出，· 表示已确定。",
      );
      step(
        "置信度排序",
        scores,
        "选中位置 " + order.map((i) => i + 1).join("、"),
        "按置信度从高到低选取空位，已确定位置的分数置零。",
      );
      const next = state.map((w, i) => (order.includes(i) ? words[i] : w));
      step(
        "更新序列",
        next,
        "剩余掩码 = " + next.filter((w) => w === "□").length,
        "仅保留选中位置，其余空位下一轮重新预测。",
        next,
      );
      round++;
    }
  } else {
    state = {
      ssm: [0, 0],
      rnn: alt ? [0, 0, 0, 0] : [0, 0],
      linear: [0, 0],
      ttt: alt ? [0.5, 1] : [0.5],
    }[id];
    for (const x of xs) {
      const [a, b, c, d] = state;
      switch (id) {
        case "ssm": {
          scope = alt
            ? "Mamba-2 · 单头共享衰减，逐步展开 SSD 递推，省略分块并行"
            : "Mamba · 两个对角通道，示例投影生成步长，省略外层卷积与门控";
          label = "状态 h";
          const delta = p * (x > 0.5 ? 1 : 0.2),
            decay = [Math.exp(-delta), Math.exp(-(alt ? 1 : 2) * delta)],
            keep = state.map((v, i) => v * decay[i]),
            h = keep.map((v, i) => v + delta * x * [1, 0.5][i]);
          step(
            "选择步长",
            [x, delta],
            `x = ${x} → Δ = ${f(delta)}`,
            "输入大于 0.5 时取完整步长，否则只取五分之一。用这个示例规则代替学习到的投影。",
          );
          step(
            "衰减旧状态",
            keep,
            `exp(ΔA) = ${vec(decay)}`,
            alt
              ? "同一头内两个分量共享衰减。这里只计算旧状态的贡献。"
              : "两个通道的衰减速率分别是 1 和 2。第二个通道更快遗忘。",
          );
          step(
            "写入输入",
            h,
            `${vec(keep)} + Δx × [1, 0.5]`,
            "使用简化的输入离散化 ΔB。新状态将传递给下一个位置。",
            h,
          );
          step(
            "投影读出",
            [h[0] - h[1]],
            "y = h₁ − h₂",
            "读出向量 C = [1, −1] 将两路状态合并为一个输出。",
          );
          break;
        }
        case "rnn":
        case "linear": {
          const k = round % 2 ? [p, Math.sqrt(1 - p * p)] : [1, 0];
          const key = id === "linear" ? k : round % 2 ? [0.6, 0.8] : [1, 0];
          const old = [a, b],
            pred = dot(old, key);
          step(
            "键与值",
            [...key, x],
            `k = ${vec(key)} · v = ${x}`,
            "交替写入两个单位键。前两格是键的分量，最后一格是要存入的值。",
          );
          if (id === "rnn" && alt) {
            label = "C₁ C₂ n₁ n₂";
            scope =
              "xLSTM 的 mLSTM 单行记忆 · 输入门和输出门取 1，省略数值稳定化";
            const mem = old.map((z, i) => p * z + x * key[i]),
              n = [p * c + key[0], p * d + key[1]];
            step(
              "矩阵写入",
              mem,
              "C′ = fC + vkᵀ",
              "旧矩阵乘以保留率，再加值与键的外积。这里仅展示一行。",
            );
            step(
              "更新归一项",
              n,
              "n′ = fn + k",
              "用同一遗忘门累计键，记录写入规模。",
              [...mem, ...n],
            );
            step(
              "归一化读出",
              [mem[0] / Math.max(1, Math.abs(n[0]))],
              "y = C′q / max(1, |n′ᵀq|)",
              "用 q = [1, 0] 检索第一列，分母至少为 1。",
            );
          } else {
            label = "矩阵 S 的一行";
            let next;
            if (id === "rnn") {
              scope =
                "RWKV-7 · 展开广义 Delta 更新，取 D = fI、a = −0.3k、b = k，省略通道混合";
              const z = old.map((v, i) => p * v - 0.3 * pred * key[i]);
              step(
                "低秩修正",
                z,
                `fS − 0.3 × ${f(pred)} kᵀ`,
                "先沿键方向读出旧值 Sk，用低秩项修正衰减后的记忆。",
              );
              next = z.map((v, i) => v + x * key[i]);
              step(
                "外积写入",
                next,
                `${vec(z)} + ${x} kᵀ`,
                "新值沿键方向写入。第二个键与第一个键不正交，会改变第一列。",
                next,
              );
            } else {
              scope = alt
                ? "Kimi Linear 的 KDA · 两个键维度独立衰减，省略 MLA 层"
                : "Gated DeltaNet · 单行矩阵和标量遗忘门，写入率 β = 0.8";
              const m = [0.9 * a, (alt ? 0.5 : 0.9) * b],
                err = x - dot(m, key);
              step(
                "读取旧值",
                [dot(m, key), err],
                `M = ${vec(m)} · e = v − Mk`,
                (alt ? "按列乘以 0.9 和 0.5。" : "统一乘以 0.9。") +
                  "第一格是预测，第二格是残差。",
              );
              next = m.map((v, i) => v + 0.8 * err * key[i]);
              step(
                "残差写入",
                next,
                `M + 0.8 × ${f(err)} kᵀ`,
                "仅沿当前键方向修改记忆。将相似度调到 0，观察第二个键还能否覆盖第一列。",
                next,
              );
            }
            step(
              "查询第一列",
              [next[0]],
              "y = S′ [1, 0]ᵀ",
              "始终查询第一个键。在第二步观察新写入对旧答案的影响。",
            );
          }
          break;
        }
        case "ttt": {
          scope = alt
            ? "两层标量 MLP · tanh 激活，单样本梯度下降，无偏置"
            : "标量线性学习器 · 单样本梯度下降，固定输入键为 1";
          label = alt ? "权重 w₁ w₂" : "权重 w";
          const h = Math.tanh(a),
            y = alt ? b * h : a,
            e = y - x,
            g = alt ? [e * b * (1 - h * h), e * h] : [e],
            w = state.map((z, i) => z - p * g[i]);
          step(
            "前向预测",
            [y, x],
            alt ? "ŷ = w₂ tanh(w₁)" : "ŷ = w × 1",
            "第一格是学习器的预测，第二格是当前自监督目标。",
          );
          step(
            "反向传播",
            g,
            `L = ½(ŷ − x)² = ${f((e * e) / 2)}`,
            alt
              ? "链式法则得到两个梯度，分别为误差乘 w₂(1−tanh²(w₁)) 和误差乘 tanh(w₁)。"
              : "损失对权重的梯度为预测减去目标。负梯度会让权重增大。",
          );
          step(
            "梯度更新",
            w,
            `W′ = W − ${p} × ${vec(g)}`,
            "只更新这段上下文中的学习器。将学习率设为 0 可冻结记忆。",
            w,
          );
          step(
            "重新查询",
            [alt ? w[1] * Math.tanh(w[0]) : w[0]],
            "y = f(1; W′)",
            "用相同的输入再次查询，与本轮第一次预测比较。",
          );
          break;
        }
      }
      round++;
    }
  }
  return { frames, scope, label };
}
