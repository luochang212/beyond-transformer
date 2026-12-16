# AGENTS.md：Beyond Transformer

## 这个仓库是什么

**Beyond Transformer** 是一份中文交互式大模型架构教程。纯静态站点：Vite 构建，无后端，运行时不依赖 Python 或大模型权重，可直接部署（当前部署在 GitHub Pages）。

内容覆盖 6 条技术路线 × 每路线 2 个模型（共 12 个模型页），外加架构对比、论文库、研究笔记：

| 路线 id                  | 模型 slug                        |
| ------------------------ | -------------------------------- |
| `ssm` 状态空间模型       | `mamba` · `mamba-2`              |
| `rnn` 现代循环网络       | `rwkv-7` · `xlstm`               |
| `linear` 线性注意力      | `gated-deltanet` · `kimi-linear` |
| `ttt` 测试时训练         | `ttt-linear` · `ttt-mlp`         |
| `diffusion` 扩散语言模型 | `llada` · `illada`               |
| `jepa` 联合嵌入预测      | `llm-jepa` · `vl-jepa`           |

每个模型页提供：三维计算空间（可拖动/缩放/点选节点）、全网视图（计算路径纵深图）、原理图、矩阵展开与逐项计算、对照实验，以及 KaTeX 公式正文。所有教学计算都在浏览器里用 JS 现场复算；少量 `*.json` 是离线训练的教学权重或推理快照。

**开发意图与工作原则的单一来源是 [`docs/intent.md`](docs/intent.md)**；本文件描述仓库事实与硬契约，冲突时以 `docs/intent.md` 为准。

## 技术栈与命令

- Node.js ≥ 22.12、npm；Vite 8；原生 ES Modules（无框架）；three.js（仅实验室内动态 import）；KaTeX；lucide；prettier（dev）。
- 浏览器测试用 `playwright-core` 驱动**本机 Chrome**（`channel: "chrome"`）。

| 命令                  | 用途                                                             |
| --------------------- | ---------------------------------------------------------------- |
| `npm run dev`         | 启动 Vite 开发服务（默认 5173）                                  |
| `npm run build`       | 构建静态站点到 `dist/`                                           |
| `npm run preview`     | 预览构建结果                                                     |
| `npm test`            | `node check.mjs`：数值核验 + 全站浏览器回归                      |
| `npm run format`      | prettier 格式化（见下方「验证」注意事项）                        |
| `npm run setup:mamba` | 可选：下载并校验 Mamba-130M 权重到 `.model/`（约 517 MB，需 uv） |
| `npm run test:mamba`  | 可选：`verify_mamba.py` 逐层核验 Mamba 推理与正文算例            |

**CI**（`.github/workflows/site.yml`）：push 到 `main` 时跑 5 个纯数值核验（`training/check-*.mjs`）→ `npm run build` → 部署 `dist/` 到 GitHub Pages。浏览器测试不在 CI 中，本地必须跑。

## 目录结构与模块职责

```
index.html            页面骨架：header / main / footer / 搜索 dialog / #progress
main.js               hash 路由与页面渲染；搜索；滚动进度条与 reveal 观察器
style.css             全局浅色主题、design token（:root）、动效与响应式
visuals.js            首页 hero canvas 波纹 + 6 条路线卡片 SVG 示意图
lab.js                arXiv 追踪链接生成
data.js               routes：6 条路线的名称/颜色/代表模型/对比字段/论文（11 篇）

lessons.js            slugs 映射（route id → 两个模型 slug）+ 各模型正文模板，渲染 KaTeX
mamba-lesson.js       Mamba 长正文（含与 mamba-example.json 对应的数字）
experiments.js        每个 slug 的对照实验定义（lead/cases/labels/trials/桥接链接）
notes.js              研究笔记目录、搜索、列表与渲染；内含 ssd-chunks 笔记
representation.js     representation 笔记的交互实验（向量符号记忆）
representation.css    笔记样式（fieldnote / noteList / bitlab）

traces.js             纯函数：trace(id, p, alt, xs, seed) 生成各模型的 frames
ssd.js                Mamba-2 单头 SSD 计算与 ssdView
matrix-memory.js      训练记忆单元 recall / 手算参数 / memoryView / matrixControls
matrix-walk.js        手算模式的 SVG 步进教程（walk）
ttt.js                TTT 内层更新 learner 与 learnerView
denoiser.js           双向去噪网络前向、上下文、predictionView（读取 denoiser.json）
jepa.js               LLM-JEPA / VL-JEPA 前向、visualFeatures 与控件
replay.js             载入 mamba-example.json 生成实测回放 frames

studio.js             交互面板控制器 mount(el, id, alt, cases)：播放/逐步/参数/对照实验/模式切换
spatial.js            three.js 场景与交互（拖动、点选、镜头、全网/逐步/回退），动态 import
model-scenes.js       12 个模型的 3D 计算图场景（build 按 id/alt 分派）
network.js            networkGraph（各模型全网节点）+ networkScene（3D 全网播放场景）
mechanism.js          原理图模式的 SVG 渲染
tensor-ops.js         矩阵展开/逐项计算的运算步骤
tensor-scene.js       注意力场景（attentionScene）
studio.css            深色实验室面板样式

training/*.py         教学权重训练脚本（denoise / ttt / memory / jepa / mamba_network）
training/check-*.mjs  纯 Node 数值核验：浏览器算法 vs PyTorch 参考 JSON
*.json                教学权重/参考快照：denoiser/jepa-weights/memory-weights/ttt-weights/
                      mamba-example/mamba-network
mamba.py              Mamba-130M 推理与逐层重放封装（需 .venv + .model）
verify_mamba.py       Mamba 逐层核验 + 算例校验（npm run test:mamba）
setup.py              Mamba 权重下载与 SHA-256 校验
check.mjs             全量回归入口（见下）
docs/intent.md        开发意图与工作原则（权威）
docs/hero.webp        README 首图
```

**路由约定**（`main.js` 的 `render()`，基于 `location.hash`）：

- 空 hash → 首页路线图谱（卡片目录、筛选、网格/列表视图）
- `#compare` 架构对比；`#papers` 论文库；`#notes` 笔记目录；笔记 id（如 `#ssd-chunks`、`#representation`）
- 模型 slug（如 `#mamba`、`#mamba-2`）→ lesson 页；`slugs[routeId][variant]` 决定 `alt`（0/1）

## 数据与数值契约（改计算前必读）

- **frames 契约**：`trace` / `recall` / `ssd` / `learn` / `jepa` 等返回的 `frames` 长度必须是 4 的倍数（每轮 4 帧 = 4 个阶段）；帧含 `{ name, values, formula, explain, before, after, round }`；后一帧的 `before` 必须严格等于前一帧的 `after`；数值必须有限（字符串仅用于字面量步骤）；扩散模型帧带 `predictions` / `result`。`check.mjs` 顶部会断言这些不变量，范围覆盖每个路线的两个模型和多个参数点。
- **参数唯一声明点**：`traces.js` 的 `inputs`、`variants`、`parameters`（名称/默认/上限）是 UI 控件、正文与测试共同依赖的事实源。改参数范围/默认值要同步 `lessons.js`、`experiments.js`、`check.mjs` 的黄金断言。
- **模型分支**：`studio.js` 通过 `measured`（Mamba 实测回放）、`trained`（`matrix-memory` 的 rwkv7/mlstm/gdn/kda 训练记忆）、`mask`（diffusion 遮盖）、`ttt`、`kind` 等状态特判不同模型；新增行为时先看这些分支，不要假设所有模型走同一条路。
- **教学数字的多重来源**：
  - 教学权重 JSON 由 `training/*.py` 重新训练时覆写（同时覆写对应 `*-reference.json`）；
  - 正文里的具体数字（`lessons.js`、`experiments.js`、`mamba-lesson.js`）部分**没有**测试断言覆盖，重训后必须逐项人工核对；
  - `check.mjs` 的黄金断言逐条比对浏览器计算值，重训后先跑 `npm test`，按失败信息更新数字；
  - `mamba-example.json` 无再生脚本：`verify_mamba.py` 会校验并打印 `Lesson example` 观测值，`mamba-lesson.js` 的数字需对照该打印手工更新；`mamba-network.json` 由 `training/mamba_network.py` 生成。
- 运行时不得引入 Python 或大模型权重依赖；`dist/` 必须保持纯静态可用。

## 验证

改完代码后至少运行：

```sh
npm run build
npm test
```

`npm test`（`check.mjs`）包含三层：

1. **纯数值核验**：`training/check-jepa/ssd/memory/ttt/denoiser.mjs` 逐元素对比 JS 与 PyTorch 参考值（CI 也跑这层）。
2. **trace 不变量**：帧数、有限值、前后衔接、具体黄金值。
3. **浏览器回归**：自动检测 `http://localhost:5173`（试 localhost/127.0.0.1/::1），没有则用 `node_modules/vite/bin/vite.js --port 5173 --strictPort` 拉起；随后用本机 Chrome 在 1360×910 与 390×910 两种视口遍历全部 12 个模型页 + compare + papers + 首页 + notes，点击各模式/步骤/参数控件，断言页面无 JS 错误（`errors` 为空）、无 `NaN|undefined` 文本、每页 `document.documentElement.scrollWidth <= innerWidth`。末尾还有：禁用 JS 壳页检查（无 JS 时 nav 无下划线、footer 隐藏）、320px 回退页（**abort `**/spatial.js*`** 后验证原理图回退与实测算例）、响应式宽度扫描（1360/1024/960/768/390/320）。

维护测试时的注意事项：

- **浏览器测试依赖 DOM 契约**：`.card`、`.studio`、`.scrub`、`.netProgress`、`.sceneLegend`、`.netInfo`、`.layerBars`、`.captions span`、`.valueTip`、`[data-action]`、`[data-stage]`、`[data-round]`、`[data-frame]`、`[data-case]`、`[data-trial]`、`[data-example]`、`[data-pick]`、`[data-group]`、`[data-view]`、`[data-phase]`、`[data-walk]` 等选择器不要改名或删除。
- 测试期间**不要编辑源码**：Vite 热重载会重载页面，打断正在跑的浏览器测试，表现为偶发超时/无规律报错。
- 测试断言 `scrollWidth <= innerWidth`：装饰元素/动效不得造成横向溢出。
- 不要给交互元素挂无限循环的 CSS 动画，否则 Playwright 等待元素「稳定」会超时。
- prettier：保持改动文件通过 `npx prettier --check <files>`；不要对整个仓库跑 `npm run format`（历史权重 JSON 等并不在 prettier 管理范围内，批量改写会污染 diff）。
- 无本机 Chrome 时只能跑 `training/check-*.mjs` 数值层；如实说明哪些没验证。

## 常见任务指引

- **修改某个模型的演示或正文**：按 `data.js`（route）→ `lessons.js`（`slugs` + 正文）/`experiments.js` → `traces.js`（若涉及计算/参数）→ `studio.js`（模型特判）→ `model-scenes.js`（3D 图）→ `network.js`（全网节点）的顺序检查；几何/交互改动后跑 `npm test` 并实际浏览器走查。
- **新增路线或模型**：需要同步 `data.js` 的 routes（含论文数组）、`lessons.js` 的 `slugs` 与正文、`experiments.js`、`traces.js` 的 `variants`/`parameters`/`trace` 分支、`model-scenes.js` 的 `build` 与场景函数、`network.js` 的 `networkGraph` 分支、`check.mjs` 的模型断言与黄金值；若涉及训练权重，补 `training/` 脚本与 `training/check-*.mjs`；首页卡片、对比表、论文库都从 `routes` 派生，无需手改。
- **改样式/动效**：设计 token 在 `style.css` 的 `:root`（`--ease` / `--ease-soft` / `--accent` / `--line-soft`）；动效必须有 `prefers-reduced-motion` 降级（降级 = 直接显示终态）；hover 位移类效果在 `@media (hover: none)` 退役；优先用 `translate` / `scale` / `opacity` 等不引起布局抖动的属性。品牌色保持暖纸色 + 橙色体系，不引入新主色。
- **新增研究笔记**：在 `notes.js` 的笔记数组登记 `id`、`title`、`topic`、`summary`、`keys`、`render`；目录页、搜索、下一篇链接会自动更新；交互样式放 `representation.css`。
- **重训教学权重**：运行对应 `training/*.py`（需 `.venv` 内 PyTorch），再跑对应 `node training/check-*.mjs`；随后按上一节同步正文与 `check.mjs` 中的数字。

## 工作方式与硬约束

以下摘自并服从 [`docs/intent.md`](docs/intent.md)（有疑问以原文为准）：

- **不允许代码注释**：用更精确的命名和测试代替注释。
- **用最少的代码解决问题**：不加没人要的功能、抽象、兼容层或可配置性。
- **直接破坏式更新**：不为旧数据格式或错误历史版本打补丁。
- **宣称完成前先验证**：没跑过就不要说跑过了；无法验证时如实说明。
- **不擅自 commit**：未经用户明确允许，不得执行 `git commit`。
- **美学与优雅很重要**；优先使用最新稳定版依赖；非必要不用 Docker（构建太慢）。
- **一致性的哲学**：决策变化时找出所有依赖它的地方一并更新。
- **质量门禁只保留有意义的**：干扰大于贡献的门禁直接删掉。
- **关键决策**用 adr-kit 记录（只记重大、不易腐烂、无法从代码直接推出的决策）。

语言约定：教程正文、文档、Git 提交信息使用**中文**；代码标识符与配置使用**英文**。提交信息遵循 `<type>: <中文概述>`（如 `feat:` / `fix:` / `docs:` / `chore:` / `test:`）。
