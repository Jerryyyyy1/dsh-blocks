# dsh-blocks 设计规格

> 状态：**已按本规格实现并装入本机 profile（v0.4.1，2026-12-23）**。设计样张仍是视觉基准；实现差异与验证边界见 §13，v0.2 的研究依据见 `design/RESEARCH-v0.2.md`。v0.4 新增的 `progress` / `facts` / `matrix` 三块视觉规则在 `src/styles.js` 与本节末的实现说明里；`design/index.html` 已补上三块样张（十种块齐全）。
> 版本：v0.1 · 2026-12 · 对应样张 `design/index.html`

## 1. 它是什么

一个 DSH 的 Web 客户端插件：助手在回复里写一个 ` ```dsh-block ` 围栏，插件把它渲染成一个结构化图文块。第一批七个：提示、指标、图表、对照、时间线、步骤、表格。

设计目标是「块看起来是回复的一部分」，不是嵌在回复里的小广告牌。

**不做**：整页报告（交给会话导出类插件）、自由 HTML/JS、可编辑表单、图片与交付物卡（二期）、嵌入 iframe/外链。

## 2. 接入点（已在已安装版本中核实）

已安装：`@deepseek-ai/dsh-client-ui-chat` · `@deepseek-ai/dsh-client-ui-primitives`，版本 **0.3.0-rc.3**。

`dsh-client-ui-chat` 的 README「Reference previews」一节与 `src/client/chat/ChatView.tsx:122` 写明：

- `ChatView` 把 `renderCode` 传给 Markdown 管线，**每个带语言且有内容的围栏**都渲染到 session 作用域的 hoc slot `conversation.chat.markdown.fence`；`entryKey` 是小写的语言名。
- 层收到的 owner props：`lang`、`code`、`streaming`、`meta`（信息串里语言之后的部分），以及 `children`（默认的纯代码块）。
- 层省略 `children` 表示替换代码块，渲染 `children` 表示在代码块上做装饰。**回退直接渲染 `children` 即可**，不需要自己复制宿主代码块样式。
- Chat 自己用同样机制注册了 `math`、`diff`、`patch` 三层（见 `src/client/fence/register.ts`），照抄它的注册形状：

```js
ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
  name: 'conversation.chat.markdown.fence',
  key: 'dsh-block',                 // 对应 ```dsh-block
  id: 'dsh-blocks/fence',
}, BlockFence))
```

- 层根元素**不要设外边距**，围栏的 block box 负责与相邻段落的间距。
- 层要自己捕获内容相关错误；层崩溃时宿主会把该围栏退化成 `children`，但同一挂载期内它不会再恢复——所以解析、校验、渲染都要自己兜底，绝不抛到 React 之外。
- 适用范围：**Chat 流程内的助手 Markdown**。侧栏预览、分享页、会话导出走别的管线，本期不管（要知道这个边界）。
- 插件形态：`package.json` 声明 `dsh.client`，导出 `./client`，React 由宿主模块表提供，不重复安装、不拉 CDN、不 append 到 `document.body`、不读其它插件的 DOM。
- 流式期间 `streaming` 为真；层必须能渲染不完整内容。

## 3. 语法

````markdown
```dsh-block
type: callout
tone: success
title: 本周发布全部完成
---
4 次发布、0 次回滚。耗时最长的 `search-index` 也只用了 22 分钟。
```
````

- 语法是 **YAML 的轻子集**：`key: value`、缩进列表、`- { label: W43, value: 38 }` 流式映射。可以用 `js-yaml` 的 safe load，也可以自写解析器（推荐先自写，约 150 行，省体积、减注入面）。
- 通用字段：`type`（必填）、`title`（可选）。
- `callout` 用单独一行 `---` 把元数据和正文分开；正文只支持 `**粗体**`、`` `行内代码` `` 与换行，不解析 HTML。

### 3.1 块类型（十种）

| type | 必填 | 可选 | 约束 | 渲染 |
|---|---|---|---|---|
| `callout` | `title`、`---` 后的正文 | `tone`: `info`(默认) `success` `warn` `danger` | 正文 ≤ 600 字 | 左图标 + 标题 + 正文，语义色只染图标与标题 |
| `metrics` | `items` 2–6 项，每项 `label`、`value` | `unit`、`delta`（如 `-53%`）、`trend`: `good` `warn` `bad`、`note` | `value` 为字符串或数；超过 7 个字符降一档字号 | 上下两条线围出的网格，不加卡片底；窄栏 2 列 |
| `chart` | `data` 2–24 项 `{label, value}` | `kind`: `bar`(默认) `line`、`title`、`unit`、`highlight`（1 个 label）、`caption` | 单序列；`value` 为非负的有限数；0 基线；不做负值、堆叠、双轴、饼图（二期） | 手写 inline SVG；只高亮一个重点；窄栏换精简版（少刻度）；`highlight` 找不到时不高亮 |
| `compare` | `left`、`right` 各含 `title`、`points` 1–6 条 | 每侧 `pick`(bool)、`badge`、`foot` | 恰好两列 | 一张卡分两栏，选中侧有语义色徽标；窄栏上下堆叠 |
| `timeline` | `events` 2–12 项，每项 `title` | `time`、`desc`、`state`: `done` `active` `pending` | `time` 建议 ≤ 8 字符 | 左侧时间列 + 节点线；窄栏时间移到标题上方，线保留 |
| `steps` | `items` 2–12 项，每项 `title` | `desc`、`state`: `done` `active` `pending` | 序号自动生成，`state` 缺省 `pending` | 圆形序号/对勾 + 标题 + 说明；窄栏同宽排 |
| `table` | `---` 后的 GFM 表格 | `caption`、`hint`（是否允许「左右滑动查看」提示，默认自动；`false` 关闭） | 建议 3–6 列；列数不设硬上限；超过 8 列建议拆表。提示只在滚动区真的溢出时出现 | 带标题的 `<figure>`，表格横滚区可聚焦 |

**上限**：单块 ≤ 8 KB；一条回复（一个助手回合）最多渲染 12 块，超出部分回退不渲染。实现按宿主的 `data-chat-turn` 回合容器分组（一个回合里的多个助手步骤合并计数），找不到时退回 `data-chat-flow-key`。数字只做展示，不做计算推断（`delta` 的符号显示为箭头，数字本身不计算）。

### 3.2 表格为什么用围栏承载

设计样张里表格画的是 GFM 原生表格，但**实现上改不了它**：宿主的 Markdown 表格没有像围栏那样的公开渲染钩子，要改样式只能命中宿主私有 DOM/类名，违反插件指引。所以规格定为：**原生 GFM 表格保持宿主样式不变；要增强的表写成 `type: table` 的 `dsh-block`**，字段与视觉效果同样张的「表 1」。这会让模型多写一层围栏——在生成指南里明确说明即可。

## 4. 渲染状态与回退

```
streaming: true ───────────────► 渲染 children（原始代码块），不解析半截内容
              完成
settled: 解析 → schema 校验 ──► 通过 → 渲染块
                          └──► 失败 → 一行原因 + 原始围栏代码块（等宽、可复制）
```

- **完整才渲染**：解析失败、未知 `type`、缺必填字段、未知字段、类型不对、超上限、超 8 KB 都回退。回退不丢内容、不报红。
- 失败提示是一行小字（前面一个警示点），格式：`此块未渲染：<原因>。以下为原文，可复制。` 原因码到文案的映射走语言包。
- 流式期间显示代码块是**有意的**：避免图块随半个 YAML 抖动。若后续要骨架，再做。
- 持久化：会话存的是围栏文本本身。刷新、重开、回看都重新解析渲染，插件不存任何运行时状态。

## 5. 外观规则

1. **颜色、字体、圆角全部来自 `--dsw-*`**。亮暗由宿主主题切换，块不注册自己的主题、不写死色值；样张里的 `tokens.css` 只是为了让设计稿离线独立预览，插件内**不复制**它。
2. 同屏只有「纸面」一层表面：正文只在墨色层级里；语义色只表达真实状态；蓝色只给链接、当前步骤、图表里那一个重点。
3. 同屏只有一张卡（对照）；指标只有上下两条线；其余块直接落在正文上。间距 4 步进，圆角只用 4 / 8 / 12 / 16 / 20 五档。
4. 窄栏靠**容器查询**（块根 `container-type: inline-size`，阈值 ~520px）而不是视口媒体查询——聊天栏宽度由布局决定。窄栏下指标 2 列、对照上下、图表换窄版。

### token 映射

| 用途 | token |
|---|---|
| 主/次文字 | `--dsw-alias-label-primary` / `--dsw-alias-label-secondary` |
| 代码块、行内代码底 | `--dsw-alias-markdown-code-block` / `--dsw-alias-markdown-inline-code` |
| 分隔线、发丝线 | `--dsw-alias-border-l1` … `l4` |
| 卡片/Hover | `--dsw-alias-bg-base` / `--dsw-alias-interactive-bg-hover` |
| 成功 / 警示 / 错误 / 当前 / 空闲 | `--dsw-alias-state-success-primary`、`-warn-primary`、`-error-primary`、`-business-primary`、`-idle-primary` |
| 链接 | `--blk-link`（默认取 `--dsw-alias-link`，亮色压深为 `#3A6CD9`） |
| 焦点环 | `--dsw-focus-ring-color` / `--dsw-focus-ring-width` |
| 字体、圆角 | `--dsw-font-family`、`--dsw-radius-sm/md/lg/xl` |

**蓝字对比度**：白底主题下宿主 `--dsw-alias-link` 与 `--dsw-alias-state-business-primary`（`#4176E6`）对白底只有 4.23:1，低于 AA 4.5。插件不改宿主 token，而在块内引入两个设计变量：`--blk-link`（链接文字）与 `--blk-accent-strong`（承载白字的实心蓝，用于当前步骤序号）。二者默认取宿主值，**亮色下覆盖为 `#3A6CD9`（对白底 4.85:1）**；暗色沿用宿主 `deepseek-400`。样张已按此修过。装饰性用蓝（时间线当前点、图表重点柱、对照选中底色）仍用 `--blk-accent`，不承载文字。

字号：最小 12px，正文 14px；样张宽栏只用 7 种字号（12 / 14 / 15 / 17 / 22 / 32 / 46），小标题、表格正文、步骤说明、说明区与版本标签统一到 14px 或 12px 两档。

## 6. 实现结构（建议）

```
dsh-blocks/
  package.json          # dsh.client: { platform: web, inject: [...] }，exports "./client"
  cordis.patch.yml      # 插入插件行
  index.js              # Host 半边：空 apply；以后放 skill / 生成指南
  client.js             # Client apply(ctx)：注册 fence 层、语言包、样式
  src/
    parse.ts            # 围栏 → { type, meta, body }，YAML 子集 + 校验
    schema.ts           # 各类型的字段表、上限、错误码
    blocks/*.tsx        # 七个组件 + 共用原语（图标、文本内联解析）
    chart.tsx           # 手写 SVG：bar/line，宽/窄两套刻度
    styles.css          # 仅 .dshb- 前缀，全部作用域在块根内
  guides/SKILL.md       # 给模型看的语法与用法（见 §7）
```

- 依赖：只依赖宿主提供的 React；图表不引库；YAML 自写子集解析。目标 bundle < 120 KB（min+gzip）。
- 状态：无全局状态；`useMemo` 按 `code` 解析，LRU 缓存 100 条即可。
- 国际化：所有可见文案（含回退原因）走 Client locale 服务，注册 `zh-CN` / `en`。
- 组件要处理：空值、超长 label（截断 + `title`）、`value` 非数、`highlight` 找不到、`points` 为空、图表全 0。

## 7. 让模型会写

插件只负责"会渲染"，还要保证模型"会写"：

- 随包带一份**生成指南**（DSH skill 或规则文档），写清：十种类型、字段、上限、什么时候用什么块、什么时候不用（块不替代正文叙述）。用户可以在会话里启用它，也可以由 preset 挂载。
- 可选：提供 `dsh_blocks_guide` 工具，按类型返回 schema，上下文占用更小；不默认注入系统提示，尊重各 preset。
- 指南里的建议：先给结论再放块；指标 2–6 项；图只在有趋势/对比时用且 ≤ 24 点；对照只在真二选一时用；步骤/时间线不超过 12 项；表 > 8 列时拆表或改用要点。

## 8. 验收清单

**功能**
- [ ] 十种块各至少一个样例正确渲染（设计样张已覆盖十种）
- [ ] 回退样例：未知 type、缺必填、缺 `---` 正文、坏 YAML、`value` 非数、`data` 仅 1 项、`data` 25 项、单块 > 8 KB、单条回复第 13 块
- [ ] streaming 显示代码块，结束切换为图块；中途不闪不跳
- [ ] 刷新页面 / 重开会话后仍渲染（只依赖围栏文本）

**视觉**（亮/暗 × 宽 1440 / 窄 390）
- [ ] 无横向溢出、无叠字、无内容截断
- [ ] 窄栏：指标 2 列、对照上下、图表窄版、时间线/步骤竖排
- [ ] 表格横滚可用，提示文案出现时机正确

**可访问性**
- [ ] 表格滚动区可 Tab 聚焦，有 `aria-label`；滚动容器 `role="region"`
- [ ] 图标 `aria-hidden`，块有语义角色（`figure`/`ol`/`div role="list"`）
- [ ] 对比度：除 §5 已知宿主 token 外均 ≥ AA；暗色已验证
- [ ] 200% 缩放不破版；`prefers-reduced-motion` 下无动效

**性能与隔离**
- [ ] 20 块回复解析 + 首帧 < 50 ms
- [ ] 无任何网络请求；不读写他人 DOM；卸载时移除监听/样式
- [ ] slot 不可用（DSH 升级）时静默不注册，正文仍是普通代码块，控制台无错误

## 9. 里程碑

| 阶段 | 内容 | 出口 |
|---|---|---|
| M0 设计定稿 | 样张 + 本规格 + 评审 | 你点头 |
| M1 骨架与回退 | bundle 打包、fence 层注册、callout/metrics、校验、回退 UI、语言包 | 本机装上一个能回退的版本 |
| M2 其余块 | chart/compare/timeline/steps | 七块齐（除表） |
| M3 表格 | `type: table` | 表 1 视觉对齐 |
| M4 打磨发布 | 暗色/窄栏/对比度/性能/生成指南 | 验收清单全绿 |

## 10. 风险

1. **rc API 会变**：依据的是 0.3.0-rc.3 的 slot 名称与 props。防御式注册、在 `engines.dsh` 声明范围，升级时先跑验收。
2. **只在 Chat 流生效**：分享/导出/侧栏预览里会看到原始围栏——这是可接受的边界，需要的话二期再谈。
3. **主题对比度**：宿主蓝字链接 4.23:1（见 §5），不是插件能单独修的。
4. **块被滥用**：模型拿块替代叙述、一条回复堆十几块。靠指南 + 硬上限 + 用户可关。
5. **安全面**：所有内容都来自模型输出。只用 React 节点渲染，不用 `dangerouslySetInnerHTML`，不执行 YAML 里的任何东西。

## 11. 已拍板（原待拍板项）

1. 表格用 `dsh-block` 承载（§3.2），不碰原生 GFM 表格。
2. §3.1 的数量上限照用，并写成 `src/core.js` 的 `LIMITS` 常量。
3. 生成指南做成随包注册的运行时 skill `dsh-blocks`（Host 半边注册，内容在 `guides/SKILL.md`）。
4. M1 可安装可回退后停下给用户看，再继续 M2–M4；用户于 2026-12-23 指示按推荐方案全做，故已一并实现 M2–M4。

## 12. 文件

- `design/index.html` — 样张；浏览器直接打开。`?state=light|dark|narrow|narrow-dark|src`，或页内右上角切宽度/主题/语法
- `design/dsh-blocks.css` — 样张与组件样式来源（`dsh-blocks/` 前缀类）
- `design/tokens.css` — 宿主 token 的样张副本，仅用于离线预览
- `design/dsh-blocks.js` — 样张交互（切主题/宽度/语法、同步 URL）
- `design/spec.md` — 本文件

## 13. 实现状态与验证边界（v0.4.1）

**实现（M1–M4）**

- 包：`dsh-blocks/`（`package.json` 的 `dsh.client`、`./client` 导出、`packages` 文件列表、`engines.dsh: ^0.3.0-rc.3`）；已通过 `plugin_manager install_bundle` 以本地 link 装入 profile `desktop`，`cordis_inspect` 的 client Slots 里 `dsh-blocks/fence`（key `dsh-block`）active。
- `client.js` 为 `src/core.js` + `locales.js` + `styles.js` + `view.js` + `plugin.js` 的零依赖拼接产物（约 64 KB），运行时只 `require('react')`。
- 十种块 + 回退 + 流式显示原文 + `zh`/`en` 字典 + 每回合 12 块上限（`[data-chat-turn]`，后备 `[data-chat-flow-key]`）+ 表格溢出提示 + `figure`/`region`/`list` 等可访问性角色。
- Host 半边把 `guides/SKILL.md` 注册为运行时 skill `dsh-blocks`（`ctx.inject(['skills'], …)`）。
- 视觉样式从设计样张的块样式移植并加 `.dshb` 作用域；设计稿中样张外壳（topbar/stage/notes、语法揭示、按键）不在插件里。
- v0.2（研究与细节精修）：①图表“查看数据”折叠表（`aria-expanded`、`role="region"`、可聚焦；v0.4.1 起入口移到表头右侧）；②柱/点原生 `<title>` 悬停提示；③通用可选 `source` 行（十种类型，空值/ null 视为未写）；④极小正值柱保底 2px；⑤`text-wrap: pretty`、细滚动条与 `scrollbar-color`、切换按钮与数据区的 `:focus-visible` 环。
- v0.3（图表导出）：图表工具行是「查看数据」+「⋯」更多菜单；菜单里是「导出 SVG」「导出 PNG」（`aria-haspopup="menu"` / `aria-expanded`；打开后焦点到首项，↑↓/Home/End 移动，Esc 关闭并归还焦点，点击外部或 Tab 关闭；选完即关闭）。导出时克隆当前 SVG，把每个元素在宿主下的计算样式（填充、描边、字号、字体、文字锚点等）内联，并垫一块当前对话表面色的背景矩形，生成的 SVG 不依赖宿主 CSS 变量；PNG 用 `Image` + 2× `<canvas>` 栅格化；文件名 `dsh-blocks-<标题>.svg|png`；`role="status"` 播报结果。
- v0.4（十种块 + 开源准备）：新增 **`progress`**（1–6 行，`value` 为 0–100 数字，可选 `tone good|warn|bad` 与 `note`；6px 进度条 + 百分比 + `progressbar` 语义）、**`facts`**（1–10 行 `label`/`value` 的 `<dl>`，发丝线分隔，值支持粗体/行内代码）、**`matrix`**（恰好 4 格，左上→右上→左下→右下；每格 `title` + ≤3 条 `points`；可选 `x`/`y` 轴两端 `{low,high}`，底部标注“横向/纵向：低 → 高”）。同时把组件挂载检查迁入 `test/ui-check.mjs`、补齐 devDependencies 与 `pnpm test`、加 CI 工作流、MIT LICENSE、中英文 README、CONTRIBUTING 与 CHANGELOG；`client.js` 约 95 KB。

**与设计样张有意不同的地方**

- 通用 `title` 字段：callout 与 chart 用作标题；metrics/compare/timeline/steps 若提供 `title` 会显示在块上方；table 用 `caption`。
- table 是通用 GFM 渲染，不复刻样张里 `web-console`/`v3.2.1`/`成功` 那种按数据定制的 `.svc/.ver/.status` 样式；行内代码仍有胶囊样式，首列加粗为主文字色。
- 图表数值标签与横轴标签会按可用宽度自动抽稀/截断（`title` 悬停显示全文）；全 0 数据用 0–4 的占位刻度。
- `note`/`info` 两种 tone 都支持（样式表里有 `note`）。
- 图表表头右侧有一组 12px 细边工具按钮：“查看数据”与「⋯」菜单（默认收起；窄栏折行到标题下方）；展开的数据表仍在图表下方。柱/点带原生提示。它们不对应任何 YAML 字段，零提示词成本。通用 `source` 显示为块底部的 12px 小字（`来源：…` / `Source: …`）。
- 「⋯」打开后是浮层菜单，含「导出 SVG」「导出 PNG」；导出文件的背景取当前对话表面色，所以亮/暗主题导出的图颜色不同。
- chart 只渲染一张 SVG，`viewBox` 宽度取实测容器宽度（≤560 紧凑 / >560 宽版），不再像样张那样同时放 640 与 330 两套；这样 12px 字号不会随画布缩放。窄/宽两套刻度、标签抽稀与截断规则保留。
- 561–780px 时 5–6 项指标排 3 列；561–820px 时 7 条及以上时间线自动竖排；≤560px 与样张一致（指标 2 列、时间线全竖排）。
- 暗色选择器同时支持 `body[data-ds-dark-theme]`（宿主实际挂载位置）与 `:root[data-ds-dark-theme]`（设计样张用的位置）。涨跌方向对读屏暴露“上升/下降”文本。

**已做的验证**

- `node --test test/core.test.mjs`：18 项全过（十种块样本、坏输入、负数拒绝、上限、表格转义与对齐、坐标轴、`source` 校验、新增三块的取值范围与格数、字典键对账）。
- `test/ui-check.mjs`（真实 React 19 + jsdom 挂载，非宿主页面）25 项：十种块、流式、回退、12 块回合上限与独立预算、表格溢出提示、6 项指标、24 点图表、全 0 图表、12 条时间线、12 步、9 列表格、实测宽度下的 `viewBox` 与 560px 断点、图表数据开关与 `source` 行、「⋯」菜单的点击/键盘/外部点击交互、导出触发与自包含 SVG 结构 / XML 良构 / 文件名 / 状态文案全过；无 React 控制台报错。
- 解析基准：20 个 metrics 块约 0.37 ms（Node 24）。
- 安装后反复 `set_plugin` 重组，`dsh-blocks/fence` 一直 active；DSH 日志无 `dsh-blocks` 加载错误；技能目录里出现 `dsh-blocks`。

**尚未验证（必须说明）**

- **真实 Chat 页面里的视觉验收没做成**：本会话没有可用的已登录页面连接，CUA 桌面授权超时；没有截图、没有真实渲染下的对比度/200% 缩放/亮暗切换实拍证据。§8 的视觉与可访问性勾选项不能视为已实测通过。
- 真实流式切换、刷新/重开后的重建、真实宿主 CSS 对块的干扰、`data-chat-turn` 在现网回复结构中的分组，都只在源码/jsdom 层面核对过。
- 接入点是 0.3.0-rc.3 的 slot 与 props，升级 DSH 后需重跑验收。
- 独立 UX 复审提出的 6 项（坐标轴 subnormal 死循环、`body` 暗色选择器、561–760px 指标、读屏涨跌方向、密集时间线、SVG 字号缩放）已修并复测；真实页面里的视觉效果仍未实拍。
- v0.2 的界面（数据开关、来源行、提示）只过了组件挂载测试；用户在上一轮确认了 v0.1 的“观感还行”，但 v0.2 的新增外观尚未经真实聊天截图确认。v0.2 的外部调研与候选取舍见 `design/RESEARCH-v0.2.md`。
- v0.3 的导出在 jsdom 里用替身验证了“按钮 → 生成自包含 SVG → 触发下载 / 走 PNG 编码路径 → 状态文案”；真实浏览器的下载、桌面 WebView 是否放行 `a[download]`、SVG 在 `<img>` 里的字体栅格化都还没实机验证。这是下一步最该用真实图表点一次的地方。
- v0.4 的 `progress` / `facts` / `matrix` 只过了核心与组件挂载测试；尚未在真实 DSH 聊天里实拍，也没有用户视觉反馈。CI 工作流未在 GitHub 上实际跑过；TLS/actions 版本以 GitHub 现状为准。
- v0.4.1 修复：用户在真实聊天里没找到图表的数据开关与「⋯」菜单。把两个入口从图表/说明下方的 12px 小字行移到**图表表头右侧**并加细边框，更易发现（窄栏折行）。仍是组件级测试（25 项）；真实页面里旧消息的 Markdown DOM 可能缓存旧渲染，需要刷新窗口（Ctrl+R）才能看到工具栏；新发出的图表使用新布局。此项实拍仍待用户确认。
- 设计样张 `design/index.html`（十种块）通过设计工作台的 `check_design`：5 屏 × 1440×900 / 390×844 全部通过。
- 2026-12-23 晚在真实 DSH 桌面窗口刷新（Ctrl+R）后实拍确认：图表表头工具栏在旧消息（v0.3 时的图）与新消息里都正常显示；`progress` / `facts` / `matrix` 的实机渲染与样张一致（截图见 `docs/preview-chart.png`、`docs/preview-blocks.png`）。
- 发前校验的离线试点（`experiments/2026-12-23-skill-vs-validator/`）：5 任务 × 2 组、同家族子代理，skill-only 与 skill + validator 均为 10/10 合法围栏、5/5 零回退；B 组全部首轮通过校验。样本太小且任务干净，属天花板效应，不能据此断言校验工具无用或 skill-only 永远正确。
- 较难版三组对照实验（`experiments/2026-12-23-hard-skill-validator/`）：20 任务 × 3 组，正常任务围栏合法率无指南 14.7%、只用指南 97.1%、指南 + 校验 100%；据此维持「指南随包、校验 CLI 保留但不做成常驻 DSH 工具」的决定。实验暴露的 CLI 漏检第 13 块上限已修复。
- GitHub Actions 的 `ci` 工作流在 3 个提交上均成功（含最新 `d309ef9`，Actions 页可查）。
