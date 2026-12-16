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
