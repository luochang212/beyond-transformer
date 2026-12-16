const terms = {
  jepa: '"LLM-JEPA" OR "VL-JEPA"',
  ssm: '"selective state space" OR Mamba',
  rnn: "RWKV OR xLSTM",
  linear: 'DeltaNet OR "linear attention"',
  ttt: '"test-time training" AND "language models"',

  diffusion: '"diffusion language models"',
};
export function track(r, short = false) {
  const params = new URLSearchParams({
    query: terms[r.id],
    searchtype: "all",
    order: "-submitted_date",
    size: "50",
  });
  return `<a class="track" target="_blank" rel="noopener" href="https://arxiv.org/search/?${params}">${short ? r.name : "在 arXiv 追踪" + r.name + "新论文"} ↗</a>`;
}
export function experiment(r, v) {
  let state = 0;
  const values = Array.from({ length: 9 }, (_, i) => {
    switch (r.id) {
      case "ssm":
        return Math.exp(-v * i);
      case "rnn":
        return v ** i;
      case "linear":
        return 1 - v * (i / 8) ** 2;
      case "ttt":
        return (state += i ? v * (Number(i <= 4) - state) : 0);
      case "jepa":
        return v * (1 - Math.cos((i * Math.PI) / 16));
      case "diffusion":
        return (1 - v) ** i;
    }
  });
  const axis = (i) =>
    r.id === "jepa"
      ? i * 11.25 + "°"
      : r.id === "linear"
        ? Number((i / 8).toFixed(3))
        : i;
  const label = (n) => (n === null ? "●" : Math.round(n * 100) + "%");
  const masks =
    r.id === "diffusion"
      ? values
          .map(
            (n, i) =>
              `<div class="masks">${i}　${Array.from("语言模型学习去噪", (c, j) => ([0, 4, 1, 7, 3, 6, 2, 5].indexOf(j) < 8 - Math.floor(n * 8) ? c : "□")).join(" ")}</div>`,
          )
          .join("")
      : "";
  return `<p>${r.metric} · ${r.id === "jepa" ? "夹角" : r.id === "linear" ? "键相似度" : "时间步"}</p><div class="bars">${values.map((n, i) => `<div style="height:${100 * Math.abs(n)}%"><b>${label(n)}</b><span>${axis(i)}</span></div>`).join("")}</div>${masks}`;
}
