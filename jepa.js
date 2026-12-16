import w from "./jepa-weights.json" with { type: "json" };
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const mat = (m, x) => m.map((r) => dot(r, x));
const unit = (x) => x.map((v) => v / Math.hypot(...x));
const linear = ([m, b], x) => mat(m, x).map((v, i) => v + b[i]);
const tokens = ["len", "sum", "max", "min"];
const descriptions = ["求长度", "求和", "求最大值", "求最小值"];
const answers = ["蓝色", "橙色", "横向", "纵向"];
const format = (x) => String(+x.toFixed(5));
const vec = (x) => x.map(format).join("　");
export function visualFeatures(c, v, o, q) {
  const pixels = Array.from({ length: 72 }, (_, i) => {
    const coord = v ? i % 6 : Math.floor((i % 36) / 6);
    return Number(Math.floor(i / 36) === c && coord >= o && coord < o + 2);
  });
  const hidden = linear(w.visual, [...pixels, 1 - q, q]).map(Math.tanh);
  return { pixels, hidden };
}
export function image(c, v, o, q) {
  return unit(linear(w.predict, visualFeatures(c, v, o, q).hidden));
}
function evaluate(matrix, input, goal, id, scale) {
  const z = mat(matrix, input),
    pred = unit(z);
  const logits = mat(w.read, pred).map(Math.exp),
    total = logits.reduce((a, b) => a + b);
  const probs = logits.map((x) => x / total);
  const lm = -Math.log(probs[id]),
    distance = 1 - dot(goal, pred);
  const loss = lm + scale * distance;
  const g = pred.map(
    (_, j) =>
      probs.reduce((s, p, k) => s + p * w.read[k][j], 0) -
      w.read[id][j] -
      scale * goal[j],
  );
  const grad = g.map((v, i) => (v - dot(g, pred) * pred[i]) / Math.hypot(...z));
  const next = matrix.map((r, i) =>
    r.map((a, j) => a - 0.075 * grad[i] * input[j]),
  );
  return { pred, probs, lm, distance, loss, next };
}
export function jepa(p, alt, seed) {
  const frames = [];
  let state = alt ? [0] : w.initial.flat(),
    last,
    shown;
  for (let round = 0; round < 4; round++) {
    let info;
    function step(name, values, formula, explain, after = state) {
      frames.push({
        name,
        values,
        formula,
        explain,
        before: state,
        after,
        round,
        jepa: info,
      });
      state = after;
    }
    if (alt) {
      const [color, vertical, offset] = [
        [0, 0, 1],
        [0, 0, 2],
        [1, 0, 2],
        [1, 1, 2],
      ][round];
      const pred = image(color, vertical, offset, seed);
      const similarity = last ? dot(last, pred) : 1;
      const variance = last ? Math.max(0, (1 - similarity) / 2) : 0;
      const decode = !last || variance > p;
      if (decode) {
        const logits = mat(w.read, pred);
        shown = answers[logits.indexOf(Math.max(...logits))];
      }
      const truth = answers[seed ? 2 + vertical : color];
      const calls = state[0] + Number(decode);
      info = {
        color,
        vertical,
        offset,
        pred,
        first: round === 0,
        similarity,
        variance,
        decode,
        truth,
        shown,
        calls,
        seed,
      };
      step(
        "读取像素",
        [color, vertical, offset],
        "6 × 6 × 2 + 2 → 16",
        "每个像素有蓝、橙两个通道。将 72 个数和问题的两位编码拼起来，送入隐藏层。",
      );
      step(
        "预测表征",
        pred,
        "s = normalize(W₂ tanh(W₁x + b₁) + b₂)",
        "模型将画面和问题压缩成三维单位向量。换个问题，同一张图也会得到不同的方向。",
      );
      step(
        "检测变化",
        [similarity, variance],
        "V = (1 − sᵀs前) / 2",
        round
          ? "比较相邻帧的预测方向。即使像素变化很大，当前问题的答案也可能保持不变。"
          : "首帧没有历史，方差记为零，直接解码。",
      );
      step(
        "选择解码",
        [decode ? "解码" : "跳过", shown],
        round ? "V > " + p + " ?" : "首帧直接解码",
        decode
          ? "用四个候选词的读出权重与预测向量做点积，显示得分最高的词。"
          : "本帧没有调用读出层，沿用上次答案。比较画面真值，检查是否漏掉变化。",
        [calls],
      );
      last = pred;
    } else {
      const id = seed % 4,
        paired = (id + Math.floor(seed / 4)) % 4;
      const input = w.text[id],
        goal = w.emb[paired],
        matrix = [state.slice(0, 3), state.slice(3, 6), state.slice(6)];
      const before = evaluate(matrix, input, goal, id, p);
      const after = evaluate(before.next, input, goal, id, p);
      info = { input, goal, id, paired, before, after };
      step(
        "选择配对",
        input,
        "描述 → x　代码 → u",
        "描述和函数词分别查表得到三维向量。错配只改变辅助目标，语言任务的正确词保持不变。",
      );
      step(
        "预测函数",
        before.probs,
        "s = Px / ‖Px‖　π = softmax(Ws)",
        "同一个单位向量既用于预测下一个函数词，也用于对齐代码表征。概率按 len、sum、max、min 排列。",
      );
      step(
        "联合损失",
        [before.lm, before.distance, before.loss],
        "L = −log π正确 + λ(1 − sᵀu)",
        "第一项惩罚正确词的低概率，第二项惩罚方向偏差。两者对共享矩阵 P 的梯度相加。",
      );
      step(
        "更新预测器",
        after.pred,
        "P′ = P − 0.075 ∇ₚL",
        "只更新 3 × 3 预测矩阵，随后在同一个样本上重新计算概率和距离。设 λ 为零时仍有语言损失的梯度。",
        before.next.flat(),
      );
    }
  }
  return {
    frames,
    scope: alt
      ? "VL-JEPA · 在合成条纹图上训练的微型网络，四词读出，双帧窗口。未加载原模型。"
      : "LLM-JEPA · 四个描述与函数词的查表编码，训练过的词向量与读出层，在线更新小型预测器。未加载原模型。",
  };
}
export function controls(alt) {
  const options = alt ? ["什么颜色？", "什么方向？"] : descriptions;
  return (
    "<label>" +
    (alt ? "画面问题" : "输入描述") +
    '<select class="viewInput">' +
    options
      .map((s, i) => '<option value="' + i + '">' + s + "</option>")
      .join("") +
    "</select></label>" +
    (alt
      ? ""
      : '<label>辅助目标<select class="pairMode"><option value="0">正确配对</option><option value="4">错配到下一词</option></select></label>')
  );
}
export function jepaView(m, phase) {
  let fields;
  if (m.shown) {
    fields = [
      [
        ["画面", answers[m.color] + " · " + answers[2 + m.vertical]],
        ["条纹起始" + (m.vertical ? "列" : "行"), m.offset + 1],
        ["问题", m.seed ? "什么方向？" : "什么颜色？"],
      ],
      [
        ["问题", m.seed ? "什么方向？" : "什么颜色？"],
        ["预测向量", vec(m.pred)],
        ["向量长度", format(Math.hypot(...m.pred))],
      ],
      [
        ["相邻帧余弦", m.first ? "首帧无历史" : format(m.similarity)],
        ["双帧方差", m.variance.toFixed(7)],
        ["决策", m.decode ? "解码" : "沿用上一帧"],
      ],
      [
        ["画面真值", m.truth],
        ["显示答案", m.shown + (m.truth === m.shown ? "　✓" : "　· 漏掉变化")],
        ["累计解码", m.calls + " 次"],
      ],
    ][phase];
  } else {
    const { before: b, after: a, id, paired } = m;
    fields = [
      [
        ["语言目标", descriptions[id] + " → " + tokens[id]],
        ["辅助目标", tokens[paired] + "(items)"],
        ["目标方向", vec(m.goal)],
      ],
      [
        ["预测方向", vec(b.pred)],
        ["len　sum　max　min", vec(b.probs)],
        ["正确词 " + tokens[id], format(b.probs[id] * 100) + "%"],
      ],
      [
        ["语言损失", format(b.lm)],
        ["余弦距离", format(b.distance)],
        ["总损失", format(b.loss)],
      ],
      [
        ["正确词概率", vec([b.probs[id], a.probs[id]])],
        ["余弦距离", vec([b.distance, a.distance])],
        ["总损失 · 更新前 → 后", vec([b.loss, a.loss])],
      ],
    ][phase];
  }
  return (
    '<section class="learnValues">' +
    fields
      .map(([l, v]) => "<small>" + l + "</small><div>" + v + "</div>")
      .join("") +
    "</section>"
  );
}
