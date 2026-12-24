---
name: dsh-blocks
description: Write dsh-blocks fences in chat replies for callouts, metrics, charts, comparisons, timelines, steps, progress bars, key-value facts, four-quadrant matrices, or enhanced tables.
---

# dsh-blocks

在回复里写一个语言为 `dsh-block` 的围栏代码块，客户端插件会把它渲染成图文块。先给结论和正文；块用来代替一大段数字、步骤或对比，不代替叙述。一次回复通常 0–3 个块。

## 什么时候用

| 想表达什么 | 用哪种块 | 规模 |
| --- | --- | --- |
| 一句需要被看见的结论（完成、风险、注意） | `callout` | 正文 ≤ 600 字 |
| 2–6 个关键数字 | `metrics` | 每项 `label`、`value` |
| 单序列的趋势或对比 | `chart` | 2–24 个点，`bar` 或 `line` |
| 真二选一 | `compare` | 两侧各 1–6 条 |
| 有先后关系的事件 | `timeline` | 2–12 项 |
| 行动步骤 | `steps` | 2–12 项 |
| 目标完成度 / 迁移进度 | `progress` | 1–6 项，`value` 是 0–100 的数字 |
| 环境信息、参数、配置等键值事实 | `facts` | 1–10 行，每行 `label` + `value` |
| 两难决定的四象限 | `matrix` | 恰好 4 格（左上、右上、左下、右下） |
| 需要标题或手机横滑的表 | `table` | 表头 + 分隔行 + ≥ 1 行数据 |

普通小表直接写 GFM 表格（不会被增强）；需要 `caption` 或横向滚动提示时才用 `type: table`。

不要：用块替代正文；一条回复堆很多块；把整份报告塞进一个块；为了好看而编数字。一个助手回合（即对用户的一次回复，含多次步骤）最多渲染 12 个块，单块 ≤ 8 KB（UTF-8）。

## 语法

围栏语言固定写 `dsh-block`。头部是很小的 YAML 子集：

- `key: value`；缩进只用空格（2 或 4 个）；列表项以 `- ` 开头；短的列表项可写流式映射 `- { label: W43, value: 38 }`。
- 值里含 ASCII 逗号 `,`、冒号 `:` 或引号时，整个值加引号（`"…"` 或 `'…'`）；中文标点不影响。
- 数值不加引号；`true` / `false` 是布尔值；不要写行尾注释（`#` 开头的整行注释会被忽略）。
- `callout` 和 `table` 用单独一行 `---` 分隔头部与正文；其他类型不要带正文。
- 正文、要点与说明只支持 `**粗体**` 和 `` `行内代码` ``；不解析 HTML、链接或图片。
- `source` 是**所有类型通用**的可选字段：写数据来源、口径或时间范围；会以一行小字“来源：…”出现在块底部。不确定来源就不要编。
- 字段名写错、缺必填、类型不对或数量越界都会让整块回退成原文并显示一行原因。宁少勿错。

### 两个最容易让整块回退的坑

1. **正文分隔符 `---`**：只有 `callout` 和 `table` 允许在头部之后另起一行 `---` 写正文；其余八种（`metrics`、`chart`、`compare`、`timeline`、`steps`、`progress`、`facts`、`matrix`）**头部写完就闭合围栏，不要写 `---`，也不要在围栏里留任何解释文字**。想补充文字就写在围栏外面。`callout` 与 `table` 的正文里也不要再出现单独一行 `---`（解析器取第一行为准）；表格的 `| --- |` 是分隔行，不受此限制。写错会得到 `body-not-allowed` 或 `missing-body`。
2. **字数与大小上限**：`callout` 正文 ≤ 600 字（含标点与换行，超了报 `too-long`）；单个围栏 ≤ 8 KB UTF-8（报 `too-large`）；一个助手回合最多 12 个块（第 13 个起报 `too-many-blocks`）。需要长内容就拆成多段正文 + 1–3 个短块，不要把整篇报告塞进一个围栏。

## 十种块

### callout · 提示

必填：`title`、`---` 后的正文。可选：`tone` = `info`（默认）、`success`、`warn`、`danger`、`note`。正文支持空行分段与单换行。

````markdown
```dsh-block
type: callout
tone: success
title: 本周发布全部完成
---
4 次发布、0 次回滚，耗时最长的 `search-index` 也只用了 22 分钟。
```
````

### metrics · 指标

必填：`items`（2–6 项，每项 `label`、`value`）。可选：每项 `unit`、`delta`、`trend`（`good` / `warn` / `bad`）、`note`；顶层 `title`。
`value` 是数字或短字符串；超过 7 个字符会降一档字号。`delta` 写带符号的字符串（如 `-53%`、`+1`），箭头按符号显示、数字省略符号；`note` 写比较口径。`delta` 与 `note` 会拼成一行，例如 `-53%` + `note: 较 W43` 显示为“↓ 53% 较 W43”。

````markdown
```dsh-block
type: metrics
items:
  - label: 周均发布耗时
    value: 18
    unit: 分钟
    delta: -53%
    trend: good
    note: 较 W43
  - label: 遗留阻塞
    value: 2
    unit: 项
    delta: +1
    trend: warn
    note: 较上周
source: 发布系统 · 2026-W43–W48
```
````

### chart · 图表

必填：`data`（2–24 个 `{ label, value }`，`value` 必须是非负的有限数字）。可选：`kind`（`bar` 默认 / `line`）、`title`、`unit`、`highlight`（一个 label）、`caption`。
只高亮一个点，`highlight` 必须与某个 `data.label` 完全一致（找不到就不高亮）。0 基线，单序列；没有负值、堆叠、双轴或饼图。`label` 要短且唯一，太长的会截断并以悬停提示显示全文。窄栏自动换紧凑版。宽/窄视图的坐标轴刻度会自动取整。

````markdown
```dsh-block
type: chart
kind: bar
title: 周均发布耗时
unit: 分钟
data:
  - { label: W45, value: 29 }
  - { label: W46, value: 26 }
  - { label: W47, value: 22 }
  - { label: W48, value: 18 }
highlight: W48
caption: 四周内缩短 38%；W45 起灰度窗口固定为 30 分钟。
source: 发布系统 · W43–W48
```
````

图表表头右侧会自动带一个“查看数据”按钮和一个“⋯”更多菜单（菜单里是“导出 SVG”“导出 PNG”）：前者展开图表下方的精确数值表，后两者把当前图表存成文件；这些是插件行为，不用在语法里写。`caption` 写一句解读或口径；`source` 写来源。两者都可以省略。

### compare · 对照

必填：`left`、`right`（各含 `title`、`points` 1–6 条）。可选：每侧 `pick`（布尔）、`badge`、`foot`；顶层 `title`。
`pick: true` 的一侧会浅色高亮，`badge` 也变成绿色调。`foot` 若写成 `标签　值` 或 `标签：值`，标签会自动加粗。只在真二选一时使用。

````markdown
```dsh-block
type: compare
left:
  title: 灰度发布
  pick: true
  badge: 推荐
  points:
    - 先放 10% 流量观察 30 分钟
    - 异常时 1 分钟内可回退
  foot: "回滚窗口　≤ 1 分钟"
right:
  title: 直接全量
  badge: 不推荐
  points:
    - 少一次确认
    - 异常时影响全部流量
  foot: "回滚窗口　10–15 分钟"
```
````

### timeline · 时间线

必填：`events`（2–12 项，每项 `title`）。可选：每项 `time`、`desc`、`state`（`done` / `active` / `pending`，缺省 `pending`）；顶层 `title`。
`time` 建议 ≤ 8 个字符。宽栏横排、窄栏自动转竖排；`active` 点用蓝色强调，最好只有一个。

````markdown
```dsh-block
type: timeline
events:
  - { time: "09:00", title: 冻结代码, state: done }
  - { time: "10:00", title: 灰度 10%, desc: 观察 30 分钟, state: active }
  - { time: "11:00", title: 全量发布 }
```
````

### steps · 步骤

必填：`items`（2–12 项，每项 `title`）。可选：每项 `desc`、`state`（`done` / `active` / `pending`，缺省 `pending`）；顶层 `title`。
序号自动生成；`done` 显示对勾，`active` 用蓝色圆点。标题写动作，说明写对象与判断标准。

````markdown
```dsh-block
type: steps
items:
  - title: 回滚脚本评审
    desc: 周四上午由值班同学确认。
    state: done
  - title: 灰度 10% 流量
    desc: 观察 30 分钟，盯错误率与 P95。
    state: active
  - { title: 全量发布 }
```
````

### progress · 进度

必填：`items`（1–6 项，每项 `label`、`value`）。可选：每项 `tone`（`good` / `warn` / `bad`，给进度条上语义色；缺省用主题蓝）、`note`；顶层 `title`。
`value` 是 **0–100 的数字**（不加引号、不加 `%`），渲染成百分比与细进度条。`label` 与 `note` 支持行内代码/粗体。不要用它表示“步骤完成状态”（那用 `steps`）。

````markdown
```dsh-block
type: progress
title: 迁移进度
items:
  - label: 代码迁移
    value: 80
    tone: good
    note: 剩余 2 个模块
  - label: 数据校验
    value: 45
  - { label: 文档更新, value: 10, tone: warn, note: 还没开始 }
```
````

### facts · 事实 / 键值

必填：`items`（1–10 行，每行 `label`、`value`）。可选：顶层 `title`、`source`。
`value` 可以是字符串或数字（数字会转成文本）；`label` 与 `value` 支持粗体和行内代码。比表格更轻，适合“参数 / 环境 / 结论清单”这类两列事实，不适合多列数据（那用 `table`）。

````markdown
```dsh-block
type: facts
title: 环境信息
items:
  - { label: 运行时, value: "Node 24.22" }
  - label: 插件版本
    value: 0.4.1
  - { label: 配置项, value: "`maxItems: 6`" }
```
````

### matrix · 四象限

必填：`cells`（**恰好 4 个**，顺序固定：左上、右上、左下、右下；每格 `title`）。可选：每格 `points`（≤ 3 条）、`x: { low, high }`（横向轴两端）、`y: { low, high }`（纵向轴两端）；顶层 `title`。
只有四格都给出才渲染；适合优先级判断（重要/紧急）、SWOT 这类 2×2。轴两端标签不必写全，但写了要短。

````markdown
```dsh-block
type: matrix
x: { low: 不紧急, high: 紧急 }
y: { low: 不重要, high: 重要 }
cells:
  - { title: 计划做, points: [学习计划, 定期复盘] }
  - title: 立即做
    points:
      - 线上故障
  - { title: 先放着 }
  - { title: 安排人做, points: [例行报表] }
```
````

### table · 表格

必填：`---` 后的 GFM 表格（表头行、分隔行、至少一行数据）。可选：`caption`、`hint`（布尔；`false` 关闭“左右滑动查看”）。
分隔行里 `---` 左对齐、`---:` 右对齐、`:---:` 居中；每行列数必须与表头一致。单元格支持粗体和行内代码，`\|` 表示字面竖线。表格超宽时会出现横向滚动区（可 Tab 聚焦），只有真的溢出时才显示滑动提示。建议不超过 8 列。

````markdown
```dsh-block
type: table
caption: 本周发布记录
---
| 服务 | 版本 | 耗时 | 结果 |
| --- | --- | ---: | --- |
| web-console | `v3.2.1` | 12 分钟 | 成功 |
| api-gateway | `v2.14.0` | 16 分钟 | 成功 |
```
````

## 写完自检

1. 围栏语言是 `dsh-block`，不是 `yaml` 或 `dsh-block-table`。
2. `type` 是十种之一；必填字段齐全；列表项数量在范围内。
3. `callout` / `table` 有 `---`，其他类型没有。
4. 字段名没有拼错（例如是 `value` 不是 `val`，是 `trend` 不是 `direction`）。
5. 图表 `value` 是未加引号的数字；`label` 唯一；最多一个 `highlight`。
6. 表格每行列数与表头相同。
7. 一次回复（一个回合）里块数不超过 12，单块不超过 8 KB。
8. 写了数字或图表时，能确定来源就加 `source:`；不确定就不要写来源。
9. `progress` 的 `value` 是 0–100 的未加引号数字；`matrix` 的 `cells` 恰好 4 个且顺序为左上、右上、左下、右下。
10. 若工作区里能访问 dsh-blocks 仓库，回复定稿前可运行 `node scripts/validate.mjs <回复.md>`（或把内容从标准输入管进去）预检会被插件渲染的围栏——既包括 `dsh-block` 围栏，也包括无语言标签（或 `text` / `txt` / `plain`）且以 `type:` 开头的普通围栏；退出码非 0 时按输出行号修掉，再发出。
