import { inputs, parameters, trace } from "./traces.js";
import { defaults, kinds, recall } from "./matrix-memory.js";
import { pct } from "./denoiser.js";

const fixed = (x, digits = 4) => String(+x.toFixed(digits));
const readA = (f) => fixed(f.memory.answer[0]);
const repeat = (f) => fixed(f.example.prediction);
const experiments = {
  mamba: {
    lead: "跟着 France 走到 is，拆开一个状态分量的保留、写入与读出。",
    question: "保留更多，状态就一定更大吗？",
    setup:
      "在双分量演示中固定四个输入。把所有位置的步长减半，先猜 T3 的第一分量会变大还是变小。",
    labels: ["步长倍率 1", "步长倍率 0.5"],
    frame: 10,
    change: { p: 0.5 },
    metric: "T3 · 第一分量",
    read: (f) => fixed(f.after[0]),
    reason:
      "倍率减半时，T3 留住了更大比例的旧值，但 T1 的首次写入也从 1 降到 0.5。保留率和写入量一起改变，只盯住指数衰减会猜错方向。",
    title: "一条状态轨迹能证明什么？",
    extension:
      "实测回放中，可以对照 France 与 is 的同一个分量。数值连续变化说明这条路径确实传递了信息。要判断它是否影响下一个词，还得在相同输入下单独干预这个分量，比较输出分布。仅凭一条曲线无法把它命名为“法国记忆”。",
    link: "mamba-2",
    bridge: "把递推展开，逐项追踪更早的写入",
  },
  "mamba-2": {
    lead: "在递推、下三角矩阵和分块计算之间切换，检查同一行输出为何保持不变。",
    question: "跨块贡献消失了，输出会改变吗？",
    setup:
      "固定 T3 的查询，只移动块边界。查看紫色贡献如何重新归入当前块，同时核对分块输出。",
    labels: ["每块 2 项", "每块 4 项"],
    frame: 10,
    seed: 2,
    change: { seed: 4 },
    metric: "T3 · 跨块贡献",
    read: (f) => fixed(f.ssd.history, 5),
    reason:
      "块长为 4 时，T1 和 T2 的写入已经包含在块内计算中。两次完整输出都是 0.96650。消失的是跨边界传输的需求，历史信息仍在。",
    title: "分块计算到底省在哪里？",
    extension:
      "把长度翻倍，完整下三角矩阵的非空位置会接近原来的四倍。固定块长时，每个新块只需处理同样大小的局部矩阵，再接收上一个块的状态。代价是需要组织块间传递。这个四步例子能验证结果相等，不能测出最合适的块长。",
    link: "ssd-chunks",
    bridge: "切断块间传递，看看哪几行开始出错",
  },
  "rwkv-7": {
    lead: "追踪同一份旧记忆怎样被逐列保留、定向移除，再写入新的键值对。",
    question: "同一个负数写给谁？",
    setup:
      "训练模式下，T1 给 A 写入 1。保持第三次写入的数值为 −0.5，只把接收它的键从 A 改成 C。两次都查询 A。",
    labels: ["T3 写 A", "T3 写 C"],
    frame: 11,
    change: { key: "C" },
    metric: "T3 · 查询 A 的第一项",
    read: readA,
    reason:
      "写给 A 时，目标需要翻转符号。写给 C 时，A 应继续保存 1。切回低秩移除阶段，会看到键改变后保留系数也变了，因此这组结果反映整次更新的效果。",
    title: "为什么移除项只用一次外积？",
    extension:
      "先用旧矩阵读取一个方向，得到两项读数。再用同一个四维向量分别缩放这两个数，产生两行修正。只要两行非零，它们就成比例，修正矩阵的秩至多为一。逐列衰减和新值外积还会另外改变状态，整个更新没有这个秩限制。",
    link: "gated-deltanet",
    bridge: "对照另一种移除旧关联的方法",
  },
  xlstm: {
    lead: "把矩阵记忆和累计键分开看，追踪分母怎样调节同一条记录的多次写入。",
    question: "改掉旧值，分母会跟着变吗？",
    setup:
      "用训练后的 mLSTM 查询 A。T3 的目标始终是 −0.5，只改第一次写入的第一个数。再退回归一化阶段核对分母。",
    labels: ["T1 写入 1", "T1 写入 0"],
    frame: 11,
    change: { first: 0 },
    metric: "T3 · 查询 A 的第一项",
    read: readA,
    reason:
      "两次分母都约为 17.73384。这里的门和键由记录名决定，改变数值只影响分子。旧值为 0 时，第一次写入依然会累积键，所以不能把写入 0 当作跳过一次写入。",
    title: "分母的下限什么时候起作用？",
    extension:
      "当累计键与查询近乎正交时，两者点积可能很小。若直接相除，细小的分子波动就会变成很大的读数。把分母下限设为 1 能阻止这种放大，却不能清除分子里残留的旧值。归一化和覆盖解决的是两个问题。",
    link: "rwkv-7",
    bridge: "看沿指定方向移除旧值的做法",
  },
  "gated-deltanet": {
    lead: "先预测，再写回误差。用两把键分离自然遗忘和新记录造成的干扰。",
    question: "写 B 时，A 为什么也在变？",
    setup:
      "切到手算模式，只改两把单位键的相似度。第一次写入之后 A 的读数是 0.8，第二次更新前统一保留 90%。",
    labels: ["相似度 0.6", "相似度 0"],
    frame: 7,
    manual: true,
    change: { p: 0 },
    metric: "T2 · 第一列读数",
    read: (f) => fixed(f.values[0]),
    reason:
      "两把键正交时，第二次写入对 A 的直接贡献为零，留下 0.72。与第一组相差约 0.111，这部分来自写入干扰。两组都比 0.8 小，因为遗忘门已经作用过一次。",
    title: "写入率为 1 能完全覆盖吗？",
    extension:
      "对单位写入键 k，写入全部残差后立即用 k 读取，结果恰好是目标 v。换成另一个查询 q，修正量还要乘 k 与 q 的点积。沿 k 的精确覆盖并不保证其他查询保持不变。手算模式固定写入率为 0.8，可以观察一次只修正部分误差的情况。",
    link: "kimi-linear",
    bridge: "把统一保留率换成逐列保留率",
  },
  "kimi-linear": {
    lead: "观察 Kimi Delta Attention 的四道遗忘门，区分每一列留下的旧值与本轮补上的残差。",
    question: "同一列会一直忘得最快吗？",
    setup:
      "在训练模式的 T3 只换写入键，盯住第三道门。此前两次写入完全相同，因此进入门之前的矩阵也相同。",
    labels: ["T3 写 A", "T3 写 C"],
    frame: 9,
    change: { key: "C" },
    metric: "T3 · 第三列保留率",
    read: (f) => fixed(f.memory.decay[2]),
    reason:
      "从 A 换到 C 后，第三列留下的旧值比例提高。再走一步观察残差写入。门只决定旧值的缩放，写入后的数值还取决于预测误差和键的方向。",
    title: "固定大小的状态覆盖了整网吗？",
    extension:
      "这里展开的是一个 KDA 头。读一条新记录时，它反复更新同样大小的矩阵。Kimi Linear 还包含多头潜在注意力层，这些层保留自己的历史缓存。估算整网显存时，必须分别统计两类层随序列长度增长的开销。",
    link: "gated-deltanet",
    bridge: "对照所有列共享一个遗忘门的情形",
  },
  "ttt-linear": {
    lead: "把一个小矩阵当作随输入更新的记忆，观察它怎样复述上一个数字。",
    question: "输入相同，读出为何不同？",
    setup:
      "固定 T2 输入为 0.2，学习率保持 0.1。只翻转 T1 的符号，比较同一个查询得到的两个答案。",
    labels: ["T1 为 1", "T1 为 −1"],
    frame: 7,
    change: { first: -1 },
    metric: "T2 · 复述结果",
    read: repeat,
    reason:
      "T2 生成的查询没有变，变化来自第一步留下的参数。再把调节范围设为全部位置、学习率降到 0，分别改动 T1。此时读出会重合。",
    title: "哪一份参数会随序列重置？",
    extension:
      "投影和初始权重来自外层训练。读一条序列时，内层只修改这份初始权重的工作副本。重新开始另一条序列时要回到相同起点，否则前一条序列末尾的参数就成了额外输入。页面每次改动都会从 T1 重算，因而可以公平比较两段历史。",
    link: "ttt-mlp",
    bridge: "换成两层网络，比较重建与复述",
  },
  "ttt-mlp": {
    lead: "在两层学习器的损失曲面上试两种步长，检查重建与复述是否一起改善。",
    question: "沿着下坡走，为什么答案反而偏了？",
    setup:
      "只改 T2 的学习率。T1 完全一致，两组都从同一个参数点出发。先看复述值，再退一步比较重建损失。",
    labels: ["T2 步长 0.10", "T2 步长 0.15"],
    frame: 7,
    change: { rate: 0.15 },
    metric: "T2 · 复述结果，目标为 1",
    read: repeat,
    reason:
      "较大步长把重建损失压得更低，却让复述结果离 1 更远。重建评估的是键 k，复述评估的是查询 q，同一次参数更新对两个输入的作用可以很不同。",
    title: "怎样读懂曲面上的一条线？",
    extension:
      "取两层各自的负梯度作为两个坐标方向。沿对角线移动，相当于让两层使用同一个学习率。偏离对角线，则允许两层走不同距离。每到下一步都会重新计算梯度，坐标轴也随之改变，所以不能把相邻两帧的最低点连成一条训练轨迹。",
    link: "ttt-linear",
    bridge: "回到单层学习器，逐项验算更新",
  },
  llada: {
    lead: "在六个空位中选择一个，追踪右侧文字怎样改变这个位置的候选概率。",
    question: "只给右边两个字，第三格会怎么填？",
    setup:
      "固定第一轮的位置 3，左边两个位置一直留空。只改变末尾是否提供“文本”，比较最可能的字及其概率。",
    labels: ["全空", "末尾给出文本"],
    frame: 1,
    focus: 2,
    change: { seed: 1 },
    metric: "位置 3 · 首选字",
    read: (f) => {
      const c = f.predictions[2].choices[0];
      return c.word + " " + pct(c.p);
    },
    reason:
      "右文改变了注意力汇总得到的上下文，最高概率的字也随之改变。两组显示的是各自第一名的概率。如果要比较“学”本身的变化，还需要在第二组查看它的概率。",
    title: "注意力最大的位置就是答案吗？",
    extension:
      "注意力在六个输入位置上分配权重，候选概率在词表上分配权重。即使某个输入位置获得大部分注意力，它传来的仍是一个值向量。向量还要与位置特征一起经过预测层。把注意力条直接当成复制概率，会把两个不同的分布混为一谈。",
    link: "illada",
    bridge: "让尚未分配的空位按块出现",
  },
  illada: {
    lead: "跟踪空位的创建与消失，看看结束符出现后为什么还有一轮计算。",
    question: "每轮多交一个字，能少算几轮？",
    setup:
      "保持每块 3 格，初始序列全空。分别让一轮最多提交两个字和三个字，比较填完两个块所需的轮数。",
    labels: ["每轮 2 字", "每轮 3 字"],
    frame: -1,
    change: { p: 3 },
    metric: "完整生成 · 轮数",
    read: (_, frames) => frames.length / 4 + " 轮",
    reason:
      "每轮提交两个字时，一块要分成 2 + 1 两次。第二轮剩下的名额无法跨越块边界。每轮提交三个字时，一块只需一次，但同一轮的三个预测无法参考彼此刚填入的字。",
    title: "碰到结束符就能立刻返回吗？",
    extension:
      "先区分两个位置。结束符决定保留到哪里，最靠左的未填空位决定前缀是否完整。若结束符已经出现而左侧还有空位，立即返回会留下缺字。这里采用整块完成后再判断的规则。最终展示文本时应在结束符之前截断，图中保留“终”方便核对。",
    link: "llada",
    bridge: "对照一开始就分配全部空位的生成",
  },
  "llm-jepa": {
    lead: "让同一个预测向量同时学习下一词和代码方向，观察两种训练信号如何相互影响。",
    question: "给错提示，梯度会偏向哪里？",
    setup:
      "固定描述“求长度”和语言目标 len，辅助权重为 0.5。只把辅助目标从 len 换成 sum，比较第一次更新后的正确词概率。",
    labels: ["对齐 len", "错配 sum"],
    frame: 3,
    change: { seed: 4 },
    metric: "更新后 · len 的概率",
    read: (f) => fixed(f.jepa.after.probs[0], 5),
    reason:
      "两组都从相同的初始概率出发。错配后，语言损失仍然推动 len 的概率上升，但辅助方向变了。把 λ 设为 0，两组梯度中的配对项都会消失。",
    title: "如何区分语义学习和记住配对？",
    extension:
      "把“求长度”换成训练时未出现的说法，再用同一段代码评分，才能检查能否迁移到新表达。本页只查四个固定描述的向量表，没有未见描述的编码能力。这里能验证联合梯度会改变预测，不能验证模型理解了任意自然语言。",
    link: "vl-jepa",
    bridge: "用预测向量决定何时调用读出层",
  },
  "vl-jepa": {
    lead: "观看同一段条纹动画，切换颜色和方向问题，观察模型在不同帧更新答案。",
    question: "变色时，两种问题都值得重答吗？",
    setup:
      "固定条纹画面和 0.5 的解码阈值。在 T3 只切换问题，比较相邻两帧的预测方向变化。",
    labels: ["问颜色", "问方向"],
    frame: 10,
    change: { seed: 1 },
    metric: "T3 · 双帧方差",
    read: (f) => f.jepa.variance.toFixed(7),
    reason:
      "变色时，颜色问题的方差跨过阈值，方向问题的方差仍接近零。再看 T4，方向才发生变化。像素变化本身不足以判断答案是否应该刷新。",
    title: "只统计解码次数会漏掉什么？",
    extension:
      "把阈值调到 1，第一次解码之后就会一直沿用旧答案。调用次数最少，画面变化后却可能一直答错。还要记录答案出错的帧数以及从真实变化到首次答对的延迟，才能区分节省计算和遗漏事件。",
    link: "llm-jepa",
    bridge: "追踪表征方向如何参与语言训练",
  },
};
export function experiment(key, id, alt) {
  const spec = experiments[key],
    kind = kinds[id]?.[+alt];
  const cases = spec.labels.map((label, i) => {
    const config = {
      p: parameters[id][1],
      seed: spec.seed ?? 0,
      focus: spec.focus ?? 0,
      manual: !!spec.manual,
      ...(i ? spec.change : {}),
    };
    const xs = [...inputs],
      settings = defaults();
    if (config.first !== undefined) xs[0] = config.first;
    if (config.key) settings.names[2] = config.key;
    const rates = xs.map(() => config.p);
    if (config.rate) rates[1] = config.rate;
    const { frames } =
      kind && !config.manual
        ? recall(kind, xs, settings)
        : trace(id, id === "ttt" ? rates : config.p, alt, xs, config.seed);
    const frame = spec.frame < 0 ? frames.length - 1 : spec.frame;
    return {
      ...config,
      xs,
      settings,
      rates,
      frame,
      label,
      value: spec.read(frames[frame], frames),
    };
  });
  const html = `<h2>03　${spec.question}</h2><p>${spec.setup}</p><section class="trial"><strong>${spec.metric}</strong><div>${cases.map(({ label, value }, i) => `<button data-trial="${i}"><span>${i ? "B" : "A"}　${label}</span><b>${value}</b><small>载入计算图 ↑</small></button>`).join("")}</div></section><p>${spec.reason}</p><h2>04　${spec.title}</h2><p>${spec.extension}</p><a class="bridge" href="#${spec.link}">${spec.bridge} →</a>`;
  return { lead: spec.lead, cases, html };
}
