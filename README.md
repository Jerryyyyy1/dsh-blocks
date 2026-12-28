# dsh-blocks

> 给 DeepSeek Harness（DSH）对话回复用的声明式图文块。在回复里写一段语言为 `dsh-block` 的 YAML 围栏，客户端插件把它渲染成安静、可核查、和正文共用一套主题的块。

中文 | [English](README.en.md)

**GitHub**：<https://github.com/Jerryyyyy1/dsh-blocks> · **Release**：<https://github.com/Jerryyyyy1/dsh-blocks/releases>

![DSH 聊天里的 progress、facts、matrix 三个块（真实窗口截图）](docs/preview-blocks.png)

*真实 DSH 0.3.0-rc.3 聊天窗口截图（2026-12-23）：`progress` / `facts` / `matrix`；[图表表头的“查看数据 / ⋯”工具栏截图](docs/preview-chart.png)。*

## 为什么是围栏

- **是回复的一部分**：块用宿主 `--dsw-*` 主题变量、宿主字体与圆角，亮/暗自动跟随；不写死配色，不画卡片墙。
- **对话记录仍是纯文本**：会话里保存的就是围栏文本；复制、重开、刷新时重新解析渲染，插件不存运行时状态。
- **失败就回退原文**：未知类型、字段名写错、类型不对、数量越界、单块超过 8 KB、一个回合超过 12 块——都显示一行原因 + 可复制的原始围栏，不丢内容、不报红。
- **没有运行时依赖**：`client.js` 只向宿主借用 `react`；不引图表库、不请求网络、不加载远程资源、不用 `dangerouslySetInnerHTML`、不执行 YAML 里的任何内容。
- **按回复宽度自适应**：窄栏靠容器查询重排（指标 2 列、对照上下、时间线竖排、图表紧凑刻度）；中等宽度下 5–6 项指标自动 3 列、7 条以上时间线自动竖排；图表按实测宽度设置 `viewBox`，字号不被画布缩放带偏。

## 十种块

| `type` | 适合什么 | 规模与必填 | 渲染要点 |
| --- | --- | --- | --- |
| `callout` | 一句需要被看见的结论、风险、注意 | `title` + `---` 后正文（≤ 600 字）；可选 `tone` | 左侧图标 + 标题 + 正文；语义色只染图标与底色 |
| `metrics` | 2–6 个关键数字 | `items`（每项 `label`、`value`） | 无卡片底，上下两条发丝线；`delta` 符号转为方向箭头，`trend` 给语义色 |
| `chart` | 单序列趋势或对比 | `data` 2–24 点，非负数字；可选 `kind` `bar`/`line`、`highlight`、`unit`、`caption` | 手写内联 SVG，0 基线，只高亮一个点；表头右侧「查看数据」按钮 + 「⋯」菜单（导出 SVG / PNG） |
| `compare` | 真二选一 | `left`/`right` 各含 `title`、`points` 1–6 条；可选 `pick`、`badge`、`foot` | 一张卡分两列，选中侧浅高亮并给绿色调徽标；窄栏上下堆叠 |
| `timeline` | 有先后关系的事件 | `events` 2–12 项（`title` 必填；可选 `time`、`desc`、`state`） | 宽栏横排时间轴，`active` 点带光晕；窄栏/密集时转竖排 |
| `steps` | 行动步骤 | `items` 2–12 项（`title` 必填；可选 `desc`、`state`） | 序号自动生成，`done` 打勾，`active` 蓝底 |
| `progress` | 目标完成度、迁移进度 | `items` 1–6 项（`label`、`value`：0–100 的数字）；可选 `tone`、`note` | 细进度条 + 百分比；`tone`：`good` / `warn` / `bad`；读屏有 `progressbar` 语义 |
| `facts` | 环境、参数、配置等键值事实 | `items` 1–10 行（`label`、`value`：字符串或数字） | 轻量 `<dl>` 两列，发丝线分隔；`value` 支持粗体与行内代码 |
| `matrix` | 2×2 判断（重要/紧急、SWOT） | `cells` **恰好 4 格**（左上、右上、左下、右下），每格 `title`；可选 `points` ≤ 3 条、`x`/`y` 轴两端 `{ low, high }` | 四格边框卡片；有轴标签时在底部标注横向/纵向 |
| `table` | 需要标题或横滚提示的表格 | `---` 后的 GFM 表格（表头、分隔行、≥ 1 行数据）；可选 `caption`、`hint` | `<figure>` + 标题；横向滚动区可 Tab 聚焦，只有真的溢出才显示“左右滑动查看” |

**通用可选字段**：`title`（块标题；`callout`/`chart` 另有语义，`table` 用 `caption`）、`source`（十种块都支持，渲染为块底部一行小字“来源：…”）。

- 正文、要点、说明、`facts` 的键与值支持 `**粗体**` 与 `` `行内代码` ``；不解析 HTML、链接或图片。
- 完整字段表、逐类示例与写法建议见 **[guides/SKILL.md](guides/SKILL.md)**（它同时是随插件注册给模型的生成指南）。

### 一个例子

````markdown
```dsh-block
type: callout
tone: success
title: 本周发布全部完成
---
4 次发布、0 次回滚，耗时最长的 `search-index` 也只用了 22 分钟。
```
````

更多例子见 [design/index.html](design/index.html)（十种块的设计样张，可直接用浏览器打开）。

## 安装

要求：DSH **0.3.0-rc.3**（`engines.dsh: ^0.3.0-rc.3`）且使用 Web 客户端。本地开发时 `pnpm install` 安装的 profile 用 pnpm，需要可用的 pnpm。

任选其一：

1. 在 DSH 的 **插件** 页选择「添加插件」，指向本目录（本地目录安装会链接该目录，之后改源码、跑构建即可热更新）。
2. 在会话里用 `plugin_manager` 的 `install_bundle`，`target` 传本目录的绝对路径。

安装后：

- 在客户端 `conversation.chat.markdown.fence` 槽里出现 `dsh-blocks/fence`（key `dsh-block`）与 `dsh-blocks/auto`（无 key 的通配 HOC 层，`order: 100`）。
- Host 半边把 [guides/SKILL.md](guides/SKILL.md) 注册成运行时技能 `dsh-blocks`，并在 system prompt 里放一段常驻的短触发说明。模型无需显式调用技能就知道该写哪种围栏；即使模型忘了写 `dsh-block` 语言标签、直接输出以 `type: <已知类型>` 开头的纯围栏，通配层也会在渲染时机械识别并升级成图块。

**热更新开发时**：修改 `src/` → `pnpm run build` → 让 profile 重组一次（例如 `plugin_manager` 对 `include:dsh-blocks` 做 `set_plugin(enabled: true)`）。如果改的是 `guides/SKILL.md`，Host 半边在重新 apply 时才会重新读文件；若只是重组没生效，可 disable → enable 一次。

> 本仓库没有打包好的 registry 包；先以本地目录链接方式使用。若将来发布到 npm，把文件名改成不冲突的包名，再按 DSH 插件包方式安装。

## DIY 设置（v0.5.0）

左侧 **设置 → 图文块**（图标与分区同名）里可以开关与调整：

| 设置项 | 作用 | 生效 |
| --- | --- | --- |
| 十种块开关 | 关闭某类块后，回复里的围栏回退为原文并提示「已在设置中关闭」；系统提示也只列启用的块 | 立即 |
| 配色 `theme` | `auto`（跟随宿主）/ `light` / `dark` | 立即 |
| 每条回复最多块数 | 1–24，默认 12；`scripts/validate.mjs` 发送前校验也读同一份设置 | 立即 |
| 自动识别未标注围栏 | 关闭后不再把无语言标签的 `type:` 围栏升级成图块 | 立即 |
| 注入触发说明 / 注册生成指南技能 | 给喜欢全手动控制提示词的用户 | 重载插件 |

设置保存在 `$DSH_HOME/plugin-settings/dsh-blocks.json`（未设 `DSH_HOME` 时用 `~/.dsh/plugin-settings/dsh-blocks.json`），客户端通过同源 `/api/dsh-blocks/settings` 读写，拒绝跨站请求；不写进插件安装目录，因此更新插件不会覆盖设置。损坏或缺失自动回落默认值。

## 行为与边界

- **流式期间**：显示宿主原始代码块（不解析半截 YAML），该助手步骤 settle 后一次性换成图块。
- **自动识别（v0.4.2）**：通配 HOC 层只升级「以 `type: <十种已知类型>` 开头且通过严格解析」的普通围栏；代码/配置/图表/数学语言（含 `js`、`yaml`、`json`、`math`、`mermaid` 等）、信息串、> 16 KB、流式中的围栏一律原样透传。误套的 ```` ```yaml … ``` ```` 外壳会先剥离；机械纠错还会修掉非正文类型多余的 `---` 和 `callout` 的 `body:` 别名。命中不了时返回宿主原渲染，不报错、不改内容。
- **解析/校验**：头部是自写的 YAML 子集（`key: value`、缩进列表、流式映射/列表、单双引号）。支持整行注释，不支持行尾注释、锚点、标签与多文档。字段写错会被当 `unknown-field` 拒绝，而不是静默忽略。
- **上限**：单块 ≤ 8192 字节；一个助手回合默认最多渲染 12 块（可在「设置 → 图文块」里调到 1–24；按宿主 `data-chat-turn` 分组，找不到时退回 `data-chat-flow-key`）。超出部分回退原文并给原因。
- **国际化**：可见文案走 Client locale 服务的 `dsh-blocks` 命名空间，注册了 `zh` / `en`；块内数据不翻译。涨跌另有视觉隐藏的“上升/下降”文本。
- **暗色**：块内设计变量同时兼容宿主在 `<body>`（实际行为）或 `<html>` 上切换 `data-ds-dark-theme`。亮色下链接与承载文字的蓝色压深到 `#3A6CD9`（对白底 4.85:1）。
- **图表**：只渲染一张按实测容器宽度定 `viewBox` 的 SVG；`highlight` 找不到时不高亮；横轴/数值标签按可用宽度自动抽稀、截断并带 `<title>` 全文；极小正值柱保底 2px。
- **查看数据**：图表表头右侧一枚细边按钮（12px），`aria-expanded` / `role="region"`，展开为图表下方的精确数值表；只对图表出现。v0.4.1 起从图表底部移到表头，和标题/单位同一行，窄栏自动折行。
- **导出（v0.3）**：同一处工具栏的「⋯」菜单里是「导出 SVG」「导出 PNG」。菜单按钮带 `aria-haspopup="menu"` / `aria-expanded`；打开后焦点到首项，`↑`/`↓`/`Home`/`End` 移动，`Esc` 关闭并归还焦点，菜单外点击或 `Tab` 离开关闭。导出时把当前 SVG 克隆出来，把每个元素在宿主下的**计算后**的填充/描边/字号/字体/文字锚点内联，垫一块当前对话表面色的背景矩形；PNG 用 `Image` + 2× `<canvas>` 栅格化。文件名 `dsh-blocks-<标题>.svg|png`。
- **约 102 KB 的 `client.js`**（含样式、十种块与自动识别层），运行期零第三方库。无全局状态；每个块在挂载时解析一次并在 `code`/`streaming` 变化时重算。

### 已知限制

1. 只作用于 **Chat 的助手 Markdown**；侧栏预览、分享页、会话导出走其它管线，会显示原始围栏。
2. 宿主原生 GFM 表格不会被增强——它没有公开的表格渲染钩子；需要标题/横滚提示就用 `type: table`。
3. 一个回合 12 块的上限依赖宿主给每个回合提供的 `data-chat-turn` 属性；宿主未来改掉这个标记时计数会失效（不报错，块仍渲染）。
4. 单序列图表：2–24 点、非负、0 基线；不支持堆叠、双轴、负值、饼图。
5. 不渲染 HTML、链接、图片；`callout` 正文不支持列表。
6. 图表导出在真实 DSH 桌面窗口里的 `a[download]` 落盘、PNG 字体栅格与背景，以及真实聊天里的亮/暗视觉，尚待实机验收（见下“验证状态”）。
7. 接入点是 **0.3.0-rc.3** 的 client slot 与 props；rc 阶段 API 可能变化，升级 DSH 后需要重跑验收。

## 验证状态（2026-12-23）

本仓库能自动跑的部分：

- `node --test test/core.test.mjs`：**19 项**全过。覆盖十个类型样本、YAML 子集、取值范围、未知字段、回退原因码、表格转义/对齐、坐标轴边界（含次正规数与 `Number.MAX_VALUE`）、`source`、字典键对账、机械纠错 `repairBlockSource`。
- `node test/ui-check.mjs`：**26 项**全过。用真实 React 19 + jsdom 挂载 `client.js`：十种块、流式、回退、12 块上限与按回合共享预算、表格溢出提示、各块边界数据、测量宽度下的 `viewBox` 与 560px 断点、数据开关、「⋯」菜单键盘/外部点击、SVG 自包含与 XML 良构、导出文件名/状态、通配自动识别层（普通围栏升级 / 代码与数学透传 / streaming 透传 / 误套 yaml 外壳 / 非法块回退）与两个槽注册选项。**这是组件级挂载检查，不是真实 DSH 页面。** jsdom 里用替身拦截了 `URL.createObjectURL`、`Image`、`canvas.toBlob`、`<a>.click()`。
- `node --test test/validate.test.mjs`：**10 项**全过。`scripts/validate.mjs` 用与客户端相同的 core + 自动识别规则，扫描 Markdown 里的 `dsh-block` 围栏和无语言标签（或 `text` / `txt` / `plain`）且以 `type:` 开头的普通围栏，按行号报出会被回退的原因（含第 13 块起的 `too-many-blocks`），`--json` 可机读、`-` 读标准输入，退出码 1 表示有围栏会回退，用于发前自检或 CI；也能看穿文档里的四反引号外层包裹。仓库内 README / SKILL / 规格中的 12 个示例围栏已用它校验通过。
- 2026-12-23 较难版三组对照实验（20 任务 × 3 组，无指南 / 只用指南 / 指南 + 发前校验）：正常任务的围栏合法率分别为 14.7% / 97.1% / 100%；校验 CLI 额外修复了「每回合第 13 块」的检查。详见 [experiments/2026-12-23-hard-skill-validator/results.md](experiments/2026-12-23-hard-skill-validator/results.md)。
- 在本机已装入 DSH 0.3.0-rc.3 的 `desktop` profile 并实测：`dsh-blocks/fence` 在 `conversation.chat.markdown.fence` 中 active；`dsh-blocks` 技能可被加载且内容为新版；日志无 `dsh-blocks` 报错；用户确认 v0.1 在真实聊天里“观感还行”。
- 2026-12-23 晚用真实桌面窗口刷新（Ctrl+R）后实拍确认：图表表头右侧的「查看数据」与「⋯」工具栏在旧消息与新消息里都正确显示（[docs/preview-chart.png](docs/preview-chart.png)）；`progress` / `facts` / `matrix` 在真实聊天里按预期渲染（[docs/preview-blocks.png](docs/preview-blocks.png)）。
- GitHub Actions 的 `ci` 工作流在推送的提交上全部跑通（最新 `a6b6039`）：冻结锁文件安装 → 构建 → `node --check` → 核心 + 校验 + 组件挂载测试。

**还没有的**：

- 亮/暗两种主题的实拍、200% 缩放、真实流式切换抓帧尚未做。
- 导出按钮在 DSH 桌面 WebView 中的实际下载/保存行为与 PNG 实际观感尚未实机验证。

## 开发

需要 Node ≥ 22 与 pnpm（本机用 24.18 + pnpm 12.3.4 验证；DSH 侧使用 0.3.0-rc.3 的 Web 客户端）。

```pwsh
pnpm install
pnpm run build      # src/*.js → client.js（零依赖拼接）
pnpm run check      # node --check 产物与 Host 入口
pnpm test           # 核心测试 + 校验 CLI 测试 + jsdom 组件检查
node scripts/validate.mjs reply.md   # 可选：发前预检回复里的 dsh-block 围栏
```

- `client.js` 是生成物；改 `src/` 后必须重新 build。
- 源码里没有 JSX/TS；`view.js` 用 `React.createElement`，`core.js` 不依赖 React/DOM，可单独 import 测试。
- `scripts/build.mjs` 只是把 `src/*.js` 按顺序去掉 `export` 后塞进 `window.__ModuleLoader__.load` 的工厂里，**没有 bundler、没有构建依赖**。新增源文件要加进它的文件列表。

目录：

```
dsh-blocks/
  src/core.js        YAML 子集解析、十个类型的校验、GFM 表格、坐标轴
  src/locales.js     zh / en 字典
  src/styles.js      块样式（全部作用域在 .dshb 下）
  src/view.js        React.createElement 组件、图表几何、导出
  src/plugin.js      注册 locale 字典与 fence 层
  client.js          构建产物（勿手改）
  index.js           Host 半边：把 guides/SKILL.md 注册为运行时 skill
  guides/SKILL.md    给模型的生成指南 = 块语法参考
  design/            设计样张、规格、调研备忘（不参与运行时）
  test/              core 测试 + jsdom 挂载检查
  scripts/build.mjs  零依赖构建脚本
  docs/              预览截图与开源维护流程
  experiments/       离线对照实验（指南与发前校验）
  .github/workflows/ci.yml
```

设计文档：

- [guides/SKILL.md](guides/SKILL.md) — 十种块的语法、示例、选择建议
- [design/spec.md](design/spec.md) — 设计规格（视觉规则、token 映射、边界、实现状态）
- [design/RESEARCH-v0.2.md](design/RESEARCH-v0.2.md) — 外部调研：MCP Apps、A2UI 1.0、json-render、可视化研究，以及下一批候选的取舍
- [experiments/2026-12-23-skill-vs-validator/results.md](experiments/2026-12-23-skill-vs-validator/results.md) — 离线试点：skill-only 与 skill + 发前校验各 5 条回复，两臂都 100% 合法（天花板效应，结论与局限见文内）
- [experiments/2026-12-23-hard-skill-validator/results.md](experiments/2026-12-23-hard-skill-validator/results.md) — 较难版三组对照（20 任务 × 3 组）：无指南 14.7%、只用指南 97.1%、指南 + 校验 100%，并据此决定暂不做成常驻 DSH 工具
- [docs/OPENSOURCE-WORKFLOW.md](docs/OPENSOURCE-WORKFLOW.md) — 用 DSH 维护自己开源项目的实测流程（工作树、命令行、PR、发版）
- [CHANGELOG.md](CHANGELOG.md) — 版本记录
- [CONTRIBUTING.md](CONTRIBUTING.md) — 开发约定与新增块类型清单

## 致谢与参考

设计思想受 2026 年生成式 UI 的公开工作启发：声明式组件目录、宿主主题变量、无任意代码执行（MCP Apps、A2UI 1.0、Vercel json-render），以及“由模型自由画图不如人写得好”的可视化研究结论（Miranda-Pena et al., ALTA 2024）。细节与链接见 [design/RESEARCH-v0.2.md](design/RESEARCH-v0.2.md)。

## 许可

[MIT](LICENSE)

## 下一轮建议

两个插件现在都在左侧设置里提供 DIY 分区（**设置 → 图文块**、**设置 → 旅行规划**），设置保存在 `$DSH_HOME/plugin-settings/`，经同源 `/api/*/settings` 读写，更新插件不会覆盖。重载插件后建议在桌面 GUI 实机核对两页的显示与保存；`dsh-blocks` CI 已绿、投稿 PR 正在等评审，`dsh-travel-planner` 的一次性投稿已定时在 2026-12-29 02:00（北京时间）执行。
