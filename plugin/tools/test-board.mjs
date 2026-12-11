#!/usr/bin/env node
/**
 * A5 错误态自测：直接调用服务端取数逻辑（不经宿主）。
 * 用临时目录造 fixture，不触碰真实票；四类失败必须能区分。
 */
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadBoard } from '../board.js'

const fail = (msg) => {
  console.error(`board FAIL: ${msg}`)
  process.exit(1)
}
const results = []
const record = (name, pass, detail) => {
  results.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}\n      ${detail}`)
}

function makeRepo(sweepSource) {
  const dir = mkdtempSync(join(tmpdir(), 'rdb-fixture-'))
  mkdirSync(join(dir, 'scripts', 'flow'), { recursive: true })
  const file = join(dir, 'scripts', 'flow', 'sweep.py')
  writeFileSync(file, sweepSource)
  chmodSync(file, 0o755)
  return dir
}

const cleanup = []
try {
  // 1) 未配置仓库目录
  const none = await loadBoard({ repoDir: '' })
  record('未配置目录', none.kind === 'not-configured' && /未配置仓库目录/.test(none.message), `kind=${none.kind} message=${none.message}`)

  // 2) 目录不存在（A5.1/A5.2）
  const missing = await loadBoard({ repoDir: '/tmp/no-such-repo' })
  record(
    '目录不存在',
    missing.kind === 'repo-missing' && /无法读取仓库/.test(missing.message) && /目录不存在/.test(missing.message),
    `kind=${missing.kind} message=${missing.message}`
  )

  // 3) 正常 fixture
  const okDir = makeRepo(
    'import json\nprint(json.dumps({"repo":"fixture/repo","generated_at":"2026-12-10T00:00:00Z","groups":[{"key":"doing","title":"开发中","items":[{"number":1,"title":"t","url":"u","labels":[],"held":False}]}]}, ensure_ascii=False))\n'
  )
  cleanup.push(okDir)
  const good = await loadBoard({ repoDir: okDir })
  record(
    '合法 JSON',
    good.ok === true && good.groups.length === 1 && good.groups[0].items[0].number === 1,
    `ok=${good.ok} groups=${good.groups && good.groups.length} prError=${good.prError ? good.prError.kind : 'none'}`
  )

  // 4) A5.5 无 python3：PATH 收窄到不存在的目录
  const noPy = await loadBoard({ repoDir: okDir, env: { PATH: '/nonexistent-bin' } })
  record(
    'A5.5 无 python3',
    noPy.ok === false &&
      noPy.kind === 'python-missing' &&
      /找不到 python3/.test(noPy.message) &&
      /sweep\.py/.test(String(noPy.command || '')),
    `kind=${noPy.kind} message=${noPy.message} command=${noPy.command}`
  )

  // 5) A5.6 401：sweep 因 token 失效失败
  const authDir = makeRepo(
    'import sys\nsys.stderr.write("gh api 失败: HTTP 401: Bad credentials (https://api.github.com/graphql)\\n")\nsys.exit(4)\n'
  )
  cleanup.push(authDir)
  const auth = await loadBoard({ repoDir: authDir })
  record(
    'A5.6 401 认证失败',
    auth.ok === false &&
      auth.kind === 'auth' &&
      /GitHub 认证失败（401）/.test(auth.message) &&
      auth.code === 401 &&
      Boolean(auth.raw),
    `kind=${auth.kind} code=${auth.code} message=${auth.message} raw=${auth.raw}`
  )

  // 6) 超时
  const slowDir = makeRepo('import time\ntime.sleep(3)\nprint("{}")\n')
  cleanup.push(slowDir)
  const slow = await loadBoard({ repoDir: slowDir, timeoutMs: 400 })
  record('超时', slow.ok === false && slow.kind === 'timeout' && /读取超时/.test(slow.message), `kind=${slow.kind} message=${slow.message}`)

  // 7) sweep 非 0 退出
  const badDir = makeRepo('import sys\nsys.stderr.write("boom: config missing\\n")\nsys.exit(3)\n')
  cleanup.push(badDir)
  const bad = await loadBoard({ repoDir: badDir })
  record(
    '非 0 退出',
    bad.ok === false && bad.kind === 'sweep-failed' && bad.code === 3 && /退出码 3/.test(bad.message),
    `kind=${bad.kind} code=${bad.code} message=${bad.message}`
  )

  // 8) 非法 JSON
  const junkDir = makeRepo('print("not json")\n')
  cleanup.push(junkDir)
  const junk = await loadBoard({ repoDir: junkDir })
  record('非法 JSON', junk.ok === false && junk.kind === 'parse', `kind=${junk.kind} message=${junk.message}`)

  // 9) 恢复后正常（A5.5/A5.6 的「修好后重试」路径）
  const restored = await loadBoard({ repoDir: okDir })
  record('恢复后正常', restored.ok === true, `ok=${restored.ok}`)
} finally {
  for (const dir of cleanup) rmSync(dir, { recursive: true, force: true })
}

const failed = results.filter((r) => !r.pass)
console.log(`\n${results.length - failed.length}/${results.length} 通过`)
if (failed.length) fail(`${failed.length} 条失败`)
console.log('board ok')
