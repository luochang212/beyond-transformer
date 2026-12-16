# Beyond Transformer

中文架构教程，首期包含状态空间模型、现代循环网络、线性注意力、测试时训练、扩散语言模型与 JEPA。JEPA 属于训练目标，扩散属于生成范式，两者都可以沿用 Transformer 主干。

[GitHub 仓库](https://github.com/luochang212/beyond-transformer)　·　[线上站点](https://www.luochang.ink/beyond-transformer/)

## 研究笔记

[研究笔记目录](https://www.luochang.ink/beyond-transformer/#notes) 收录独立文章和交互实验。新增笔记时，在 `notes.js` 的列表登记稳定的路由、标题、主题、摘要、关键词和渲染函数。目录、搜索和下一篇链接会自动更新。

- [矩阵的表达力够吗？](https://www.luochang.ink/beyond-transformer/#representation) 可调节维数和记录数量，检验向量符号记忆的检索效果。
- [切开序列，记忆会断吗？](https://www.luochang.ink/beyond-transformer/#ssd-chunks) 和 [Mamba-2](https://www.luochang.ink/beyond-transformer/#mamba-2) 共用单头 SSD 计算。用 `node training/check-ssd.mjs` 对照递推、完整矩阵与分块结果，覆盖非整块的序列结尾。

## 本地运行

使用 Node.js 22.12+ 和 npm。

```sh
npm ci
npm run dev
```

打开 [状态空间模型](https://www.luochang.ink/beyond-transformer/#ssm)。在三维图中选择一列，按「选择步长 → 衰减旧状态 → 写入输入 → 投影读出」阅读下方公式。三维图默认使用简化计算。点击「回放实测」可载入一次本地推理保存的 France → is 算例，在同一画布选择状态分量。其他模型演示可复算的小规模算法，未加载预训练权重。网页可直接静态部署，无需 Python 或模型权重。

## 验证

启动开发服务后，使用本机 Chrome 运行浏览器测试。

```sh
npm test
npm run build
```

### 重训教学权重后需要同步的数字

`training/` 下的训练脚本会覆写对应的权重 JSON 与参考值，正文和测试里引用的具体数值也会随之改变：

- `lessons.js`、`experiments.js`、`mamba-lesson.js` 中的教学数字需要逐一核对，其中未被测试断言覆盖的部分没有自动防线；
- `check.mjs` 的黄金断言会逐条比对浏览器实际计算值，重训后先跑 `npm test`，按失败信息更新对应数字；
- Mamba 链路：`mamba-example.json` 目前没有再生脚本，`verify_mamba.py` 会校验它并打印 "Lesson example" 观测值，`mamba-lesson.js` 的正文数字需对照该打印手工更新；`mamba-network.json` 由 `training/mamba_network.py` 重新生成。

### 可选的 Mamba 数值核验

需要 uv 和 Python 3.12，安装脚本适用于 macOS 和 Linux。权重约 517 MB，下载到 `.model/` 并校验 SHA-256。

```sh
npm run setup:mamba
npm run test:mamba
```

验证脚本检查 24 层残差输出、抽样层的最终状态缓存、输入长度边界和正文算例。算例使用 [Mamba-130M](https://huggingface.co/state-spaces/mamba-130m-hf/tree/1e76775f628fbf1350fbe4dbb3d971ba64af25a1) 第 12 层（索引 11）、内部通道 0。可对照 [Transformers 4.49.0 的 CPU 实现](https://github.com/huggingface/transformers/blob/v4.49.0/src/transformers/models/mamba/modeling_mamba.py#L237-L316)。

### 复现扩散页的小型去噪网络

[LLaDA](https://www.luochang.ink/beyond-transformer/#llada) 和 [iLLaDA](https://www.luochang.ink/beyond-transformer/#illada) 使用分别训练的两个教学网络。每个网络有一个 12 维双向注意力头、24 维 tanh 隐藏层和字符分类器。固定长度示例遍历整句所有非空遮盖组合。分块示例只遮盖当前块，完整保留上一块。训练只在遮盖位置计算交叉熵，未复现原论文的全部加权和采样策略。

浏览器直接读取 `denoiser.json`，在每轮提交后重新执行前向计算。蓝线粗细反映所选空位对其他位置的注意力，注意力条形图还包括当前位置。候选球的高度表示该字的预测概率。

使用装有 PyTorch 的 Python 环境即可重新训练，不依赖 Mamba 权重。以下第一条命令会重写两个 JSON 文件。

```sh
.venv/bin/python training/denoise.py
node training/check-denoiser.mjs
```

检查脚本比较八种上下文的完整概率分布和注意力矩阵，并检查十种起始序列、三档提交数量下的逐轮保留与排序。模型只用于解释局部计算，训练样本内的高置信度不代表实际语言能力。

### 复现 TTT 的内层更新

[TTT-Linear](https://www.luochang.ink/beyond-transformer/#ttt-linear) 和 [TTT-MLP](https://www.luochang.ink/beyond-transformer/#ttt-mlp) 在一个数字复述任务上单独训练。输入为四个取值在 −1 至 1 之间的数字，期望输出依次为 0 和前三个输入。单头学习器采用 [TTT 论文](https://arxiv.org/abs/2407.04620) 的投影视图、残差、层归一化及 4 倍扩展的 GELU 隐藏层，采用单样本更新。可对照[作者实现](https://github.com/test-time-training/ttt-lm-pytorch/blob/main/ttt.py)。演示省略主干网络、多头、位置旋转和动态步长。

- 外层从复述误差反传，训练初始权重、归一化参数、投影与读出层。训练共 900 步，每步 64 条随机序列，使用固定随机种子。
- 内层从当前输入产生键、重建目标与查询。浏览器逐项计算梯度，只更新学习器的矩阵和偏置。每次编辑输入都会从初始状态重算。
- “只改当前步”只改所选位置的学习率，后续位置继承更新后的参数。损失曲面固定本轮起点与梯度方向，采样两组参数分别走不同步长时的重建损失。每次绘图独立缩放高度，请用数值比较不同位置。

第一条命令需要 PyTorch，运行后会覆盖 `ttt-weights.json` 和 `training/ttt-reference.json`。第二条命令只需 Node.js。

```sh
.venv/bin/python training/ttt.py
node training/check-ttt.mjs
```

逐元素对比 PyTorch 自动微分与浏览器的投影、梯度、更新结果和读出。另用中心差分检查沿负梯度的方向导数，并验证固定起点时降低重建损失不一定能改善复述。

### 键值覆盖实验

RWKV-7、xLSTM（mLSTM）、Gated DeltaNet 和 Kimi Linear（KDA）各自训练一个 2 × 4 单头记忆单元。在 A、B、C 三个键上随机写入二维值，每一步都监督三个键最近一次写入的值，未写入的目标为零。模型学习键、查询和门参数。这里仅实现记忆更新与查询，没有加载完整语言模型。手算模式使用独立的单行参数。

运行 `.venv/bin/python training/memory.py` 重新训练并生成权重及 PyTorch 参考数据。运行 `node training/check-memory.mjs` 核对浏览器实现的状态与读数。

### 两个 JEPA 实验

[LLM-JEPA](https://www.luochang.ink/beyond-transformer/#llm-jepa) 将四个函数词的下一词交叉熵与代码向量的余弦距离联合优化。描述与目标用查表编码，浏览器对一个共享的 3 × 3 矩阵做四次 SGD 更新。可以固定语言目标，只打乱辅助目标。

[VL-JEPA](https://www.luochang.ink/beyond-transformer/#vl-jepa) 将 6 × 6 双通道条纹图和问题编码输入 16 单元的隐藏层，预测三维单位向量。四个答案共用前一个实验的四个向量原型和读出矩阵，按索引映射到颜色和方向。用相邻两帧的方差决定是否执行读出。训练集覆盖全部 40 种位置、方向、颜色和问题组合，实验用于验证计算与选择性解码，不能作为泛化评测。

两个实验均未加载论文模型。运行 `.venv/bin/python training/jepa.py` 可重建权重与 PyTorch 参考值。运行 `node training/check-jepa.mjs` 比较像素预测、语言损失、辅助距离和每次更新后的矩阵，并检查阈值边界。

### 全网播放

在任一教程点「全网」，再按播放。拖动可接管镜头，点击「跟随」恢复。点击节点会暂停并跳到对应位置。「矩阵展开」和「逐项计算」提供局部验算。

Mamba 的全网视图用本地 Mamba-130M 对固定输入执行推理，展示词嵌入、24 层残差输出与最终前三个候选。每个位置的 768 个通道按连续 48 项分为 16 组，格子显示组内 RMS。运行 `.venv/bin/python training/mamba_network.py` 可重新计算并逐层核对后导出数据。局部回放展示第 12 层的通道 0，两种视图里的 16 个格子含义不同。

其余页面展示各自教学实现的计算路径。纵深表示序列位置、去噪轮次或训练步，格子颜色按节点内数值范围缩放。播放展示已经计算的中间值，时间长度不代表硬件耗时。图中未运行论文原版大模型的所有层。
