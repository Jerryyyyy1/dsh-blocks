# dsh-blocks v0.2 研究备忘：回复内图文块下一步做什么

> 2026-12-23 · 调研对象是“对话回复里的结构化图文块”，不是通用仪表盘平台。
> 结论先行：v0.2 不追任意 HTML/iframe，也不加会回写对话的动作按钮；先把“可信、可核查、可读”做扎实，再谈新类型。
>
> 后续进展（2026-12-23 晚）：v0.3 已落地图表导出（SVG/PNG，收在「⋯」菜单）；v0.4 已落地 `progress` 进度块、`matrix` 四象限，并补了候选外的 `facts` 键值块。下一批首选变为：先实机验证导出是否可用，再做「生成前校验工具」的小样本实验。

## 1. 结论

1. 2026 年的生成式界面有两条主流路线：**受宿主约束的声明式组件目录**（A2UI 1.0、Vercel json-render）与**沙箱化的富 UI 资源**（MCP Apps）。两条路线都明确把「组件由宿主提供、模型只能选目录里的东西」当成基本纪律；差别只在渲染自由度。
2. `dsh-blocks` 的 YAML 子集 + 七种固定组件，本质上已经是一个**很小、很严的目录**。它符合路线一的纪律，只是写在 Markdown 围栏里、由 DSH 客户端渲染。没理由为了“看起来先进”改成 iframe 或自由 HTML。
3. 调研里最稳的下一步不是加更多图种，而是把**图形的可核查性**补上：图能一眼看出趋势，但精确值、读屏和“这张图的数据到底抄自哪里”是当前短板。v0.2 因此做了「查看数据」折叠表与通用 `source` 来源行。
4. 下一批候选（尚未做）按推荐顺序：**导出 SVG/PNG** → **`progress` 进度块** → **生成前的校验工具**。不建议做：原生 GFM 表格 DOM 后处理、任意 HTML/JS、会触发模型动作的按钮（DSH 的 fence 层没有对应通道）、堆叠/双轴/饼图、整页报告模式。

## 2. 外部证据

### 2.1 MCP Apps（SEP-1865，状态 Stable 2026-01-26）

- 模型工具通过 `_meta.ui.resourceUri` 关联一个 `ui://` 资源；资源内容是 HTML（`text/html;profile=mcp-app`），在**沙箱 iframe** 里渲染，宿主按声明的 CSP 域名强制放行范围；默认 CSP 是 `connect-src 'none'` 这一类紧约束。
- 宿主通过 `ui/initialize` 的 `hostContext` 下发主题、语言、容器尺寸、设备能力、安全区；视图通过 `postMessage` 上的 JSON-RPC 调工具、发消息、请求切到 fullscreen/pip。
- 这套东西换来完整交互能力，但也带来沙箱代理、权限、审计、消息校验一整套安全成本；规范里专门写了威胁模型（恶意 HTML、越权调工具、数据外泄、钓鱼）。
- 对 `dsh-blocks` 的意义：**主题/容器上下文由宿主给、内容不可信**这两条我们已经在做（`--dsw-*` 变量、容器查询/实测宽度、严格 schema、只渲染 React 节点、无 HTML/JS、无网络）；我们不需要它的自由度，也就不需要付它的安全成本。
- 来源：[SEP-1865 规范（2026-01-26 版本）](https://modelcontextprotocol.org/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp)、[ext-apps 仓库里的 apps.mdx](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx)

### 2.2 A2UI 1.0（Google，2026-11-11）

- 定位是“开放、稳定、跨框架的生成式 UI 协议”：agent **声明**要显示什么，宿主用自己注册的原生组件渲染；组件只能从宿主注册的 catalog 里选，未注册组件在校验阶段失败（第三方 Transition2 用官方 schema 测试集复验过这一条）。
- 1.0 增加了双向函数调用（`callRendererFunction` / `callAgentFunction`，带 `allowedCallers` 运行时校验）、可访问性支持、扩展元数据、跨 catalog 引用。
- Google 宣称数据绑定可在服务端完成，敏感值不必进模型；这是厂商说法，但“界面声明与数据分离”的方向与 JSON UI 规范不冲突。
- 对 `dsh-blocks` 的意义：①**小目录 + 宿主渲染**是对的方向；②A2UI 遇到未知组件是“不渲染”，我们遇到坏块是“回退为原文并给原因”，保留了内容，这是更合适的失败姿态；③它的 1.0 把可访问性放进协议，而我们上一轮才补上涨跌读屏，**可访问性是要补的债**。
- 来源：[Transition2 对 A2UI 1.0 的报道与 schema 复验](https://transition2.ai/news/2026/11/a2ui-1-0-stable-protocol-agent-ui)、[A2UI v1.0 规范](https://a2ui.org/specification/v1.0-a2ui)、[A2UI 协议仓库](https://github.com/a2ui-project/a2ui/blob/main/specification/v1_0/docs/a2ui_protocol.md)

### 2.3 Vercel Labs json-render

- 把“生成 UI”约束成 **JSON 规格 + 组件目录 + 动作目录**；官方说法是 catalog 让生成结果可预测、类型安全，且**不执行任意代码**。
- `SpecStream` 支持边生成边渐进渲染；同一份 catalog 可渲染到 React / Vue / Svelte / Solid / React Native，也有 `@json-render/mcp`、YAML wire format 等包。
- 对 `dsh-blocks` 的意义：①最小目录的思路被主流工具链采用，不必焦虑“YAML 土不土”；②**渐进渲染**是它的卖点，但我们的 host 把整条助手消息的 `streaming` 一起置真，半个 YAML 提前渲染会有抖动，所以仍坚持“完整才渲染”；③它在多目标渲染上的投入提醒我们：**数据（值、单位、来源）与呈现要分层**，方便以后导出。
- 来源：[vercel-labs/json-render README](https://github.com/vercel-labs/json-render)

### 2.4 关于“模型画图”与可访问性的实证研究

- Miranda-Pena 等（ALTA 2024）让 GPT-4 与 Claude-2 针对同一组数据生成可视化，再让人评价其创造力与可访问性。结论是：模型画的图**新颖但不惊喜**，在各个方面都**不如人写的代码**；他们提出的可访问性指标与人的判断一致。
- 对 `dsh-blocks` 的意义：不要指望“让模型自由决定怎么画”就有好图。**限制编码方式**（单序列、0 基线、只高亮一个点、文字标签 ≥12px、数据表兜底）恰恰是在为“人写得出来的好图”收窄空间；这也是我们不做饼图/双轴/堆叠的理由之一——这些更需要人工设计，且对色觉障碍不友好。
- 来源：[Do LLMs Generate Creative and Visually Accessible Data visualisations?（ALTA 2024）](https://aclanthology.org/2024.alta-1.2/)

### 2.5 外围趋势（只列，不据此下结论）

- 2026 年的 GenUI 研究在讨论**个性化**与**用户如何塑造界面**（如 [Efficient Personalization of Generative User Interfaces](https://arxiv.org/abs/2604.09876)、[Elicitive User Interfaces](https://arxiv.org/abs/2609.23642)）。这些工作面向的是持续可变的界面，与“单条回复里的结论块”距离较远；在没有真实使用数据前引入个性化，只会增加变量。
- “产物面板”（Artifacts / Canvas 一类）与“回复内联块”是两个产品面：前者适合长内容、可编辑、可运行；后者适合让一段话更容易被读懂。我们的规格已经明确不做整页报告（交给会话导出类插件），这轮调研没有理由推翻它。

## 3. 需求侧推断：用户在哪一步卡住

插件刚发布，没有埋点，也没有用户研究样本。下面是从对话协议与代码路径推出的判断，不是数据结论：

| 场景 | 现在的用户体验 | 缺口 | 对应动作 |
| --- | --- | --- | --- |
| 流式生成 | 显示原始 YAML 代码块，结束后切成图块 | 等待期间看到代码；这是有意的取舍（避免半个 YAML 抖动） | 不改；若要改需 host 提供“该围栏已闭合”信号 |
| 用户想读精确值 | 图上只有部分值标签，24 点图只剩高亮值 | 图上读不全/读不准 | 自定义 tooltip（悬停） + “查看数据”表（键盘/读屏） |
| 用户想核数据出处 | 只有 `caption` 可以写口径 | 图和数字没有来源落点 | 通用 `source` 行 |
| 读屏/键盘用户 | 角色与 aria-label 有，但图的数值只能听摘要 | 精确值不可达 | “查看数据”表 + 可聚焦 `region` |
| 手机上 6 项指标 | 2 列，尚可 | 中间宽度（561–780）曾挤成 6 列 | 3 列断点（0.1.x 已修） |
| 用户想贴到文档 | 只能截图 | 没有导出 | 候选：导出 SVG/PNG |

## 4. v0.2 已落地

- **图表“查看数据”**：表头右侧的细边按钮（v0.4.1 前在图表底部），`aria-expanded` 反映状态；展开为两列表格（标签 / 数值与单位），`role="region"`、`tabIndex=0`、`aria-label="{title}的数据"`；只对 chart 类型出现；不写进语法，零提示词成本。
- **原生 tooltip**：每个柱/点带 `<title>`（如 `W48：18 分钟`）；柱高对极小正值保底 2px，避免在量级差大的数据里“看不见”，精确值仍在 tooltip 与数据表。
- **通用 `source`**：七种块均可选；字符串非空校验；渲染在块底部；空值/null 视为未写；无来源不显示行。
- **细节**：`text-wrap: pretty` 减少孤字；表格滚动区与数据表的细滚动条；按钮/数据区的 `:focus-visible` 环；`prefers-reduced-motion` 下关闭过渡。
- **落地验证**：`node --test test/core.test.mjs` 15 项；挂载检查 21 项（含数据开关的展开/收起、`aria-expanded`、6 行数据、`source` 行）。真实聊天里只拿到了用户上一轮的“观感还行”口头反馈，这一轮新增的界面尚未实拍。

## 5. 候选与取舍

| 候选 | 依据 | 价值 | 成本/风险 | 结论 |
| --- | --- | --- | --- | --- |
| 图表“查看数据” | 可访问性研究；MCP Apps 也强调 host 提供辅助上下文 | 高：精确值、键盘、读屏 | 低：纯客户端状态 | **v0.2 已做** |
| `source` 来源行 | 可信/审计是协议设计的共同关注 | 中高：可核查 | 低：一个可选字段 | **v0.2 已做** |
| 导出 SVG/PNG | json-render 有 image renderer；MCP Apps 未来考虑 screenshot/preview | 高：可贴进文档/PPT | 中：Blob 下载在桌面 WebView 的权限未验证；PNG 需栅格化与字体处理 | **v0.3 首选**；先做 SVG，再做 PNG |
| `progress` 块（进度条/目标） | 里程碑与长任务里常见 | 中：补上“进度”这一常用语义 | 中：多一种类型 = 多一份提示词与测试负担 | 候选，等真实使用需求 |
| `dsh_blocks_validate` 工具 | 结构化生成的常见做法：先校验再输出 | 中：减少回退；省 token | 中：多一个工具、多一轮调用 | 小样本实验后再定 |
| 渐进渲染（流式画图） | json-render SpecStream、MCP Apps partial input | 中：少等几秒 | 高：host `streaming` 粒度太粗，容易抖动 | 不做，除非 host 提供闭合信号 |
| 动作按钮（回写对话/调工具） | MCP Apps 的 `ui/message`、A2UI 双向调用 | 未知 | 高：fence 层没有对应通道，安全面扩大 | 不做 |
| 原生 GFM 表格后处理 | 无公开钩子 | 中 | 高：依赖宿主私有 DOM，升级易碎 | 不做（维持 0.1 的决定） |
| 新图种（堆叠/双轴/饼图） | 实证研究显示模型自由画图不如人；饼图/双轴可读性差 | 低 | 中 | 不做 |
| 整页报告/画布模式 | 产物面板类产品 | 低（已有导出类插件） | 中 | 不做，保持范围 |

## 6. 建议的下一步实验（如果有人力做研究）

1. **读图任务**：同一份 6 点/24 点数据，两组分别为“只有图”和“图+展开数据表”，让受试者回答“W47 的值是多少”“哪两点差最大”。记录正确率与用时。预期：数据表不降低趋势判断，显著提高精确值任务；也可能暴露 24 点图 x 轴标签抽稀的边界。
2. **来源行的可信度与噪音**：同一张图加/不加 `source`，问可信度评分与“是否显得啰嗦”。如果来源行只增加噪音而无信任收益，就把它收缩到 chart/metrics 两类。
3. **指南 + 校验工具**：让模型针对同一批 20 个真实问题写块，对比“只用 skill”与“skill + 生成前校验”的首轮合法率与回退原因分布。先离线做，不动线上。
4. **不要做的度量**：在没有用户同意的情况下加埋点。用离线样本与用户主动反馈。

**试点结果（2026-12-23）**：按上面第 3 条做了一次小规模试点（5 任务 × 2 组，同家族子代理）——skill-only 与 skill + validator 都是 10/10 合法围栏、5/5 零回退，B 组每条回复的校验都是首轮通过。结论是**天花板效应**：这批任务太干净，测不出校验的收益，也没有测到它的成本；需要更难/更脏/更长的任务才有信息量。详见 `experiments/2026-12-23-skill-vs-validator/results.md`。

**较难版三组对照（2026-12-23）**：20 个更难任务 × 3 组（无指南 / 只用指南 / 指南 + 发前校验）。正常任务 34 个围栏的合法率：无指南 14.7%、只用指南 97.1%、指南 + 校验 100%。指南是决定性变量；发前校验把最后一个 `too-long` 回退消掉，对应 28 次额外校验调用，边际很小，**暂不做成常驻 DSH 工具**。实验还暴露并修复了校验 CLI 未检查「每回合第 13 块」的缺口。详见 `experiments/2026-12-23-hard-skill-validator/results.md`。

## 7. 参考清单

- MCP Apps SEP-1865（Stable 2026-01-26）：<https://modelcontextprotocol.org/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp>；规范源码：<https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx>
- A2UI 1.0 报道与 schema 复验：<https://transition2.ai/news/2026/11/a2ui-1-0-stable-protocol-agent-ui>；规范：<https://a2ui.org/specification/v1.0-a2ui>；协议文档：<https://github.com/a2ui-project/a2ui/blob/main/specification/v1_0/docs/a2ui_protocol.md>
- Vercel Labs json-render README：<https://github.com/vercel-labs/json-render>
- Miranda-Pena et al., ALTA 2024：<https://aclanthology.org/2024.alta-1.2/>
- Google 开发者博客原文：<https://developers.googleblog.com/en/a2ui-10-build-delightful-fast-reliable-agentic-experiences/>（本机直连超时，引文经 Transition2 转述与 A2UI 规范仓库交叉核对）
