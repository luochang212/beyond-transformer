import { representation } from "./representation";
import { ssd } from "./ssd";
import { inputs } from "./traces";
import katex from "katex";
const notes = [
  {
    id: "ssd-chunks",
    title: "切开序列，记忆会断吗？",
    topic: "状态空间",
    summary:
      "把四次写入分成两块，亲手切断块间传递，找出 Mamba-2 在边界处保存的两个数。",
    keys: "mamba-2 ssd 分块 递推 并行",
    render: chunks,
  },
  {
    id: "representation",
    title: "矩阵的表达力够吗？",
    topic: "表示与计算",
    summary:
      "从异或到向量符号记忆，改变维数和记录条数，测量一次查询能找回多少信息。",
    keys: "表示 硬件 向量符号 vsa hdc xor matmul",
    render: representation,
  },
];
export const isNote = (id) => id === "notes" || notes.some((n) => n.id === id);
export function searchNotes(q) {
  return notes
    .filter((n) =>
      ["研究笔记", n.title, n.topic, n.summary, n.keys]
        .join(" ")
        .toLowerCase()
        .includes(q),
    )
    .map((n) => `<a href="#${n.id}">${n.title}<span>研究笔记</span></a>`)
    .join("");
}
function illustration(id) {
  const cells = Array.from({ length: 64 }, (_, i) => {
    const x = i % 8,
      y = Math.floor(i / 8),
      block = id === "ssd-chunks";
    const fill = block
      ? x > y
        ? "#e4e4de"
        : x < 4 && y >= 4
          ? "#9284cc"
          : "#148577"
      : (i * 31) % 53 < 22
        ? "#ec672d"
        : "#242524";
    return `<rect x="${x * 12}" y="${y * 12}" rx="2" width="10" height="10" fill="${fill}" opacity="${block ? 1 - (y - x) * 0.038 : 0.3 + ((i * 17) % 7) * 0.11}"/>`;
  });
  return (
    '<svg aria-hidden="true" viewBox="0 0 94 94">' + cells.join("") + "</svg>"
  );
}
export function notebook(el, id) {
  const index = notes.findIndex((n) => n.id === id);
  if (index < 0) {
    el.innerHTML = `<small class="label rise">RESEARCH NOTES</small><h1 class="rise" style="--d:.07s">研究笔记</h1><p class="rise" style="--d:.14s">用公式和实验检验直觉。</p><div class="noteList">${notes.map((n) => `<a href="#${n.id}">${illustration(n.id)}<div><small>${n.topic}</small><h2>${n.title}</h2><p>${n.summary}</p></div><span aria-hidden="true">↗</span></a>`).join("")}</div>`;
    return;
  }
  const n = notes[index],
    next = notes[(index + 1) % notes.length];
  el.innerHTML = `<div class="lesson fieldnote"><a class="back" href="#notes">← 全部研究笔记</a><div class="lead"><div><small class="label rise">RESEARCH NOTE　/　${n.topic}</small><h1 class="rise" style="--d:.07s">${n.title}</h1></div></div><div class="reader"><div class="noteBody"></div><a class="next" href="#${next.id}">下一篇　${next.title} →</a></div></div>`;
  n.render(el.querySelector(".noteBody"));
}
function chunks(el) {
  const math = (s) =>
    '<div class="math">' +
    katex.renderToString(s, { displayMode: true }) +
    "</div>";
  el.innerHTML = `<p class="thesis">把四个输入分给两台机器。第一台只看 T1 和 T2，第二台只看 T3 和 T4。第二台怎样才能算出和从头读一遍完全相同的结果？</p>
 <h2>01　先算出要交接的两个数</h2>
 <p>沿用 <a href="#mamba-2">Mamba-2 三维实验</a> 的单头设定。初始状态为零，每次写入一个二维向量 w，保留率 a 同时缩放旧状态的两个分量。把第三步展开，就能直接读出块边界的位置。</p>
 ${math(String.raw`h_3=a_3\underbrace{(a_2 w_1+w_2)}_{h_2}+w_3`)}
 <p>默认输入为 [1, 0.2, −0.5, 0.8]。第一次写入 [1, 1]，第二次保留约 81.87%，再写入 [0.04, 0.008]。于是第一台机器只需交出 h₂ ≈ [0.85873, 0.82673]。第二台可以先独立计算自己的写入，等 h₂ 到达再补上历史贡献。</p>
 <h2>02　试着断开块间传递</h2>
 <p>先看 T3。读出方向为 [1, 0.5]，新写入为 [−0.1, 0.05]，点积只有 −0.075。历史部分足以把输出从负数变成正数。</p>
 <section class="boundary"><label>每块长度<select><option>1</option><option selected>2</option><option>4</option></select></label><label><input type="checkbox" checked>传递边界状态</label><div aria-live="polite"></div></section>
 <p>选长度 1，关闭传递后每个位置只剩当前写入。再选长度 4，关闭传递不改变任何结果。整个序列在同一块里，所有历史都已经算进块内贡献。</p>
 <h2>03　能省下什么？</h2>
 <p>长度为 L 的块可以先算出一个标量 d 和一个向量 u。d 是块内保留率的乘积，u 是从零开始算出的块末状态。无论之前读了多少个输入，接上边界只需要做一次缩放和加法。</p>
 ${math(String.raw`h_{\rm out}=d\,h_{\rm in}+u`)}
 <p>两个连续块可以合成一块。第二块会再次衰减第一块的写入，所以合成后的写入是 d₂u₁ + u₂。这个顺序不能交换。块内可以并行计算，块间仍要按因果顺序组合信息。这里用四个数验证等价性，实际速度还取决于块长、硬件和实现。</p>
 <p><a href="https://arxiv.org/abs/2405.21060">原论文　Transformers are SSMs</a>　·　<a href="#mamba-2">打开 Mamba-2 实验 →</a></p>`;
  const size = el.querySelector("select"),
    send = el.querySelector("input");
  function draw() {
    const rows = ssd(inputs, 1, +size.value).frames.filter(
      (_, i) => i % 4 === 3,
    );
    const fmt = (x) => x.toFixed(4);
    el.querySelector(".boundary div").innerHTML =
      "<table><thead><tr><th>位置</th><th>历史</th><th>块内</th><th>输出</th><th>误差</th></tr></thead><tbody>" +
      rows
        .map(({ ssd: m }, i) => {
          const history = send.checked ? m.history : 0,
            out = history + m.local,
            err = Math.abs(m.recurrent - out);
          return `<tr class="${m.start === i ? "cut" : ""}"><th>T${i + 1}</th><td>${fmt(history)}</td><td>${fmt(m.local)}</td><td>${fmt(out)}</td><td class="${err > 1e-9 ? "lost" : ""}">${fmt(err)}</td></tr>`;
        })
        .join("") +
      "</tbody></table><small>横线标出块首，误差为与逐步递推结果之差的绝对值。</small>";
  }
  size.onchange = send.onchange = draw;
  draw();
}
