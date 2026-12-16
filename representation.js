import "./representation.css";

export function recall(dim, count, seed) {
  function randomBit() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed >>> 31;
  }
  const codes = Array.from({ length: 95 }, () => new Uint8Array(dim));
  for (let bit = 0; bit < dim; bit++)
    for (const code of codes) code[bit] = randomBit();
  const keys = codes.slice(64, 64 + count);
  const values = keys.map((_, i) => (17 * i + 5) % 64);
  const bound = keys.map((key, i) =>
    key.map((x, k) => x ^ codes[values[i]][k]),
  );
  const memory = bound[0].map((_, k) =>
    Number(bound.reduce((n, row) => n + row[k], 0) > count / 2),
  );
  const queries = keys.map((key, i) => {
    const retrieved = key.map((x, k) => x ^ memory[k]);
    const distances = codes.slice(0, 64).map((code) => {
      let distance = 0;
      for (let k = 0; k < dim; k++) distance += code[k] ^ retrieved[k];
      return distance;
    });
    const best = Math.min(...distances);
    const winners = distances.flatMap((d, k) => (d === best ? [k] : []));
    const ok = winners.length === 1 && winners[0] === values[i];
    return { retrieved, ok, winners, distance: distances[values[i]], best };
  });
  return { keys, values, bound, memory, queries, codes };
}

export function representation(el) {
  el.innerHTML = `<div class="reader fieldnote">
  <small class="label">RESEARCH NOTE　/　01</small>
  <h1>矩阵的表达力够吗？</h1>
  <p class="thesis">一张矩阵能装下任意有限比特串。真正值得追问的是，写入一条新事实后，模型要改动多少状态、搬运多少数据，才能在下次查询时把它找回来？</p>
  <h2>01　把编码、运算和学习分开</h2>
  <p>考虑两个比特的异或。若用仿射函数 ax + by + c 拟合，前三个输入 (0,0)、(1,0)、(0,1) 要求 c = 0、a = b = 1。于是 (1,1) 输出 2，正确答案却是 0。堆叠固定线性层也无济于事。</p>
  <p>加一次非线性就能精确求解。下面两项可由同一层的两个神经元并行计算。</p>
  <div class="identity">x ⊕ y = ReLU(x − y) + ReLU(y − x)</div>
  <p>这给出了一组可行权重。它没有告诉我们训练能否找到这些权重，也没有说明一个原生 XOR 门和两次激活在目标芯片上各要花多少能量。把奇偶校验的查表成本当成神经网络的计算下界，会高估两者的差距。</p>
  <h2>02　换一种表示，让关系可以直接解开</h2>
  <p>假设要记住「首都 → 巴黎」。在一种二进制向量符号架构（VSA）里，给键和值各分配一串随机比特，用异或绑定。再次异或同一个键，值就会精确恢复。若要把很多条关系塞进同一串比特，可以让各条绑定结果逐位投票。此时，检索开始有代价。</p>
  <section class="bitlab">
  <div class="bithead"><b>关联记忆实验</b><button data-resample>更换随机码 ↻</button></div>
  <label>记忆位数<select class="dim">${[64, 128, 256, 512, 1024, 2048].map((n) => `<option ${n === 128 ? "selected" : ""}>${n}</option>`).join("")}</select></label>
  <label>绑定对数<input class="pairs" type="range" min="1" max="31" step="2" value="15"><output></output></label>
  <label>查询键<select class="key"></select></label>
  <div class="bits"></div>
  <div class="outcome" aria-live="polite"></div>
  <small>展示前 16 位 · 橙色为恢复错误的比特 · 统计使用全部位</small>
  </section>
  <p>先把绑定对数调到 1，再调到 31。看恢复值里错了多少位，再看最近邻还能否认出目标。固定绑定对数，提高位数并更换随机码，可以检查一次成功是否偶然。</p>
  <p>候选表有 64 个值，按汉明距离选最近者，并列计失败。每个键对应不同的预设值。命中率只描述本轮随机码下的已写入键，不衡量语言理解。</p>
  <p><strong>别漏掉精确索引这个基线。</strong>若键顺序已知，直接存值编号，每条只用 6 位。上面的记忆位数还没算码本、投票和检索成本。二进制绑定更值得在输入带噪、需要近似匹配的任务中检验。</p>
  <h2>03　什么变化可能带来突破？</h2>
  <p><strong>近期看好结构化计算。</strong>在 <a href="#ssm">Mamba 实验室</a>选中一个状态分量，固定这段输入产生的系数后，递推 hₜ = aₜhₜ₋₁ + wₜ 可以展开成下三角矩阵。第 s 次写入对第 t 步的贡献是 wₛ 乘以从 s+1 到 t 的所有保留系数。逐步递推和并行分块能算出同一个结果，却有不同的访存和并行特性。<a href="https://arxiv.org/abs/2405.21060">Mamba-2 的结构化对偶</a>把这种联系用于高效计算。</p>
  <p><strong>中期看好专用记忆。</strong><a href="https://arxiv.org/abs/2111.06077">向量符号架构</a>让绑定、叠加和相似检索成为基本操作。把它作为语言模型的记忆模块，有机会改善角色绑定与噪声容忍度。要先解决多条事实互相干扰，以及旧事实如何定点删除。</p>
  <p><strong>全面替代稠密乘法仍需证据。</strong><a href="https://arxiv.org/abs/2406.02528">MatMul-free LM</a> 已在十亿参数级探索以加减等运算替代常规矩阵乘法。三值权重仍可排成矩阵。<a href="https://arxiv.org/abs/2210.08277">可微逻辑网络</a>更进一步，把学习结果离散化为逻辑门。这些工作还不足以证明通用语言任务能在相同质量下普遍节能。</p>
  <p>同样要分清其他层次。<a href="#jepa">JEPA</a> 改变预测目标，能量模型改变求解过程，存算一体改变数据移动方式。它们都可以保留矩阵表示。</p>
  <h2>04　怎样的结果会改变判断？</h2>
  <p>做一次可重复的键值更新实验。对同一批实体随机插入、覆盖和删除属性，再混入相似键和拼写噪声。比较精确字典、<a href="#linear">DeltaNet 矩阵记忆</a>和二进制绑定。分别测干净查询、带噪查询和未见组合的召回率，以及旧值误读率。</p>
  <p>先固定总内存，计入码本、索引与解码器。再在同等召回率下，比较每次更新的读写字节、端到端延迟和能耗。若优势只在特定芯片上出现，就记录为硬件收益。若匹配预算后仍能在未见组合上稳定领先，再考虑将它列为独立路线。</p>
  <a class="next" href="#">← 返回路线图谱</a></div>`;
  const $ = (s) => el.querySelector(s);
  let seed = 357931,
    result;
  function show() {
    const i = +$(".key").value,
      { codes, keys, values, bound, memory, queries } = result,
      q = queries[i],
      target = codes[values[i]];
    $(".bits").innerHTML = [
      ["键 K", keys[i]],
      ["值 V", target],
      ["K ⊕ V", bound[i]],
      ["投票 M", memory],
      ["M ⊕ K", q.retrieved],
    ]
      .map(
        ([label, row]) =>
          `<div><b>${label}</b>${Array.from(row.slice(0, 16), (bit, k) => `<span class="${row === q.retrieved && bit !== target[k] ? "miss" : bit ? "one" : ""}">${bit}</span>`).join("")}</div>`,
      )
      .join("");
    $(".outcome").innerHTML =
      `<b>全部命中 ${queries.filter((r) => r.ok).length} / ${queries.length}</b><p>目标 V${values[i]} · 错 ${q.distance} / ${memory.length} 位 · ${q.winners.length > 1 ? "最近邻并列" : (q.ok ? "命中" : "误选") + " V" + q.winners[0]}</p><p>联合记忆 ${memory.length} 位 · 按键顺序存编号 ${6 * queries.length} 位</p>`;
  }
  function run() {
    const n = +$(".pairs").value,
      k = +$(".key").value;
    result = recall(+$(".dim").value, n, seed);
    $(".bitlab output").textContent = n;
    $(".key").innerHTML = result.queries
      .map((q, i) => `<option value="${i}">K${i}　${q.ok ? "✓" : "×"}</option>`)
      .join("");
    $(".key").value = Math.min(k, n - 1);
    show();
  }
  $(".key").onchange = show;
  $(".dim").onchange = run;
  $(".pairs").oninput = run;
  $("[data-resample]").onclick = () => {
    seed = (seed + 193939) >>> 0;
    run();
  };
  run();
}
