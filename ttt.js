import networks from "./ttt-weights.json" with { type: "json" };

const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length;
const sq = (x) => dot(x, x);
const norm = (x) => Math.sqrt(sq(x));
const subtract = (x, y) => x.map((v, i) => v - y[i]);
const fmt = (x) => String(+x.toFixed(4));
const affine = (x, w, b) => w.map((r, i) => dot(r, x) + b[i]);
const outer = (x, d) => [...d.flatMap((v) => x.map((t) => v * t)), ...d];
const c = Math.sqrt(2 / Math.PI);
const tanhPart = (x) => Math.tanh(c * (x + 0.044715 * x ** 3));
const gelu = (x) => 0.5 * x * (1 + tanhPart(x));
function slope(x) {
  const t = tanhPart(x);
  return 0.5 * (1 + t + x * (1 - t * t) * c * (1 + 3 * 0.044715 * x * x));
}
function layer(x, weights, width, offset = 0) {
  const end = offset + x.length * width;
  return Array.from({ length: width }, (_, i) => {
    const j = offset + i * x.length;
    return dot(x, weights.slice(j, j + x.length)) + weights[end + i];
  });
}
function forward(x, w, model, mlp) {
  const z = layer(x, w, mlp ? 16 : 4);
  const h = mlp ? z.map(gelu) : x;
  const raw = mlp ? layer(h, w, 4, 80) : z;
  const center = mean(raw);
  const centered = raw.map((v) => v - center);
  const std = Math.sqrt(sq(centered) / 4 + 1e-5);
  const standardized = centered.map((v) => v / std);
  const output = x.map(
    (v, i) =>
      v + standardized[i] * model["norm.weight"][i] + model["norm.bias"][i],
  );
  return { z, h, std, standardized, output };
}
function backward(x, w, model, mlp, f, error) {
  const d = error.map((v, i) => v * model["norm.weight"][i]);
  const avg = mean(d),
    cross = dot(d, f.standardized) / 4;
  const dz = d.map((v, i) => (v - avg - cross * f.standardized[i]) / f.std);
  if (!mlp) return outer(x, dz);
  const first = f.z.map(
    (v, j) => slope(v) * dz.reduce((s, t, i) => s + t * w[80 + 16 * i + j], 0),
  );
  return [...outer(x, first), ...outer(f.h, dz)];
}

export function learn(xs, rates, mlp) {
  const model = networks[Number(mlp)];
  const names = mlp ? ["first", "last"] : ["first"];
  let w = names.flatMap((n) => [
    ...model[n + ".weight"].flat(),
    ...model[n + ".bias"],
  ]);
  const frames = [];
  xs.forEach((x, round) => {
    const eta = Array.isArray(rates) ? rates[round] : rates;
    const views = affine([x], model["views.weight"], model["views.bias"]);
    const k = views.slice(0, 4),
      v = views.slice(4, 8),
      q = views.slice(8);
    const f = forward(k, w, model, mlp);
    const error = subtract(f.output, v);
    const loss = sq(error) / 2;
    const grad = backward(k, w, model, mlp, f, error);
    const updated = w.map((a, i) => a - eta * grad[i]);
    const base = w;
    const lossAt = (rate, second = rate) =>
      sq(
        subtract(
          forward(
            k,
            base.map(
              (a, i) => a - (i < (mlp ? 80 : 16) ? rate : second) * grad[i],
            ),
            model,
            mlp,
          ).output,
          v,
        ),
      ) / 2;
    const trained = forward(k, updated, model, mlp);
    const afterLoss = sq(subtract(trained.output, v)) / 2;
    const query = forward(q, updated, model, mlp);
    const prediction = affine(
      query.output,
      model["readout.weight"],
      model["readout.bias"],
    )[0];
    const target = xs[round - 1] ?? 0;
    const example = {
      x,
      k,
      v,
      q,
      grad,
      updated,
      initial: w,
      eta,
      loss,
      afterLoss,
      prediction,
      target,
      hidden: f.h,
      trained,
      queryHidden: query.h,
      reconstruction: f.output,
      query: query.output,
      lossAt,
    };
    function emit(name, values, formula, explain, before, after = before) {
      frames.push({
        round,
        name,
        values,
        formula,
        explain,
        before,
        after,
        example,
      });
    }
    emit(
      "生成视图",
      k,
      "x = " + x + " → k, v, q",
      "同一个数字经三组投影得到键、目标和查询。学习器先用键重建目标，查询暂时留到最后。",
      w,
    );
    emit(
      "重建误差",
      error,
      "ℓ = ½ ‖f(k) − v‖² = " + fmt(loss),
      mlp
        ? "误差穿过归一化、第二层和 GELU，再回到第一层。两层的梯度都在更新前计算。"
        : "从输出误差反传过归一化。把得到的四个导数与键做外积，得到 4 × 4 的权重梯度。",
      w,
    );
    emit(
      "更新权重",
      [norm(grad), eta * norm(grad)],
      "W′ = W − " + eta + " ∇ℓ",
      "本步只更新学习器的 " +
        w.length +
        " 个参数。投影、归一化和输出层在读序列时保持固定。",
      w,
      updated,
    );
    emit(
      "查询记忆",
      [prediction],
      "ŷ = readout(f(q; W′))",
      round
        ? "用更新后的权重处理查询。对照上一个输入，判断模型保留了多少历史信息。"
        : "第一个位置没有前文，约定复述目标为 0。从 T2 开始，目标就是前一项。",
      updated,
    );
    w = updated;
  });
  return {
    frames,
    label: "学习器",
    scope:
      (mlp ? "TTT-MLP · 4 → 16 → 4，GELU" : "TTT-Linear · 4 → 4") +
      " · 在数字复述任务上训练的小型单头网络，按位置逐项更新，学习率可调。",
  };
}

export function parameterName(mlp, i) {
  if (mlp && i >= 80)
    return i >= 144
      ? "b₂[" + (i - 144) + "]"
      : "W₂[" + Math.floor((i - 80) / 16) + "," + ((i - 80) % 16) + "]";
  const n = mlp ? 64 : 16;
  return i >= n
    ? "b₁[" + (i - n) + "]"
    : "W₁[" + Math.floor(i / 4) + "," + (i % 4) + "]";
}
export function learnerView(frame, step, mlp, i) {
  const e = frame.example;
  const entries = [
    [
      ["键 k", e.k],
      ["目标 v", e.v],
      ["查询 q", e.q],
    ],
    [
      ["重建 f(k)", e.reconstruction],
      ["目标 v", e.v],
      ["差值", frame.values],
    ],
    [
      [
        parameterName(mlp, i) + " · 旧值 − 步长 × 梯度",
        fmt(e.initial[i]) + " − " + e.eta + " × (" + fmt(e.grad[i]) + ")",
      ],
      ["更新后", e.updated[i]],
      ["重建损失", fmt(e.loss) + " → " + fmt(e.afterLoss)],
    ],
    [
      ["前一项", e.target],
      ["复述结果", e.prediction],
      ["绝对误差", Math.abs(e.prediction - e.target)],
    ],
  ][step];
  return (
    '<section class="learnValues">' +
    entries
      .map(
        ([key, val]) =>
          `<small>${key}</small><div>${Array.isArray(val) ? val.map(fmt).join("　") : typeof val === "number" ? fmt(val) : val}</div>`,
      )
      .join("") +
    "</section>"
  );
}
