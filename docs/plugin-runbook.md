# 研发看板插件 runbook

## 1. 形态

普通 DSH 客户端插件（slot 注册），不是工作台包。

- 侧边栏 `sidebar.panellist`：`order: 30`（插件 0 / 自动化任务 10 / 上下文洞察 20）。
- 主内容区 `main`：`key` 与侧边栏的 `id` 引用同一个 `PANEL_ID`，不一致会导致图标点不动。

## 2. 安装

```bash
# 在仓库里
cd plugin && pnpm pack        # 仅用于产物校验，安装不传 tgz
```

安装走插件的 `install_bundle`，`target` 是**绝对包目录**（不是 tgz）：

```
plugin_manager({ action: "install_bundle", target: "/绝对路径/plugin" })
```

- 读返回的 `application`：`applied` 或 `restart-required`；`failed/cancelled` 不通过。
- 不要手写 profile 的 `package.json` / `cordis.patch.yml`，不要在 profile 目录跑 pnpm。

## 3. 重启与确认

- `restart-required` 时由用户手动重启 Harness；插件不自己重启。
- 重启后：侧边栏出现看板图标（在「上下文洞察」之后），点开主区即看板。
- 行是否进入，用 `cordis_inspect_query` 查，不看安装日志。

## 4. 配置仓库目录

优先级：面板顶部输入框（临时，存 localStorage） > `cordis.patch.yml` 的 `repoDir` > 空（报「未配置仓库目录」）。

换仓库只改 `cordis.patch.yml` 那一行并重新安装，或直接在面板里填路径。

## 5. 数据链路

```
面板 → GET /api/rd-board/board
     → 服务端在 repoDir 下跑 python3 scripts/flow/sweep.py --json
     → 同目录跑 gh pr list --json（失败只降级 PR 面板）
```

六个分组标题与条目全部来自 sweep 的 JSON，不硬编码；`hold` 是叠加标记，六组不能相加，用 `held` 或按票号去重。

## 6. 失败态

| 现象 | 原因 | 处置 |
|---|---|---|
| 无法读取仓库：<路径>（目录不存在） | 路径错 / 仓库移动 | 面板内改路径后重试 |
| 找不到 python3 | PATH 里没有 python3 | 装好后重试（面板会显示尝试过的命令） |
| GitHub 认证失败（401） | token 失效 / 未登录 | `gh auth login` 后重试 |
| 扫票脚本出错（退出码 N） | sweep.py 报错 | 按 stderr 首行修脚本 |
| 读取超时 | 子进程超过 timeoutMs | 重试；必要时调大 `timeoutMs` |

失败的刷新**保留上一份数据**，顶部黄条提示，不清空面板。

## 7. 卸载

`plugin_manager({ action: "remove_bundle", target: "@local/rd-board" })`，同样需要重启才完全生效。插件不写业务数据，卸载不影响仓库内容。

## 8. 已知限制

- 无自动轮询、无角标/红点、不可在面板内改状态。
- 视觉验收受限：无已连接认证页面时只验证语法 + manifest + live slot，界面外观需人工确认。
- 客户端不引用宿主 Client 包（`dsh-client-ui-primitives` 等），控件与样式自持，只用 `--dsw-alias-*` 主题 token。
