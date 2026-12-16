# Beyond Transformer 全站动效精修方案

## Context

参考 genesis-project 前端案例库（258 张技法卡 + "克制优先/布局稳定"设计哲学）优化 beyond-transformer 前端。经与用户确认：**视觉配色风格保持现有暖纸色 + 橙色不变**，重点是细节——布局稳定性、过渡动效、微交互，全站统一升级。

案例库中可直接翻译为原生 CSS/JS 的技法（本项目为 vanilla JS + Vite，无框架，正好对口）：
`svg-path-draw-in`、`blur-enter`、`transition-beats`、`play-when-visible`、`press-scale`、`sliding-pill`、`circle-wipe-hover`、`tap-hit-area-pseudo`、`hover-capability-gate`、`scroll-mask-fade`、`reduced-motion-degrade`、分层阴影 token、`stable-interaction` 原则。

## 硬约束（来自 check.mjs 回归测试）

- 所有 `data-*` 属性、`.cards.list`、`.scrub`、`.netProgress`、`.sceneLegend` 等选择器**不得改名**
- 每页断言 `scrollWidth <= innerWidth`：装饰层不得产生横向溢出
- 入场动画必须有限时长（≤0.5s），**交互元素上不得挂无限循环动画**（Playwright 等元素静止才点击）
- 不改动用户有未提交修改的文件：`studio.js`、`check.mjs`、`network.js`、`mamba.py`、`package.json`、`training/*`

## 改动内容

### 1. 动效基建 — `style.css`
- `:root` 增加 motion token：`--ease-out: cubic-bezier(0.23,1,0.32,1)` 等缓动、时长变量
- 借鉴案例库分层阴影体系（`0 0 0 1px 边环 + 柔影`），适配暖纸色主题，替换现有单层阴影
- 全局 `prefers-reduced-motion: reduce` 兜底（动画压到 0.01ms，降级=直接显示）
- `@media (hover:none)` 退役 hover 位移类效果
- 统一 `:focus-visible` 2px 橙色描边、`::selection` 用橙色 tint

### 2. 卡片示意图自绘 — `visuals.js` + `style.css`
案例库招牌技法 `svg-path-draw-in`：6 条路线的 SVG 示意图（`diagram()`）线条用 `pathLength="1"` + `stroke-dashoffset` keyframes 逐笔绘出，圆点节点按 `--start` 延迟弹入。首次渲染/切筛选时重播。这是最出效果的"招牌动作"，不改任何配色与图形形状。

### 3. 入场节拍 + 滚动渐显 — `main.js` + `style.css`
- Hero 三行（label / h1 / p）用 `blur-enter` 交错入场（`--enter-delay` 错峰）
- 卡片网格逐张交错入场；render() 重建 DOM 天然重播 → 导航切换自带"换场节拍"
- 论文库 `article`、笔记列表、对比表格用 IntersectionObserver `once:true` 滚动渐显（`play-when-visible` 技法）
- 搜索弹窗结果行交错淡入

### 4. 微交互 — `style.css`
- 全局按钮 `:active` 按压缩放（`press-scale`）
- 网格/列表视图开关升级为滑动胶囊（`sliding-pill`，纯 CSS `:has()` 驱动，不动 JS）
- 返回顶部按钮：圆形扩散填充 hover（`circle-wipe-hover`）+ 44px 命中区（`tap-hit-area-pseudo`）
- 导航链接下划线从左生长；卡片 hover 箭头微移 + 标签 chip 用 `color-mix` 上色 + 分层阴影加深
- 筛选 pill hover 着色过渡

### 5. 粘性头部 + 阅读进度 — `index.html` + `main.js` + `style.css`
- 头部改为 sticky 半透明（`backdrop-filter` + 滚动后加边框阴影），教程长页滚动时浮现
- 教程页顶部 2px 橙色阅读进度条（scaleX 随滚动），首页/对比/论文库不显示

### 6. Hero 波纹活起来 — `visuals.js`
现有 `wave()` 是静态一帧。改为 rAF 时间相位漂移的缓慢流动，IntersectionObserver 离屏暂停 + `document.hidden` 暂停（`play-when-visible`），`prefers-reduced-motion` 时保持静态单帧。色板与构图不变。

### 7. 滚动区细节 — `style.css`
- `.scroll`（对比表格）、`dialog section` 底部渐隐 mask（`scroll-mask-fade`）+ 隐藏滚动条
- 对比表格行 hover 着色；kbd 芯片微调

### 8. Studio 深色面板细节 — 仅 `studio.css`
- 离散更新元素加过渡：`.weights i` 高度、`.layerBars` 柱高、`caseSwitch`/`positions` 颜色、`valueTip` 淡入、scrub `done` 态颜色
- **不加**过渡到 `netProgress` 等逐帧更新元素（会拖影，且测试读取其 transform）

## 文件清单

| 文件 | 改动量 | 内容 |
|---|---|---|
| `style.css` | 主力 | token、入场、微交互、头部、hero、弹窗 |
| `studio.css` | 小 | 面板过渡细节 |
| `visuals.js` | 中 | SVG draw-in 属性、波纹动画 |
| `main.js` | 中 | 交错延迟、reveal 观察器、头部滚动态、进度条 |
| `index.html` | 小 | 进度条元素 |
| `representation.css` | 极小 | 笔记列表 hover 细节同步 |

## 验证

1. `npm run dev` 起本地服务，用浏览器实际走查：首页（自绘图、交错入场、波纹动画）、教程页（进度条、studio 细节）、对比/论文库/笔记（滚动渐显）、搜索弹窗
2. `npm test` 全量浏览器回归必须绿（重点：无横向溢出断言、所有点击可达）
3. `npm run build` 构建成功
4. 模拟 `prefers-reduced-motion: reduce` 检查降级为直接显示
