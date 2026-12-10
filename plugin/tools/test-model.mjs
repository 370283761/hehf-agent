#!/usr/bin/env node
/**
 * A4/A5 数据通路自测：真实跑 sweep.py --json，再让客户端模块把它转成面板模型，逐项比对。
 * 不启动浏览器、不模拟 DOM（按 references/verification.md 的口径）。
 */
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkgRoot = dirname(here)
const repoRoot = dirname(pkgRoot)
const fail = (m) => {
  console.error(`model FAIL: ${m}`)
  process.exit(1)
}

const raw = execFileSync('python3', ['scripts/flow/sweep.py', '--json'], { cwd: repoRoot, encoding: 'utf8' })
const json = JSON.parse(raw)

let captured = null
globalThis.window = {
  __ModuleLoader__: {
    load(mod) {
      captured = mod
    }
  },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} }
}
const reactStub = {
  createElement: () => null,
  useState: () => [null, () => {}],
  useEffect: () => {},
  useCallback: (fn) => fn,
  useRef: () => ({ current: 0 })
}
await import(pathToFileURL(join(pkgRoot, 'client.js')).href)
if (!captured) fail('客户端没有调用 window.__ModuleLoader__.load')
if (captured.id !== '@local/rd-board') fail(`loader id 不符: ${captured.id}`)
const mod = captured.factory((name) => {
  if (name === 'react') return reactStub
  throw new Error(`客户端 require 了基线之外的东西: ${name}`)
})
const t = mod.__test__
if (!t) fail('客户端未导出 __test__')
if (t.PANEL_ID !== 'rd-board') fail('PANEL_ID 值异常')

// A4：六组 key 与标题
const expectedKeys = ['triage', 'ready', 'doing', 'verify', 'merge', 'hold']
const jsonKeys = json.groups.map((g) => g.key)
if (JSON.stringify([...jsonKeys].sort()) !== JSON.stringify([...expectedKeys].sort())) {
  fail(`sweep 分组 key 不是六组: ${jsonKeys.join(',')}`)
}
const columns = t.columnsFromGroups(json.groups)
let diffTitles = 0
console.log('key       JSON title      面板 title      一致')
for (let i = 0; i < columns.length; i += 1) {
  const same = columns[i].title === json.groups[i].title
  if (!same) diffTitles += 1
  console.log(`  ${columns[i].key.padEnd(8)}${String(json.groups[i].title).padEnd(14)}${String(columns[i].title).padEnd(14)}${same ? 'YES' : 'NO'}`)
}
if (diffTitles !== 0) fail(`标题差异 ${diffTitles}`)
console.log(`A4 标题差异数 = ${diffTitles}`)

// A5：票号集合一致 + hold 叠加不可相加
const fromJson = [...new Set(json.groups.flatMap((g) => g.items.map((i) => Number(i.number))))].sort((a, b) => a - b)
const fromBoard = t.boardNumbers(json.groups)
const diff = fromBoard.filter((n) => !fromJson.includes(n)).concat(fromJson.filter((n) => !fromBoard.includes(n)))
console.log('sweep 票号集合 =', JSON.stringify(fromJson))
console.log('面板 票号集合 =', JSON.stringify(fromBoard))
console.log('差集 =', diff.length === 0 ? 'set()' : JSON.stringify(diff))
if (diff.length !== 0) fail('面板票号与 sweep 输出不一致')
const totalItems = json.groups.reduce((s, g) => s + g.items.length, 0)
const held = json.groups.flatMap((g) => g.items).filter((i) => i.held === true).length
console.log(`A5 六组条目合计 ${totalItems}，去重票号 ${fromJson.length}，held=true ${held}`)
if (totalItems < fromJson.length) fail('叠加关系异常：条目数小于去重票号数')

// 合成 fixture：hold 叠加与去重
const synthetic = [
  { key: 'doing', title: '开发中', items: [{ number: 7, title: 'a', url: 'u', labels: [], held: true }] },
  { key: 'hold', title: '挂起 hold', items: [{ number: 7, title: 'a', url: 'u', labels: [], held: true }] },
  { key: 'ready', title: '待领取', items: [{ number: 8, title: 'b', url: 'u', labels: [], held: false }] }
]
if (JSON.stringify(t.boardNumbers(synthetic)) !== JSON.stringify([7, 8])) fail('去重失败')
if (!(synthetic.reduce((s, g) => s + g.items.length, 0) > t.boardNumbers(synthetic).length)) fail('叠加语义未体现')
console.log('合成 fixture：叠加与去重 ok')

console.log('\nmodel ok')
