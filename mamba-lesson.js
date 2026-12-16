import katex from "katex";

function equation(tex) {
  return `<div class="math">${katex.renderToString(tex, { displayMode: true })}</div>`;
}

export function mambaLesson() {
  return String.raw`<section class="mambaText">
<h2>01　选择性扫描</h2>
<p>读到 “The capital of France is” 中的 “is” 时，模型怎样利用前面读过的 “France”？先盯住一个数。它是模型在某个通道里保存的一份状态，读到每个新词时都会更新一次。</p>
${equation(String.raw`\underbrace{h_t}_{\text{新状态}}=\underbrace{a_t h_{t-1}}_{\text{保留的旧状态}}+\underbrace{w_t}_{\text{本次写入}}`)}
<p>上方三维图中，横向的 T1、T2 … 表示连续的输入位置。选中同一列，从上到下读四个阶段，就能跟踪一次更新。图中用两个数演示递推，下面用第一代 Mamba 的完整计算解释它们的来历。</p>
<h3>① 选择步长　这一步要更新多少？</h3>
<p>每个位置的输入先经过归一化，再投影成两路。内容分支把当前位置与前三个位置的信息做卷积，得到局部特征 u。门控分支 z 留到最后使用。</p>
${equation(String.raw`\begin{aligned}(x_t,z_t)&=W_{\rm in}\,\mathrm{RMSNorm}(r_t)\\u_t&=\mathrm{SiLU}(\mathrm{Conv}(x)_{t})\end{aligned}`)}
<p>模型从这些局部特征中算出步长 Δ、写入权重 B 和读出权重 C。输入不同，这三个量也会变。这就是“选择性”的来源。</p>
<h3>② 衰减旧状态　过去留下多少？</h3>
${equation(String.raw`a_t=e^{\Delta_t A},\qquad A<0,\quad \Delta_t>0`)}
<p>固定一个状态分量，A 决定它衰减的快慢。步长越大，保留系数越小。比如 A 取 −1，步长从 0.2 增至 1，旧值的保留比例就从约 82% 降至 37%。</p>
<h3>③ 写入输入　新信息怎样改变记忆？</h3>
${equation(String.raw`w_t=\Delta_t B_t u_t,\qquad h_t=a_t h_{t-1}+w_t`)}
<p>第一次读入时，旧状态为零。之后每一步都先乘保留系数，再加上本次写入。写入量可以为负，所以即使保留系数接近 1，新信息也可能抵消旧值。</p>
<h3>④ 投影读出　哪些信息会传给下一层？</h3>
<p>Mamba-130M 的每个内部通道有 16 个状态分量。模型按 C 给它们分配权重并求和，加上当前输入的直连项，再用门控分支调节输出。</p>
${equation(String.raw`\begin{aligned}y_t&=\sum_{j=0}^{15} C_{t,j}h_{t,j}+D u_t\\g_t&=y_t\,\mathrm{SiLU}(z_t)\end{aligned}`)}
<p>同一层的 1,536 个通道一起投影回 768 维，与原输入相加。这里有两个去向，状态 h 沿序列传到下一位置，残差输出则传到下一层。</p>
${equation(String.raw`r'_t=r_t+W_{\rm out}\,g_t`)}
<h2>02　从 France 到 is，算一次真实更新</h2>
<p>下面的数值取自本地 Mamba-130M 对 “The capital of France is” 的一次推理，保留七位小数。看第 12 层、通道 0、分量 0，读完 “France” 时，状态为 <strong>0.0039328</strong>。</p>
<p>读到 “is” 时，模型算出的保留系数为 0.9940636，本次写入为 −0.0003021。把这两个数代回开头的公式。</p>
${equation(String.raw`\begin{aligned}h_{\rm is}&\approx 0.9940636\times0.0039328\\&\quad-0.0003021\\&\approx \mathbf{0.0036073}\end{aligned}`)}
<p>这个分量保留了旧值的 99.4%，随后被负写入抵消了一部分。同一通道的<strong>分量 13 只保留了约 5.9%</strong>。同一个词、同一个步长，两个分量因为 A 不同，保存过去信息的时间也不同。</p>
<p>能据此判断哪个分量记住了法国的首都吗？单看数值大小还不够。要验证它对 “Paris” 的预测有多大影响，需要改变该分量，再比较完整模型给出的预测概率。</p>
</section>`;
}
