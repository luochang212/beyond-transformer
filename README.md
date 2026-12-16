<div align="center">
  <a href="https://www.luochang.ink/beyond-transformer/"><img src="./docs/banner.webp" width="100%" alt="模型架构图谱 · Beyond Transformer" /></a>
  <h1>Beyond Transformer</h1>
</div>

<div align="center">
  <a href="https://github.com/luochang212/beyond-transformer/stargazers"><img src="https://img.shields.io/github/stars/luochang212/beyond-transformer?style=flat-square&logo=github&color=ed622b" alt="GitHub Stars" /></a>
  <a href="https://github.com/luochang212/beyond-transformer/forks"><img src="https://img.shields.io/github/forks/luochang212/beyond-transformer?style=flat-square&logo=github&color=ed622b" alt="GitHub Forks" /></a>
  <a href="https://github.com/luochang212/beyond-transformer/actions/workflows/site.yml"><img src="https://github.com/luochang212/beyond-transformer/actions/workflows/site.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-ISC-ed622b?style=flat-square" alt="代码采用 ISC 许可" /></a>
  <img src="https://img.shields.io/badge/language-%E4%B8%AD%E6%96%87-ed622b?style=flat-square" alt="语言：中文" />
</div>

**Beyond Transformer** 是一组持续更新的交互式研究笔记。我们追踪主流 Transformer 路线之外的研究，寻找有可能成为下一代大模型基础的新思路。

## 🔭 研究范围

我们以 Transformer 为参照，从架构、训练和生成三个角度比较不同路线，关注它们突破了哪些瓶颈、付出了什么代价，以及优势能否随规模扩大而持续。

- **架构**　能否用更少的显存处理更长的上下文，同时保留准确检索细节的能力？
- **训练**　改变学习目标或更新方式，能否让模型在相同的计算预算下学会更多？
- **生成**　改变生成顺序、并行预测多个位置，能否在保证输出质量的同时降低延迟？

## 🧪 从公式到实验

我们从论文中提取关键公式，用三维计算图追踪中间状态，再通过浏览器里的对照实验检验直觉。笔记会区分手算示例、微型网络实验和预训练模型实测，说明每种结果能支持哪些判断。

<p align="center">
  <img src="./docs/hero.webp" width="100%" alt="Beyond Transformer 首页：下一代模型架构图谱，列出状态空间模型、现代循环网络、线性注意力、测试时训练、扩散语言模型与 JEPA 六条路线" />
</p>

<p align="center">
  <strong><a href="https://www.luochang.ink/beyond-transformer/">🌐 在线阅读 ↗</a></strong>　·　
  <a href="https://www.luochang.ink/beyond-transformer/#compare">架构对比</a>　·　
  <a href="https://www.luochang.ink/beyond-transformer/#papers">论文库</a>　·　
  <a href="https://www.luochang.ink/beyond-transformer/#notes">研究笔记</a>　·　
  <a href="https://github.com/luochang212/beyond-transformer">GitHub 仓库</a>
</p>

## ✨ 功能亮点

- **三维计算空间**：每个状态分量都能单独追踪，选中一列即可同步阅读对应公式。
- **全网视图**：纵深展示模型的计算路径。拖动可接管镜头，点击节点会暂停并跳到对应位置。
- **局部验算**：「矩阵展开」和「逐项计算」把每一步拆成可核对的矩阵乘法与标量运算。
- **研究笔记**：独立文章与交互实验，用公式和实验检验直觉。
- **可复算实验**：微型网络的权重由 `training/` 下的脚本训练，浏览器与 PyTorch 参考值逐项对照。

## 📚 研究路线与代表模型

| 路线         | 模型                         | 核心思想                                                   |
| ------------ | ---------------------------- | ---------------------------------------------------------- |
| 状态空间模型 | Mamba · Mamba-2              | 通过输入控制状态的写入与遗忘，在线性时间内处理长序列。     |
| 现代循环网络 | RWKV-7 · xLSTM               | 用门控与矩阵状态重构循环网络，兼顾并行训练和逐步推理。     |
| 线性注意力   | Gated DeltaNet · Kimi Linear | 将键值关联写入固定大小的矩阵，按查询检索并修正记忆。       |
| 测试时训练   | TTT-Linear · TTT-MLP         | 把隐藏状态变成小型学习器，在读取上下文时更新局部权重。     |
| 扩散语言模型 | LLaDA · iLLaDA               | 从掩码序列出发，利用双向上下文多轮恢复文本。               |
| 联合嵌入预测 | LLM-JEPA · VL-JEPA           | 预测另一种视图的语义表示，让模型从不同表达中学习共同结构。 |

## 📦 本地运行

开发环境为 Node.js 22.12+ 和 npm。网页可直接静态部署，无需 Python 或模型权重。

```sh
git clone https://github.com/luochang212/beyond-transformer.git
cd beyond-transformer
npm ci
npm run dev
```

| 命令                  | 用途                                    |
| --------------------- | --------------------------------------- |
| `npm run dev`         | 启动本地开发服务                        |
| `npm test`            | 使用本机 Chrome 运行浏览器测试          |
| `npm run build`       | 构建静态站点                            |
| `npm run preview`     | 预览构建结果                            |
| `npm run setup:mamba` | 下载并校验 Mamba-130M 权重（约 517 MB） |
| `npm run test:mamba`  | 逐层核验 Mamba 推理输出                 |

## 开源许可与品牌声明

- **代码**采用 [ISC 许可证](./LICENSE)，允许商业使用、修改和分发。复制软件时请保留版权与许可声明。
- **模型分析、公式推导与研究笔记**采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)。转载或改编时请注明来源「[Beyond Transformer](https://github.com/luochang212/beyond-transformer)」，附许可链接并标明修改。
- **项目名称与视觉标识**归作者所有。欢迎分享原版链接和引用截图；独立发布衍生产品时，请使用自己的名称与标识，避免引起官方关联或背书的误解。

第三方模型权重、参考实现与论文版权归各自权利人所有，本项目仅用于研究展示与数值核验。
