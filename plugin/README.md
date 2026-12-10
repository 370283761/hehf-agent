# @local/rd-board

研发看板：侧边栏一级入口（`sidebar.panellist`，order 30），点开后主内容区显示六组票 + 开放 PR。

数据实时取自仓库内 `scripts/flow/sweep.py --json`；不读静态看板文件，不另拉一套 GitHub API。

## 结构

| 文件 | 作用 |
|---|---|
| `package.json` | 插件清单：`dsh.bundle.patch`、`dsh.client.platform`、`immediately`、`exports["./client"]` |
| `cordis.patch.yml` | 插入 Host 行；`repoDir` 指向被看的仓库 |
| `index.js` | Host 半边：`/api/rd-board/board` 与 `/api/rd-board/health` |
| `board.js` | 取数与错误分类（不依赖宿主，可单独测） |
| `client.js` | Client 半边：slot 注册 + 面板（单文件，只 `require('react')`） |
| `locale/*.json` | 插件标题与描述（英文 / 中文） |
| `icon.svg` | 插件图标 |

## 自测

```bash
node tools/check-package.mjs   # A1/A2/A3/A6/A8/A9.7 静态断言
node tools/test-model.mjs      # A4/A5 数据通路（真实跑 sweep.py）
node tools/test-board.mjs      # A7 五类失败态分类
```

视觉验证按官方 `references/verification.md`：没有已连接的认证页面时只做语法 + manifest + live slot，并如实标「视觉未验证」。

## 已知限制

- 不做自动轮询：打开拉一次 + 手动刷新。
- `gh` 缺失/未登录时 PR 面板降级，不影响六组票。
- `repoDir` 由本机用户填写并作为子进程 cwd，单机单用户场景不做沙箱隔离。
- 六组不是对票的划分：`hold` 是叠加标记，求和会重复计数。
