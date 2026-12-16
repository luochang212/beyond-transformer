# Beyond Transformer

中文架构教程，首期包含状态空间模型、现代循环网络、线性注意力、测试时训练、扩散语言模型与 JEPA。JEPA 属于训练目标，扩散属于生成范式，两者都可以沿用 Transformer 主干。

## 本地运行

使用 Node.js 22.12+ 和 npm。Mamba 真实激活实验还需要 uv 与 Python 3.12。当前安装脚本针对 macOS 和 Linux。

```sh
npm ci
npm run setup:mamba
npm run dev
```

打开 [Mamba 实验室](http://localhost:5173/#ssm)，输入短文本，点击「运行推理」。模型权重约 517 MB，安装时按固定版本下载到 `.model/` 并校验 SHA-256。Python 环境在 `.venv/`。没有安装模型时，各条路线的简化计算演示仍可独立使用。

`npm run build && npm run preview` 可在本机预览生产构建。仅托管 dist 目录无法提供 Python 推理。推理接口只接受本机连接，页面从同源 Vite 服务访问它。输入不会传给外部 API。进程缓存最近一次前向计算以及最近一次层重放，停止服务即释放。

## 按步骤核算

1. 在层输出热图选择同一 Token 的不同层，比较残差输出 RMS。横轴是 Token，纵轴是第 1 到 24 层。层内索引从 0 开始。
2. 展开内部通道概览，选择一个通道。每个通道有 16 个状态分量。切换相邻位置，比较状态更新中的保留项与写入项。
3. 选择一个分量，依次检查离散化、状态更新、读出与门控。门控后的输出经过跨通道投影，残差维度 d 和内部通道 c 并非一一对应。
4. 对照页面显示的实际 Python 源码。每次重放均使用模型真实的层输入，逐元素检查整层输出，绝对和相对容差均为 1e-5。展示数值经过舍入。

预训练模型为 [state-spaces/mamba-130m-hf](https://huggingface.co/state-spaces/mamba-130m-hf/tree/1e76775f628fbf1350fbe4dbb3d971ba64af25a1)。真实实验对应 Mamba 第一代。对照 [Transformers 4.49.0 的 CPU 实现](https://github.com/huggingface/transformers/blob/v4.49.0/src/transformers/models/mamba/modeling_mamba.py#L237-L316)。

## 验证

先启动开发服务，浏览器测试使用本机 Chrome。

```sh
npm test
npm run test:mamba
npm run build
```

第一组验证各条路线和基础交互。第二组比较 24 层残差输出和抽样层的最终 SSM 缓存，验证长度边界，并实际在网页中切换层、通道、分量与公式。
