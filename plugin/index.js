import Schema from '@deepseek-ai/schemastery'
import { loadBoard } from './board.js'

/**
 * 研发看板 —— Host 半边（普通 DSH 插件，不是工作台）。
 *
 * 只注册本插件自己的前缀 `/api/rd-board/`，只读：
 * 在配置的仓库目录跑 `python3 scripts/flow/sweep.py --json` 与 `gh pr list`。
 * 失败一律 200 + `ok:false` + 分类（kind），页面据此渲染错误块，不伪造数据。
 */

export const name = 'rd-board'

/** 只需要 Connection 路由注册表。 */
export const inject = ['connection']

export const Config = Schema.object({
  /** 仓库根目录：sweep.py 所在位置。 */
  repoDir: Schema.string().default(''),
  /** Python 可执行文件名/路径。 */
  pythonBin: Schema.string().default('python3'),
  /** GitHub CLI 可执行文件名/路径。 */
  ghBin: Schema.string().default('gh'),
  /** 单个子进程超时（毫秒）。 */
  timeoutMs: Schema.number().default(20000)
})

const API_PREFIX = '/api/rd-board'

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  })
}

export function apply(ctx, config) {
  const route = (path, handler) => ({
    path: `${API_PREFIX}${path}`,
    methods: ['GET'],
    requestBody: 'buffered',
    async fetch(request) {
      try {
        return await handler(request)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return json({ ok: false, kind: 'internal', code: null, message: `无法读取仓库：${message}` })
      }
    }
  })

  ctx.effect(() =>
    ctx.connection.fetch.register(
      route('/board', async (request) => {
        const url = new URL(request.url)
        const override = url.searchParams.get('repoDir') || ''
        return json(await loadBoard(config, override))
      })
    )
  )

  ctx.effect(() =>
    ctx.connection.fetch.register(
      route('/health', async () =>
        json({
          ok: true,
          name,
          repoDir: config.repoDir,
          pythonBin: config.pythonBin,
          ghBin: config.ghBin,
          now: new Date().toISOString()
        })
      )
    )
  )
}
