import katex from "katex";
import source from "./mamba.py?raw";
import "./probe.css";

const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const pretty = (x) =>
  x === 0
    ? "0"
    : Math.abs(x) < 1e-4 || Math.abs(x) >= 1e5
      ? x.toExponential(4)
      : String(Number(x.toPrecision(6)));
const tokenName = (t) =>
  escape(
    t.span.replaceAll(" ", "␣").replaceAll("\n", "↵").replaceAll("\t", "⇥") ||
      t.piece,
  );
const sourceLines = source.split("\n");
const steps = [
  [
    "归一化",
    String.raw`n=w\odot r/\sqrt{\mathrm{mean}(r^2)+\epsilon}`,
    "norm = block",
    343,
    "首层输入为词嵌入，之后为上一层的残差输出。对每个位置的 768 维向量做 RMSNorm。",
  ],
  [
    "双路投影",
    String.raw`[x,z]=W_{in}n`,
    "x, z =",
    242,
    "768 维投影到 3072 维，对半切成内容 x 和门控 z。投影混合全部残差维度。",
  ],
  [
    "因果卷积",
    String.raw`u_t=\mathrm{SiLU}(b+\sum_{i=0}^{3}k_i x_{t-3+i})`,
    "conv = m.",
    274,
    "每个内部通道独立卷积。窗口覆盖当前及前三个 Token，左侧缺失位置补零。",
    2,
  ],
  [
    "选择参数",
    String.raw`[q,B,C]=W_x u,\quad \Delta=\mathrm{softplus}(W_{dt}q+b_{dt})`,
    "low, B, C",
    280,
    "从全部 1536 个通道生成 48 维步长特征和两个 16 维向量。B、C 在通道间共享，Δ 逐通道变化。",
    2,
  ],
  [
    "离散化",
    String.raw`A=-e^{A_{\log}},\quad a=e^{\Delta A},\quad w=\Delta Bu`,
    "A = -torch",
    289,
    "A 来自学习到的参数。逐分量计算保留系数 a 和写入量 w，这里使用实际实现的 ΔB 近似。",
    3,
  ],
  [
    "状态更新",
    String.raw`h_{t,c,j}=a_{t,c,j}h_{t-1,c,j}+w_{t,c,j}`,
    "h = decay",
    304,
    "读入同层、同通道上一位置的状态。首个位置的状态从零开始。点击上方状态格可以切换分量 j。",
  ],
  [
    "读出与门控",
    String.raw`g=(\sum_{j=0}^{15}h_jC_j+Du)\,\mathrm{SiLU}(z)`,
    "reads.append",
    305,
    "将 16 个分量按 C 做加权求和，加入直连分支，再乘以第二步的门值。",
    4,
  ],
  [
    "残差输出",
    String.raw`r^{\prime}=r+W_{out}g`,
    "update = m.",
    315,
    "全部 1536 个门控输出共同投影回 768 维并与原输入相加。第 24 层后还有最终归一化与词表投影。",
    2,
  ],
];
function formula(d, t, j, i) {
  const [name, tex, match, ref, description, count = 1] = steps[i];
  const start = sourceLines.findIndex((l) => l.trim().startsWith(match));
  const snippet = sourceLines
    .slice(start, start + count)
    .map((l, k) => String(start + k + 1).padStart(3) + "  " + l.trim())
    .join("\n");
  const prev = d.states[t - 1]?.[j] ?? 0;
  const fmt = pretty;
  const vals = [
    `r = ${fmt(d.residual[t])} → n = ${fmt(d.norm[t])}`,
    `x = ${fmt(d.x[t])}　z = ${fmt(d.z[t])}`,
    `x 窗口 = [${d.kernel.map((_, i) => fmt(d.x[t - 3 + i] ?? 0)).join(", ")}]\nk = [${d.kernel.map(fmt).join(", ")}]　b = ${fmt(d.bias)}\n卷积 = ${fmt(d.conv[t])} → u = ${fmt(d.u[t])}`,
    `Δ = ${fmt(d.dt[t])}　Bⱼ = ${fmt(d.B[t][j])}　Cⱼ = ${fmt(d.C[t][j])}`,
    `A = ${fmt(d.A[j])}　a = ${fmt(d.decay[t][j])}\nw = ${fmt(d.dt[t])} × ${fmt(d.B[t][j])} × ${fmt(d.u[t])} ≈ ${fmt(d.write[t][j])}`,
    `${fmt(d.decay[t][j])} × ${fmt(prev)} + (${fmt(d.write[t][j])}) ≈ ${fmt(d.states[t][j])}`,
    `h·C = ${fmt(d.read[t])}　D = ${fmt(d.D)}　Du = ${fmt(d.skip[t])}\ng = (${fmt(d.read[t])} + ${fmt(d.skip[t])}) × SiLU(${fmt(d.z[t])}) ≈ ${fmt(d.gated[t])}`,
    `${fmt(d.residual[t])} + (${fmt(d.update[t])}) ≈ ${fmt(d.output[t])}`,
  ];
  return `<h3>${i + 1}　${name}</h3><p>${description}</p><div class="equation">${katex.renderToString(tex)}</div><pre class="values">${vals[i]}</pre><div class="pRow"><b>本机执行源码 · mamba.py</b><a target="_blank" rel="noopener" href="https://github.com/huggingface/transformers/blob/v4.49.0/src/transformers/models/mamba/modeling_mamba.py#L${ref}">对照 Transformers ↗</a></div><pre class="python">${escape(snippet)}</pre>`;
}
export function probe(el) {
  const $ = (s) => el.querySelector(s);
  let data,
    text,
    layer = 0,
    channel = 0,
    feature = 0,
    t = 0,
    j = 0,
    i = 5,
    timer,
    controller;
  el.innerHTML = `<div class="pRow"><h2>真实激活实验室</h2><a href="https://huggingface.co/state-spaces/mamba-130m-hf" target="_blank" rel="noopener">Mamba-130M ↗</a></div>
 <p>本机 CPU · FP32 · 24 层 · 最多 64 个 Token</p>
 <form class="runModel"><textarea rows="2" maxlength="2048" aria-label="输入文本">The capital of France is Paris. The capital of Italy is</textarea><button>运行推理 →</button></form>
 <div class="status" role="status">首次运行需要加载权重。文本仅在本机处理。</div>
 <div class="probeResults" hidden><section class="pRow"><h3>层输出 RMS</h3><select aria-label="色阶" class="scale"><option value="all">全局色阶</option><option value="row">层内对比</option></select><div class="pControls"><button data-move="-1">‹ 上一个</button><button data-play>播放 Token</button><button data-move="1">下一个 ›</button></div></section>
 <div class="heatScroll"><div class="heat"></div></div><div class="pRow"><span class="legend"></span><small>点击格子选择层和 Token · 越深表示 RMS 越大</small></div>
 <div class="position"></div>
 <div class="pRow indexes"><label>层 L <select aria-label="层">${Array.from({ length: 24 }, (_, k) => `<option value="${k}">${k + 1}</option>`).join("")}</select></label><label>内部通道 c <input type="number" min="0" max="1535" required value="0"></label><label>残差维度 d <input type="number" min="0" max="767" required value="0"></label><button data-peak>定位最强通道</button></div>
 <details class="channels"><summary>展开 1,536 个内部通道 · 按状态 RMS 选取</summary><p>每行 64 个通道，按索引从左到右排列。点击格子跳转，键盘可用方向键移动后按回车选中。</p><div class="channelScroll"><canvas tabindex="0" aria-label="当前层和位置的内部通道强度" width="1024" height="384"></canvas></div><div class="hoverInfo"></div></details>
 <div class="pRow"><h3>SSM 状态 · 16 个分量</h3><span class="stateScale"></span></div>
 <div class="stateScroll"><div class="stateTable"></div></div>
 <div class="pRow"><b class="readout"></b><span class="verified"></span></div>
 <div class="pStages">${steps.map(([name], k) => `<button data-stage="${k}">${k + 1} ${name}</button>`).join("")}</div><div class="derivation"></div>
 <details><summary>如何解读这些数值？</summary><p>上图是每层残差输出在 768 维上的均方根，全局色阶使用 log(1 + RMS) 着色。层内对比按当前行的最小值和最大值线性拉伸，不宜跨层比较颜色。下图是选中通道的真实递推状态，色深按本层、本通道所有位置的最大绝对值归一化。幅度不代表重要性。</p><p>序号从 1 开始，通道、维度和分量索引从 0 开始。字节级分词可能将一个汉字拆成多个 Token，悬停查看原始片段与 ID。下一词预测取自完整模型在所选位置的输出，与选中层无关。</p><p>逐层重放使用 Transformers 的真实层输入与权重，检查整层全部位置和维度的输出。数值展示保留 6 位有效数字，最大绝对误差按未舍入值计算。最近一次推理结果缓存在本机进程内存中。</p></details></div>`;
  const [channelInput, featureInput] = el.querySelectorAll(".indexes input");
  function stop() {
    clearInterval(timer);
    timer = null;
    $("[data-play]").textContent = "播放 Token";
  }
  function matrix() {
    const max = Math.max(...data.grid.flat());
    const relative = $(".scale").value === "row";
    const ranges = data.grid.map((row) => [Math.min(...row), Math.max(...row)]);
    function shade(x, l) {
      const [min, peak] = ranges[l];
      const intensity = relative
        ? (x - min) / (peak - min || 1)
        : Math.log1p(x) / Math.log1p(max);
      return 5 + 94 * intensity;
    }
    $(".heat").style.gridTemplateColumns =
      `34px repeat(${data.tokens.length},minmax(36px,1fr))`;
    $(".heat").innerHTML =
      "<span>L ↘</span>" +
      data.tokens
        .map(
          (v, k) =>
            `<button data-token="${k}" title="${escape(v.piece).replaceAll('"', "&quot;")} · ID ${v.id}">${tokenName(v)}</button>`,
        )
        .join("") +
      data.grid
        .map(
          (row, l) =>
            `<button data-layer="${l}">${l + 1}</button>` +
            row
              .map(
                (x, k) =>
                  `<button data-layer="${l}" data-token="${k}" title="L${l + 1} · T${k + 1} · RMS ${pretty(x)}" aria-label="第 ${l + 1} 层 第 ${k + 1} 个 Token" style="--int:${shade(x, l)}%"></button>`,
              )
              .join(""),
        )
        .join("");
    $(".legend").textContent = relative
      ? "每层最小值 ░ ▒ ▓ 每层最大值"
      : "0   ░ ▒ ▓   " + pretty(max);
  }
  $(".scale").onchange = () => {
    matrix();
    update();
  };
  const canvas = $("canvas");
  let cursor = 0;
  function paint(idx) {
    cursor = idx;
    const values = data.stateRms[t],
      max = Math.max(...values);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 1024, 384);
    values.forEach((v, k) => {
      ctx.fillStyle =
        "rgba(202,78,22," + (0.08 + 0.92 * Math.sqrt(v / (max || 1))) + ")";
      ctx.fillRect((k % 64) * 16, Math.floor(k / 64) * 16, 15, 15);
    });
    ctx.lineWidth = 2;
    ctx.strokeRect((idx % 64) * 16 + 1, Math.floor(idx / 64) * 16 + 1, 13, 13);
    $(".hoverInfo").textContent =
      "通道 " + idx + " · 状态 RMS " + pretty(values[idx]);
  }
  function locate(e) {
    const rect = canvas.getBoundingClientRect();
    return (
      Math.min(
        23,
        Math.max(0, Math.floor(((e.clientY - rect.top) * 24) / rect.height)),
      ) *
        64 +
      Math.min(
        63,
        Math.max(0, Math.floor(((e.clientX - rect.left) * 64) / rect.width)),
      )
    );
  }
  canvas.onpointermove = (e) => paint(locate(e));
  canvas.onpointerleave = () => paint(channel);
  canvas.onclick = (e) => load(text, layer, locate(e), feature, t);
  canvas.onkeydown = (e) => {
    if (e.key === "Enter") return load(text, layer, cursor, feature, t);
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -64, ArrowDown: 64 }[
      e.key
    ];
    if (step) {
      e.preventDefault();
      paint(Math.min(1535, Math.max(0, cursor + step)));
    }
  };
  $(".channels").ontoggle = () => {
    if (data && $(".channels").open) paint(channel);
  };
  function update() {
    if ($(".channels").open) paint(channel);

    const v = data.tokens[t];
    el.querySelectorAll(".heat .sel").forEach((b) => b.classList.remove("sel"));
    const cell = $(`.heat [data-layer="${layer}"][data-token="${t}"]`);
    cell.classList.add("sel");
    const head = $(`.heat button:not([data-layer])[data-token="${t}"]`);
    head.classList.add("sel");
    const sc = $(".heatScroll");
    if (
      head.offsetLeft - sc.scrollLeft < 34 ||
      head.offsetLeft + head.offsetWidth > sc.scrollLeft + sc.clientWidth
    )
      sc.scrollLeft = head.offsetLeft - sc.clientWidth / 2;
    $('[data-move="-1"]').disabled = t === 0;
    $('[data-move="1"]').disabled = t === data.tokens.length - 1;
    $("[data-play]").disabled = data.tokens.length === 1;
    $(".position").innerHTML =
      `<b>L${layer + 1} · T${t + 1} / ${data.tokens.length}　${tokenName(v)}</b>　ID ${v.id} · ${escape(v.piece)}　RMS ${pretty(data.grid[layer][t])}<p>下一词 Top 3　${v.predictions.map(([word, prob]) => `<code>${escape(JSON.stringify(word))} ${pretty(prob * 100)}%</code>`).join("　")}</p>`;
    const states = data.states,
      max = Math.max(...states.flat().map(Math.abs));
    $(".stateScale").textContent = "蓝 − / 橙 +　峰值 " + pretty(max);
    $(".stateTable").innerHTML = [
      ["分量 j", null],
      ["前一位置", states[t - 1] || Array(16).fill(0)],
      ["当前状态", states[t]],
    ]
      .map(
        ([label, row]) =>
          `<span>${label}</span>` +
          states[t]
            .map(
              (_, k) =>
                `<button data-j="${k}" aria-pressed="${k === j}" title="${row ? row[k] : k}" style="--sign:${row?.[k] < 0 ? "#357ab8" : "#eb6730"};--int:${row ? (80 * Math.abs(row[k])) / (max || 1) : 0}%">${row ? Number(row[k].toPrecision(2)) : k}</button>`,
            )
            .join(""),
      )
      .join("");
    const stateScroll = $(".stateScroll");
    const selected = $(".stateTable [aria-pressed=true]");
    if (
      selected.offsetLeft - stateScroll.scrollLeft < 72 ||
      selected.offsetLeft + selected.offsetWidth >
        stateScroll.scrollLeft + stateScroll.clientWidth
    )
      stateScroll.scrollLeft =
        selected.offsetLeft - stateScroll.clientWidth / 2;
    $(".readout").textContent =
      `c = ${channel} · j = ${j}　h = ${pretty(states[t][j])}　变化量 ${pretty(states[t][j] - (states[t - 1]?.[j] || 0))}`;
    $(".verified").textContent =
      "✓ 整层校验通过 · 最大绝对误差 " + pretty(data.error);
    el.querySelectorAll("[data-stage]").forEach((b, k) =>
      b.setAttribute("aria-pressed", i === k),
    );
    $(".derivation").innerHTML = formula(data, t, j, i);
  }
  async function load(input, l, c, d, pos) {
    stop();
    controller?.abort();
    const request = (controller = new AbortController());
    $(".status").textContent = "正在本机计算并校验第 " + (l + 1) + " 层…";
    $(".probeResults").inert = true;
    try {
      const res = await fetch("/api/mamba", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: input, layer: l, channel: c, feature: d }),
        signal: request.signal,
      });
      if (
        !res.ok ||
        !res.headers.get("content-type")?.includes("application/json")
      )
        throw Error("未连接本机推理服务，请使用 npm run dev 打开。");
      const result = await res.json();
      if (result.errorMessage) throw Error(result.errorMessage);
      if (request.signal.aborted) return;
      data = result;
      text = input;
      layer = l;
      channel = c;
      feature = d;
      t = pos ?? Math.min(1, data.tokens.length - 1);
      $(".probeResults").hidden = false;
      $(".status").textContent =
        "已计算 " +
        data.tokens.length +
        " 个 Token · 选择下方格子追踪一次状态更新。";
      matrix();
      update();
    } catch (err) {
      if (!request.signal.aborted)
        $(".status").textContent =
          err.message +
          ($(".probeResults").hidden ? "" : " 下方保留上次成功结果。");
    } finally {
      if (!request.signal.aborted) {
        $(".probeResults").inert = false;
        $(".indexes select").value = layer;
        channelInput.value = channel;
        featureInput.value = feature;
      }
    }
  }
  $("form").onsubmit = (e) => {
    e.preventDefault();
    load($("textarea").value, layer, channel, feature);
  };
  $("textarea").oninput = () => {
    stop();
    controller?.abort();
    $(".probeResults").inert = false;
    $(".status").textContent = "文本已编辑，请重新运行推理。";
    $(".probeResults").hidden = true;
  };
  $(".indexes").onchange = () => {
    if (!channelInput.checkValidity() || !featureInput.checkValidity()) {
      channelInput.reportValidity();
      featureInput.reportValidity();
      return;
    }
    load(
      text,
      +$(".indexes select").value,
      +channelInput.value,
      +featureInput.value,
      t,
    );
  };
  $(".probeResults").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const a = b.dataset;
    if ("play" in a) {
      if (timer) return stop();
      if (t === data.tokens.length - 1) {
        t = 0;
        update();
      }
      b.textContent = "暂停";
      timer = setInterval(() => {
        t++;
        update();
        if (t === data.tokens.length - 1) stop();
      }, 1200);
      return;
    }
    stop();
    if ("peak" in a) {
      const v = data.stateRms[t];
      return load(text, layer, v.indexOf(Math.max(...v)), feature, t);
    }
    const pos = "token" in a ? +a.token : t;
    if ("layer" in a && +a.layer !== layer)
      return load(text, +a.layer, channel, feature, pos);
    t = pos + Number(a.move || 0);
    if ("stage" in a) i = +a.stage;
    if ("j" in a) {
      j = +a.j;
      if (![3, 4, 5].includes(i)) i = 5;
    }
    update();
  };
  return () => {
    controller?.abort();
    stop();
  };
}
