# 参与 dsh-blocks

Contributions are welcome — issues with a DSH version + copyable fence, and focused pull requests. 中文为主；English contributors are welcome to open issues/PRs in English.

## 基本原则

- **零运行时依赖**：`client.js` 只向宿主要 `react`。不要引入图表库、CSS 框架、日期库或额外构建依赖；样式只用宿主 `--dsw-*` 变量与少量块内设计变量。
- **样式作用域**：所有选择器以 `.dshb` 开头，颜色/字体/圆角优先取 token；不要在块里写死大面积色值。
- **安全边界**：只用 React 节点渲染模型输出；不要 `dangerouslySetInnerHTML`、不要 `eval`、不要解析 HTML、不要请求网络、不要读别的插件的 DOM。唯一允许的 DOM 读取是宿主给回合/流节点打的 `data-chat-turn`、`data-chat-flow-key`。
- **可见文案**：一律走 `src/locales.js` 的 `dsh-blocks` 命名空间，`zh` 与 `en` 键集必须一致；块里的用户数据不翻译。
- **失败要可解释**：校验失败用 `fail(code, params)`（错误码在 `src/core.js`，文案在 `src/locales.js` 的 `reason.*`），抛出的任何异常都会在 UI 层被兜底为回退，但原因码要准确。
- **上限就是合同**：任何数量/大小上限都放在 `src/core.js` 的 `LIMITS`，并在 `guides/SKILL.md` 写明。
- **可访问性不是可选项**：交互控件要有键盘路径、可见焦点、正确的 `aria-*`；图形要有文字替代（`aria-label` / 数据表）。
- **只改需要改的**：PR 尽量只做一件事；顺手重构请单独开。

## 开发流程

```pwsh
pnpm install
pnpm run build      # src/*.js → client.js（无 bundler）
pnpm run check      # node --check
pnpm test           # core 测试 + jsdom 挂载检查
```

- `client.js` 是生成物，**不要手改**；改 `src/` 后重新 build，并把 build 产物一起提交。
- 源文件是普通 ES 模块语法（只允许 `export function/const`），由 `scripts/build.mjs` 去 `export` 后拼进 `window.__ModuleLoader__.load` 的工厂；新增文件要加进它的列表。
- 没有 JSX/TS 构建：`src/view.js` 用 `React.createElement`。这样 `client.js` 的产物就是最终交付形态，没有 sourcemap/转译步骤。
- 颜色/排版决策请对照 `design/spec.md` 与 `design/index.html`；设计变更同时更新规格。

## 新增一种块类型

1. `src/core.js`：`TYPE_KEYS` 加允许键；`LIMITS` 加上限；写 `buildX(meta)` 校验器（必填/类型/范围/未知字段，返回规范化对象）；注册进 `BUILDERS`。不要接受未知字段。
2. `src/view.js`：写 `XBlock` 组件（纯 `React.createElement`，只引用 `h` 与已有 helpers）；在 `BlockBody` 的 `switch` 与标题类型列表里加上；根元素用 `class="blk blk-x"`；给出合适的语义角色与 `aria-*`。
3. `src/styles.js`：加 `.dshb .blk-x …` 样式（注意窄栏容器查询与暗色/亮色 token）；必要时在窄栏 `@container` 里加规则。
4. `src/locales.js`：补齐 `zh` 与 `en` 新增键（aria 标签、切换按钮文案等）。
5. `guides/SKILL.md`：什么时候用、必填/可选字段、数量上限、最小示例、自检项；顺手更新 README 的十种块表（中英文）。
6. 测试：
   - `test/core.test.mjs`：加一个正向样本 + 至少 3 个坏输入（缺必填、类型错、越界、未知字段），并确认 `parseBlock` 返回正确的 `code`。
   - `test/ui-check.mjs`：挂载新类型，断言类名/DOM 数量、关键 `aria-*`、文本内容；必要时加边界数据。
7. 运行 `pnpm run build && pnpm run check && pnpm test`，全绿再提交。

## 修 Bug

- 先写一个会失败的测试（core 或 ui-check），再修；提交里说明“之前错在哪 / 现在为什么对”。
- 涉及真实 DSH 行为时，在 PR 里写清 DSH 版本（如 0.3.0-rc.3）、复现的围栏、期望与实际；没有实机验证的部分请明说。

## 提交与 PR

- 提交信息建议用简短的祈使句，说明改了什么与为什么。
- 一个 PR 一个主题；附验证命令与结果（哪些是本地跑过的、哪些没跑）。
- 不提交 `node_modules/`、日志、个人截图缓存；不要带凭据或私密会话内容。

## 报告问题

Issue 里请给：DSH 版本与平台、出错的 `dsh-block` 原文（可脱敏）、期望效果、实际现象（最好有截图/控制台信息）、是否用了别的围栏类插件（如 dsh-mermaid）。涉及安全问题的（比如发现能注入 HTML / 读取宿主数据）请先私下联系维护者，不要直接开公开 issue。
