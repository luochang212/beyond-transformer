import { jepa } from "./jepa.js";
import { ssd } from "./ssd.js";
import { learn } from "./ttt.js";
import { denoise, contexts } from "./denoiser.js";
const f = (x) => String(+x.toFixed(3));
const vec = (a) => "[" + a.map(f).join(", ") + "]";
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export const inputs = Object.freeze([1, 0.2, -0.5, 0.8]);
export const variants = {
  jepa: ["LLM-JEPA", "VL-JEPA"],
  ssm: ["Mamba", "Mamba-2"],
  rnn: ["RWKV-7", "xLSTM · mLSTM"],
  linear: ["Gated DeltaNet", "Kimi Linear · KDA"],
  ttt: ["TTT-Linear", "TTT-MLP"],

  diffusion: ["LLaDA", "iLLaDA"],
};
export const parameters = {
  jepa: ["辅助权重 λ", 0.5, 1],
  ssm: ["步长倍率", 1, 2],
  rnn: ["保留率", 0.8, 1],
  linear: ["键相似度", 0.6, 1],
  ttt: ["学习率 η", 0.1, 0.2],

  diffusion: ["每轮填入", 2, 3],
};
export function trace(id, p, alt = false, xs = inputs, seed = 0) {
  if (id === "ssm" && alt) return ssd(xs, p, seed || 2);
  if (id === "ttt") return learn(xs, p, alt);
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
  if (id === "jepa") return jepa(p, alt, seed);
  if (id === "diffusion") {
    scope =
      (alt
        ? "iLLaDA · 每块三个位置，整块解码后检查结束符"
        : "LLaDA · 固定六个位置，低置信度位置继续遮盖") +
      " · 本地训练的 12 维单头双向网络，使用小规模语料，未使用原模型权重。";
    label = "序列";
    state = [...contexts[Number(alt)][seed]];
    while (state.includes("□")) {
      const predictions = denoise(state, alt);
      const scores = predictions.map((row, i) =>
        state[i] === "□" ? row.choices[0].p : 0,
      );
      const words = predictions.map((row) => row.choices[0].word);
      const order = scores
        .map((_, i) => i)
        .filter((i) => scores[i])
        .sort((a, b) => scores[b] - scores[a])
        .slice(0, p);
      step(
        alt ? "当前块" : "双向上下文",
        state,
        "A = softmax(QKᵀ / √12)",
        "每个位置都可以关注左右两侧。下方选一个空位，查看它在本轮给每个位置的注意力权重。",
      );
      step(
        "并行预测",
        words.map((w, i) => (scores[i] ? w : "·")),
        "p(词元 | 当前序列)",
        "把注意力汇总结果与当前位置向量拼接，经隐藏层和 softmax 得到每个字的概率。· 表示已确定。",
      );
      step(
        "置信度排序",
        scores,
        "选中位置 " + order.map((i) => i + 1).join("、"),
        "按置信度从高到低选取空位，已确定位置的分数置零。",
      );
      const next = state.map((w, i) => (order.includes(i) ? words[i] : w));
      const expand =
        alt && next.length < 6 && !next.includes("□") && !next.includes("终");
      if (expand) next.push("□", "□", "□");
      step(
        alt ? "检查块边界" : "更新序列",
        next,
        expand
          ? "追加 3 个空位"
          : next.includes("终") && !next.includes("□")
            ? "整块完成 · 停止"
            : alt && !next.includes("□")
              ? "已到长度上限"
              : "剩余掩码 = " + next.filter((w) => w === "□").length,
        alt
          ? "终代表结束符。完成整块后，有结束符就停止，否则追加下一块，最多两块。"
          : "提交本轮得分最高的位置，其余位置留给下一轮重新预测。",
        next,
      );
      for (const frame of frames.slice(-4)) {
        frame.predictions = predictions;
        frame.result = next;
      }
      round++;
    }
  } else {
    state = {
      ssm: [0, 0],
      rnn: alt ? [0, 0, 0, 0] : [0, 0],
      linear: [0, 0],
    }[id];
    for (const x of xs) {
      const [a, b, c, d] = state;
      switch (id) {
        case "ssm": {
          scope = "Mamba · 两个对角通道，示例投影生成步长，省略外层卷积与门控";
          label = "状态 h";
          const delta = p * (x > 0.5 ? 1 : 0.2),
            decay = [Math.exp(-delta), Math.exp(-2 * delta)],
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
            "两个通道的衰减速率分别是 1 和 2。第二个通道更快遗忘。",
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
      }
      round++;
    }
  }
  return { frames, scope, label };
}
