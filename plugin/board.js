import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * 取数逻辑（不依赖宿主 API，可被 Node 直接测试）。
 *
 * 只做两件只读的事：
 *  1. 在仓库目录跑 `python3 scripts/flow/sweep.py --json`
 *  2. 在仓库目录跑 `gh pr list --json ...`
 *
 * 失败必须**分类**返回（kind），不能统一吞成「加载失败」：
 *   not-configured / repo-missing / python-missing / auth / timeout / sweep-failed / parse
 */

export const SWEEP_ARGS = ['scripts/flow/sweep.py', '--json']
export const PR_ARGS = [
  'pr', 'list', '--state', 'open', '--limit', '50',
  '--json', 'number,title,headRefName,baseRefName,isDraft'
]

/**
 * 「最近完成」：独立查询已关闭的票，不改 sweep.py 的语义（它只报未办事项）。
 * 与主查询并行发；失败只降级本区块。
 */
export const CLOSED_ARGS = [
  'issue', 'list', '--state', 'closed', '--limit', '100',
  '--json', 'number,title,closedAt,url'
]

/** 跑一个子进程；永不 reject。 */
export function run(cmd, args, { cwd, timeoutMs = 20000, env }) {
  return new Promise((resolve) => {
    const started = Date.now()
    execFile(
      cmd,
      args,
      { cwd, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8', ...(env ? { env } : {}) },
      (error, stdout, stderr) => {
        const notFound = Boolean(error && (error.code === 'ENOENT' || error.code === 'EACCES'))
        const timedOut = Boolean(error && error.killed)
        resolve({
          code: notFound ? null : error ? (typeof error.code === 'number' ? error.code : -1) : 0,
          stdout: stdout || '',
          stderr: stderr || '',
          ms: Date.now() - started,
          notFound,
          timedOut,
          signal: error && error.signal ? String(error.signal) : null
        })
      }
    )
  })
}

/** 从 gh / sweep 的输出里认出 401（token 失效、未登录、Bad credentials）。 */
export function looksLikeAuth(text) {
  return /\b401\b|bad credentials|requires authentication|authentication failed|gh auth login/i.test(String(text || ''))
}

/** 从错误输出里抽出原始 401 片段。 */
export function authRaw(text) {
  const line = String(text || '').split('\n').find((row) => looksLikeAuth(row))
  return (line || '').trim().slice(0, 200)
}

function firstLine(text, max = 200) {
  const body = String(text || '').trim().split('\n')[0].trim()
  return body.length > max ? body.slice(0, max) + '…' : body
}

/** 校验仓库目录：返回 { repoDir } 或 { error, kind }。 */
export function checkRepo(repoDir) {
  const dir = String(repoDir || '').trim()
  if (!dir) {
    return {
      kind: 'not-configured',
      error: '未配置仓库目录：请在面板顶部填写仓库路径，或修改 cordis.patch.yml 的 repoDir'
    }
  }
  let stat
  try {
    stat = statSync(dir)
  } catch {
    return { kind: 'repo-missing', error: `无法读取仓库：${dir}（目录不存在）` }
  }
  if (!stat.isDirectory()) {
    return { kind: 'repo-missing', error: `无法读取仓库：${dir}（不是目录）` }
  }
  if (!existsSync(join(dir, 'scripts', 'flow', 'sweep.py'))) {
    return { kind: 'repo-missing', error: `无法读取仓库：${dir}（找不到 scripts/flow/sweep.py）` }
  }
  return { repoDir: dir }
}

function fail(kind, message, extra = {}) {
  return { ok: false, kind, code: extra.code ?? null, message, ...extra }
}

/**
 * 取整块看板数据。
 * @param {{ repoDir?: string, pythonBin?: string, ghBin?: string, timeoutMs?: number }} config
 * @param {string} [overrideRepoDir] 面板顶部临时覆盖
 */
export async function loadBoard(config = {}, overrideRepoDir = '') {
  const requested = String(overrideRepoDir || config.repoDir || '').trim()
  const checkedAt = new Date().toISOString()
  const checked = checkRepo(requested)
  if (checked.error) {
    return fail(checked.kind, checked.error, { repoDir: requested, checkedAt, stage: 'repo' })
  }

  const repoDir = checked.repoDir
  const pythonBin = config.pythonBin || 'python3'
  const ghBin = config.ghBin || 'gh'
  const timeoutMs = Number(config.timeoutMs) > 0 ? Number(config.timeoutMs) : 20000
  const sweepCommand = `${pythonBin} ${SWEEP_ARGS.join(' ')}`

  const env = config.env ? { ...process.env, ...config.env } : undefined
  // 三条取数并发：主干（sweep）、开放 PR、最近完成。后两条失败只降级各自区块。
  const [sweep, prRun, closedRun] = await Promise.all([
    run(pythonBin, SWEEP_ARGS, { cwd: repoDir, timeoutMs, env }),
    run(ghBin, PR_ARGS, { cwd: repoDir, timeoutMs, env }),
    run(ghBin, CLOSED_ARGS, { cwd: repoDir, timeoutMs, env })
  ])

  if (sweep.notFound) {
    return fail('python-missing', `找不到 ${pythonBin}，看板需要本地 Python 跑 sweep.py`, {
      repoDir,
      checkedAt,
      stage: 'python',
      command: sweepCommand,
      attemptedDir: repoDir
    })
  }
  if (sweep.timedOut) {
    return fail('timeout', `读取超时（>${timeoutMs >= 1000 ? Math.round(timeoutMs / 1000) + 's' : timeoutMs + 'ms'}）`, {
      repoDir,
      checkedAt,
      stage: 'sweep',
      command: sweepCommand,
      ms: sweep.ms
    })
  }
  if (sweep.code !== 0) {
    const combined = `${sweep.stderr}\n${sweep.stdout}`
    if (looksLikeAuth(combined)) {
      return fail('auth', 'GitHub 认证失败（401），请重新登录 gh', {
        repoDir,
        checkedAt,
        stage: 'sweep',
        command: sweepCommand,
        code: 401,
        raw: authRaw(combined) || `退出码 ${sweep.code}`,
        ms: sweep.ms
      })
    }
    return fail('sweep-failed', `扫票脚本出错（退出码 ${sweep.code}）${firstLine(sweep.stderr) ? ' — ' + firstLine(sweep.stderr) : ''}`, {
      repoDir,
      checkedAt,
      stage: 'sweep',
      command: sweepCommand,
      code: sweep.code,
      stderrFirstLine: firstLine(sweep.stderr),
      ms: sweep.ms
    })
  }

  let data
  try {
    data = JSON.parse(sweep.stdout)
  } catch (error) {
    return fail('parse', `扫票脚本出错（退出码 ${sweep.code}）— 输出不是合法 JSON（${error.message}）`, {
      repoDir,
      checkedAt,
      stage: 'parse',
      command: sweepCommand
    })
  }

  // PR 面板是增强项：gh 缺失/未登录/401 只降级，不影响六组票。
  let prs = []
  let prError = null
  if (prRun.notFound) {
    prError = { kind: 'gh-missing', message: `未找到 ${ghBin} 命令，PR 面板不可用` }
  } else if (prRun.timedOut) {
    prError = { kind: 'timeout', message: `读取 PR 超时（>${timeoutMs >= 1000 ? Math.round(timeoutMs / 1000) + 's' : timeoutMs + 'ms'}）` }
  } else if (prRun.code !== 0) {
    const combined = `${prRun.stderr}\n${prRun.stdout}`
    prError = looksLikeAuth(combined)
      ? { kind: 'auth', message: 'GitHub 认证失败（401），请重新登录 gh', raw: authRaw(combined) }
      : { kind: 'gh-failed', message: `gh 退出码 ${prRun.code}${firstLine(prRun.stderr) ? ' — ' + firstLine(prRun.stderr) : ''}` }
  } else {
    try {
      prs = JSON.parse(prRun.stdout)
    } catch (error) {
      prError = { kind: 'parse', message: `gh 输出解析失败（${error.message}）` }
    }
  }

  // 「最近完成」同样是增强项：失败只让该区块显示「读取失败」。
  let closed = []
  let closedError = null
  if (closedRun.notFound) {
    closedError = '未找到 gh 命令'
  } else if (closedRun.timedOut) {
    closedError = `读取超时（>${timeoutMs >= 1000 ? Math.round(timeoutMs / 1000) + 's' : timeoutMs + 'ms'}）`
  } else if (closedRun.code !== 0) {
    const combined = `${closedRun.stderr}\n${closedRun.stdout}`
    closedError = looksLikeAuth(combined) ? 'GitHub 认证失败（401）' : `gh 退出码 ${closedRun.code}`
  } else {
    try {
      const parsed = JSON.parse(closedRun.stdout)
      // gh issue list 默认按「创建时间」排序；「最近完成」要的是关闭时间。
      // 查询阶段已按创建时间截断，所以查询放宽到 100 条，再本地按 closedAt 降序取前 10。
      closed = (Array.isArray(parsed) ? parsed : [])
        .slice()
        .sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || '')))
        .slice(0, 10)
    } catch (error) {
      closedError = `输出解析失败（${error.message}）`
    }
  }

  return {
    ok: true,
    repo: data.repo,
    generated_at: data.generated_at,
    groups: Array.isArray(data.groups) ? data.groups : [],
    prs,
    prError,
    closed,
    closedError,
    repoDir,
    fetchedAt: new Date().toISOString(),
    timings: { sweepMs: sweep.ms, prMs: prRun.ms }
  }
}
