import weights from "./denoiser.json" with { type: "json" };

export const contexts = [
  ["□□□□□□", "□□□□文本", "机器□□□□", "□□学习□□", "□□□□模型"],
  ["□□□", "好□□", "语言□", "机器□", "模型□"],
];
const dot = (a, b) => a.reduce((v, x, i) => v + x * b[i], 0);
function project(x, matrix, bias) {
  return matrix.map((row, i) => dot(x, row) + (bias?.[i] ?? 0));
}
function softmax(logits) {
  const peak = Math.max(...logits);
  const exp = logits.map((x) => Math.exp(x - peak));
  const sum = exp.reduce((s, x) => s + x, 0);
  return exp.map((x) => x / sum);
}
export function denoise(state, block) {
  const w = weights[Number(block)];
  const features = state.map((token, i) =>
    w.token[w.vocab.indexOf(token)].map((x, j) => x + w.position[i][j]),
  );
  const width = features[0].length;
  const vectors = features.map((x) => project(x, w.qkv));
  const keys = vectors.map((row) => row.slice(width, 2 * width));
  return vectors.map((v, i) => {
    const q = v.slice(0, width);
    const scores = keys.map((k) => dot(q, k) / Math.sqrt(width));
    const attention = softmax(scores);
    const context = q.map((_, j) =>
      attention.reduce((s, a, k) => s + a * vectors[k][2 * width + j], 0),
    );
    const hidden = project(
      [...features[i], ...context],
      w.hidden,
      w["hidden.bias"],
    ).map(Math.tanh);
    const probability = softmax(project(hidden, w.output, w["output.bias"]));
    const choices = probability
      .map((p, j) => ({ p, word: w.vocab[j + 1] }))
      .sort((a, b) => b.p - a.p);
    return {
      attention,
      probability,
      choices,
      scores,
      features: features[i],
      q,
      k: keys[i],
      v: v.slice(2 * width),
      context,
      hidden,
      vocab: w.vocab,
    };
  });
}

export function pct(p) {
  if (p > 0 && p < 0.001) return "＜0.1%";
  if (p > 0.999 && p < 1) return "＞99.9%";
  return (p * 100).toFixed(1) + "%";
}

export function predictionView(frame, focus, phase) {
  const row = frame.predictions[focus];
  const positions = frame.before
    .map(
      (v, i) =>
        `<button data-position="${i}" aria-label="位置 ${i + 1}" aria-pressed="${i === focus}" ${v === "□" ? "" : "disabled"}>${v === "□" ? i + 1 : v}</button>`,
    )
    .join("");
  const attention = row.attention
    .map(
      (p, j) =>
        `<span title="位置 ${j + 1}"><i style="height:${100 * p}%"></i><b>${pct(p)}</b></span>`,
    )
    .join("");
  const choices = row.choices
    .slice(0, 3)
    .map(
      ({ word, p }) =>
        `<div><b>${word}</b><span><i style="width:${100 * p}%"></i></span>${pct(p)}</div>`,
    )
    .join("");
  return `<section class="predictions"><small>本轮空位</small><section class="positions">${positions}</section>
 <small>位置 ${focus + 1} · ${phase === 0 ? "对各位置的注意力" : "概率最高的三个字"}</small>
 ${phase === 0 ? `<section class="weights">${attention}</section>` : `<section class="ranked">${choices}</section>`}
 <small>本轮提交后　${frame.result.join("")}</small></section>`;
}
