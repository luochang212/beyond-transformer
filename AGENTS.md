# Beyond Transformer 协作指南

本项目是面向算法研究者的中文交互式研究笔记项目。读者应能从文章里的一个公式跳到对应计算步骤，改动输入，再从图形和读数中验证预测。先读 [开发意图](docs/intent.md) 和 [项目说明](README.md)，再按任务查看相关代码。

## 开始工作

- 先运行 `git status --short`，保留已有修改、删除和未跟踪文件。只改与任务有关的内容。
- 使用 Node.js 22.12 或更高版本和 npm。首次安装运行 `npm ci`，本地开发运行 `npm run dev`。CI 使用 Node.js 24。
- 站点使用 Vite 和原生 ES Modules，构建后可静态部署。保留 `vite.config.js` 的相对资源路径和本地敏感目录访问限制。浏览器运行无需 Python 服务。
- 正文、文档和提交说明用中文，标识符用英文。用准确命名和行为测试表达代码意图，不添加代码注释。
- 优先做能解决问题的最小改动。涉及更大范围重构时，先说明收益、风险和影响范围。重大且无法从代码推导的长期决策按项目约定用 adr-kit 记录。

## 按任务定位

| 任务             | 入口与联动检查                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 路线、模型、论文 | `data.js` 定义路线，`main.js` 负责路由和页面，`lessons.js` 维护模型 slug 与正文。模型顺序须与 `traces.js` 中的变体和 `experiments.js` 对齐。             |
| 公式与实验       | 公式使用 KaTeX。Mamba 正文在 `mamba-lesson.js`。对照实验从实际计算记录读取结果，检查两个按钮能否恢复正确的输入、模式和步骤。                             |
| 三维交互         | `studio.js` 管理播放和参数，`spatial.js` 管理 Three.js 渲染、镜头和拾取，`model-scenes.js` 定义局部场景，`network.js` 定义全网节点及依赖。               |
| 矩阵与降级       | `tensor-ops.js` 定义计算，`matrix-walk.js` 逐项播放，`tensor-scene.js` 展开注意力。无法使用 WebGL 时保留 `mechanism.js` 的二维原理图。                   |
| 研究笔记         | 在 `notes.js` 登记唯一的 `id` 和 `title`、`topic`、`summary`、`keys`、`render`。验证目录、直接链接、搜索和下一篇。矩阵表达力实验在 `representation.js`。 |

## 保证计算与讲解一致

1. 区分手算示例、训练后的微型网络和预训练模型实测回放。在页面说明输入、简化范围和数据来源。不要用预设动画冒充模型输出。
2. 先核对计算，再改展示。按模型检查 `ssd.js`、`matrix-memory.js`、`ttt.js`、`denoiser.js` 或 `jepa.js`。现有时间轴每轮四帧，修改帧结构时同步检查步骤索引、矩阵播放、全网视图和文章跳转。
3. 输入、参数或权重变化后，核对正文数值、对照实验、图例及测试期望。发现偏差时先查清原因，不要直接改期望值让测试通过。
4. 微型网络权重和参考数据由 `training/` 下的 Python 脚本生成。重训后运行对应的 `check-*.mjs`，检查生成文件差异。不要手改参考数据或提交本地模型缓存。
5. Mamba 的 `mamba-example.json` 记录第 12 层通道 0 的 16 个状态分量。`mamba-network.json` 展示 24 层残差流，每格是 48 个通道的均方根。两种视图的 16 格含义不同。全网数据可用 `.venv/bin/python training/mamba_network.py` 重建。

## 验证与交付

- 文档改动检查路径、命令和链接。只对改动的源文件运行 `npx prettier --check <文件路径>`，避免全仓格式化改写权重 JSON。
- 前端或计算改动运行 `npm run build` 和 `npm test`。后者通过 Playwright 驱动本机 Chrome，会检查并按需启动 5173 端口的 Vite 服务。确认该端口未被其他项目占用。
- 无 Chrome 时仍可构建并运行以下数值核验。说明未执行的浏览器检查。

```sh
for file in training/check-*.mjs; do
  node "$file" || exit 1
done
```

- 修改三维场景后，在桌面和窄屏检查首屏、暂停与恢复、节点点选、镜头接管、参数重算和切换模型。避免横向溢出、布局跳动和卸载后残留动画。尊重减少动态效果偏好。
- 修改 Mamba 推理或快照后运行 `npm run test:mamba`。首次准备环境可运行 `npm run setup:mamba`，需要 uv，且会下载模型权重。普通网页开发不需要此步骤。
- 交付前检查 `git diff --check` 和 `git status --short`，说明实际验证结果与限制。未经明确授权不提交或推送。推送到 `main` 会触发 [站点工作流](.github/workflows/site.yml)，执行数值核验、构建和 GitHub Pages 部署。
