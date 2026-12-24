# 用 DSH 维护开源项目：实际可行的流程

> 面向的场景：维护 `Jerryyyyy1/dsh-blocks`，以及后续参与或创建的开源仓库。
> 原则：只用已经实测通的通道；不依赖那套实验性变更请求面板。

## 1. 先说清楚那个面板为什么不是主力

DSH 的「变更请求与工作树」套件（`@deepseek-ai/dsh-experimental-forge-bundle`）7 个组件确实都在运行，但它有三个硬约束：

1. 默认同时挂载 GitHub 与 GitLab 提供方；本机没有 `glab`，所以页面顶部会常驻一条「读取 gitlab.com 列表失败：找不到命令」的报错，并把三组列表都盖成 0。我已经在 profile 补丁里加了 `- id: forge-gitlab / disabled: true`，把这条噪音停掉。
2. 它的「代码评审页」读的是代码托管平台上「待我评审 / 我创建的 / 与我有关」的变更请求。目前你的 `dsh-blocks` 是直接推 `main`，没有开启的拉取请求，GitHub 搜索也查不到你名下开放的 PR，所以三个列表为空属于事实，不是故障。
3. 这套功能是实验性的，面向的是「在会话侧栏跟踪 PR/MR、看检查状态和差异」；它不会替你做审查，也不是维护开源项目的必经入口。

所以：**把它当作可选的看板，不作主力。** 维护开源真正靠的是下面这套命令行流程 + 会话里的助手。

## 2. 已经实测通的通道

| 能力 | 命令/工具 | 本机实测 |
| --- | --- | --- |
| GitHub 身份 | `gh auth status` | 已登录 `Jerryyyyy1`，令牌含 `repo`、`workflow`、`read:org`，凭据在 keyring |
| GitHub 接口 | `gh api user`、`gh search prs`、`gh repo list` | 正常 |
| Git 与推送 | `git status`、`git push`、`git tag` | 正常（已配 `http.curloptResolve` 多地址回退，见下） |
| 工作树隔离 | 套件里的 `enter_worktree` / `exit_worktree` 工具与 `worktree` 服务 | 7 个组件运行中，工具可用 |
| 本地仓库 | `D:\DevHub\05_工具\DSH系统优化\dsh-blocks` | 链接到 profile `node_modules\dsh-blocks`，已推到 `main`，标签 `v0.4.1` 对齐 |

网络注意：这台机器的 `github.com` DNS 时通时断，`gh` 走的 `api.github.com` 一直可达。已把全局 `git config http.curloptResolve` 固定到实测可达的多地址列表；若将来 git 推送再次超时，可按同样方法从 `gh api meta` 的 `git` 字段重测一组地址，不要用「gh 能连上」去推断 git 一定能连上。

## 3. 推荐流程：给自己的开源项目做一轮改动

以 `dsh-blocks` 为例：

1. **开工作树，别直接改 main**：在会话里说「开一个新工作树做某功能」，助手调用 `enter_worktree`，当前会话进入独立分支和目录，你的主检出不动。也可用 `git worktree add` 手动做。
2. **改代码并本地验收**：`pnpm run build && pnpm run check && pnpm test`。`dsh-blocks` 的测试覆盖解析、校验、发前校验 CLI 与真实 React 组件挂载。
3. **提交并推送分支**：`git push -u origin <分支>`。
4. **建拉取请求**：`gh pr create --repo Jerryyyyy1/dsh-blocks --base main --head <分支> --title "..." --body "..."`。
5. **让助手做审查**：把 PR 号或改动范围交给会话，要求按「正确性 / 边界数据 / 可访问性 / 安全 / 文档一致性」逐项审，并把结论写成 dsh-blocks 的对照、清单或提示块。我们已经在 `experiments/2026-12-23-hard-skill-validator/` 里验证过助手写这类结构化内容的能力。
6. **看状态、改评审意见、合并**：用 `gh pr checks <号>`、`gh pr view <号>`、`gh pr review`、`gh pr merge`，或在会话里让助手执行并解释结果。合并后 `worktree` 服务在归档会话时会回收干净的工作树。
7. **发版**：`git tag v0.x.y && git push origin v0.x.y`，用 `gh release create` 写发布说明，GitHub Actions 自动跑 CI。
8. **提交后终验**：`node scripts/sync-check.mjs --wait`。它用 `gh api` 比对本地 `HEAD` 与远端分支哈希，再查该提交的 GitHub Actions 最新一次运行状态（`--wait` 最多等 3 分钟 CI 完成）；`--json` 输出机读结果。本地与远端不一致或 CI 未成功时退出码为 1，不必再手工翻哈希和检查页。

## 4. 维护清单（按收益排）

- **每次改动**：跑 `pnpm test`，确认 `scripts/validate.mjs` 校验文档里的示例围栏全绿；改了 `src/` 一定要重新 `pnpm run build`，因为 `client.js` 是交付产物。
- **发版前**：`CHANGELOG.md`、`README.md` / `README.en.md`、`guides/SKILL.md`、`design/spec.md` 四处口径对齐；确认 `main` 与标签指向同一提交；看 GitHub Actions 是否成功。
- **收到 issue / PR**：在会话里贴 issue 或 PR 编号，让助手先用 `gh issue view` / `gh pr view` 读原文，再给「判断、证据、建议动作」三段，不要直接改代码。
- **指南是核心资产**：较难版 60 个独立子代理的实验证明，读没读 `guides/SKILL.md` 把围栏合法率从 14.7% 拉到 97.1%（只用指南）乃至 100%（加发前校验）。维护优先级：指南 > 校验 CLI > 常驻工具。
- **避免**：不要为了「好看」让模型自由写 HTML；不要把 `client.js` 之外的构建依赖引进来；不要把 `http.curloptResolve` 的固定 IP 当成永久事实，它是当前网络下的实测结果。

## 5. 接下来可以直接做的事

1. 给 `dsh-blocks` 提一个真实的小改动，用 `enter_worktree` → `gh pr create` → 会话审查 → `gh pr merge` 完整走一遍，验证这条链路。
2. 如果打算参与 `omdsh-dev/DSH-better-sidebar` 等别的项目，先 `gh repo fork` 或 `gh pr checkout <号>`，后续同样按工作树 + PR 的流程。
3. 若确实需要侧栏看板：现在 GitLab 提供方已禁用，GitHub 已登录，等你有了开放的 PR 后再打开「代码评审」页，噪音会比现在少得多。
