#!/usr/bin/env node
/**
 * A1/A2/A3/A6/A8/A9.7 静态自测（无外部依赖）。
 * 只做能自动判定的部分；视觉与安装后的可见性按 references/verification.md 如实留白。
 */
import { readFileSync, statSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const fail = (m) => {
  console.error(`FAIL: ${m}`)
  process.exit(1)
}
const ok = (m) => console.log(`ok  ${m}`)

// ── A1 manifest ────────────────────────────────────────────────
const dsh = pkg.dsh || {}
if (!dsh.bundle || !dsh.bundle.patch) fail('dsh.bundle.patch 缺失')
if (!dsh.client || dsh.client.platform !== 'web') fail('dsh.client.platform 不是 "web"')
if (dsh.client.immediately !== true) fail('dsh.client.immediately 不是 true（漏了图标可能不出现）')
if (!pkg.exports || !pkg.exports['./client']) fail('exports["./client"] 缺失')
if (!existsSync(join(root, String(dsh.bundle.patch).replace(/^\.\//, '')))) fail('bundle.patch 指向的文件不存在')
const inj = dsh.client.inject
if (inj !== undefined) {
  if (!Array.isArray(inj) || inj.some((x) => typeof x !== 'string')) fail('dsh.client.inject 类型错')
  if (inj.includes('dsh-desktop-workbenches')) fail('inject 含 dsh-desktop-workbenches（工作台残留）')
}
ok('manifest（bundle.patch / platform / immediately / exports）')

const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
if (!/^\s*-\s*insert:/m.test(patch)) fail('cordis.patch.yml 顶层不是 insert')
if (!patch.includes(`'${pkg.name}'`)) fail('cordis.patch.yml 的 name 与包名不一致')
ok('cordis.patch.yml')

const clientRel = String(pkg.exports['./client']).replace(/^\.\//, '')
const clientSrc = readFileSync(join(root, clientRel), 'utf8')
const idMatch = clientSrc.match(/__ModuleLoader__\.load\(\s*\{[\s\S]*?id:\s*['"]([^'"]+)['"]/)
if (!idMatch) fail('未找到 __ModuleLoader__.load({ id })')
if (idMatch[1] !== pkg.name) fail(`loader id 与包名不一致: ${idMatch[1]} != ${pkg.name}`)
ok(`loader id 与包名一致（${pkg.name}）`)

// ── A2 反向断言：不是工作台 ─────────────────────────────────────
const scanFiles = ['package.json', 'cordis.patch.yml', 'index.js', 'board.js', clientRel, 'README.md']
  .filter((f) => existsSync(join(root, f)))
for (const f of scanFiles) {
  const text = readFileSync(join(root, f), 'utf8')
  if (text.includes('desktopWorkbenches')) fail(`${f} 含 desktopWorkbenches`)
  if (text.includes('customFrame')) fail(`${f} 含 customFrame`)
}
if (readFileSync(join(root, 'package.json'), 'utf8').includes('dsh-desktop-workbenches')) fail('package.json 含 dsh-desktop-workbenches')
ok('A2 反向断言：无 desktopWorkbenches / customFrame / 工作台 inject')

// ── A3 显示元数据 ──────────────────────────────────────────────
for (const f of ['locale/en.json', 'locale/zh.json']) {
  const j = JSON.parse(readFileSync(join(root, f), 'utf8'))
  if (!j.meta || !j.meta.title || !j.meta.description) fail(`${f} 缺 meta.title/description`)
}
ok('A3 locale（en/zh 均含 meta.title + meta.description）')

if (!existsSync(join(root, 'icon.svg'))) fail('icon.svg 不存在')
const iconSize = statSync(join(root, 'icon.svg')).size
if (iconSize > 256 * 1024) fail(`icon 超过 256KiB（${iconSize}）`)
if (!/\.svg$/i.test('icon.svg')) fail('icon 扩展名不是 SVG')
const iconBody = readFileSync(join(root, 'icon.svg'), 'utf8')
if (!/^<svg[\s>]/i.test(iconBody.trim())) fail('icon.svg 不是合法 SVG 开头')
ok(`A3 图标（SVG，${iconSize} B ≤ 256 KiB）`)

if (!String(pkg.exports['./icon'] || '').includes('icon')) fail('exports 缺 ./icon')
if (!String(pkg.exports['./locale/*.json'] || '').includes('locale')) fail('exports 缺 ./locale/*.json')
const files = Array.isArray(pkg.files) ? pkg.files : []
if (!files.some((f) => f.includes('locale'))) fail('files 缺 locale')
if (!files.some((f) => f.includes('icon.svg'))) fail('files 缺 icon.svg')
ok('A3 exports/files 均含 locale 与 icon')

// ── A6 视觉与实现约束（静态） ──────────────────────────────────
const primitivesHits = (clientSrc.match(/dsh-client-ui-primitives/g) || []).length
if (primitivesHits !== 0) fail(`客户端引用了 dsh-client-ui-primitives（${primitivesHits} 处）`)
const tokenHits = (clientSrc.match(/--dsw-alias-/g) || []).length
if (tokenHits < 1) fail('客户端未使用 --dsw-alias-* 主题 token')
ok(`A6 未引用 primitives；主题 token ${tokenHits} 处`)

// ── A8 不引用静态看板 ──────────────────────────────────────────
for (const f of scanFiles) {
  if (readFileSync(join(root, f), 'utf8').includes('board.html')) fail(`${f} 引用了静态看板`)
}
ok('A8 无静态看板引用')

// ── A9.7 key 与 id 同源 ────────────────────────────────────────
const idDecl = clientSrc.match(/const PANEL_ID = '([^']+)'/)
if (!idDecl) fail('未找到 PANEL_ID 常量')
if (!clientSrc.includes('{ name: \'sidebar.panellist\', id: PANEL_ID')) fail('sidebar.panellist 未使用 PANEL_ID')
if (!clientSrc.includes('{ name: \'main\', key: PANEL_ID }')) fail('main 未使用 PANEL_ID')
const idUses = (clientSrc.match(/\bPANEL_ID\b/g) || []).length
if (idUses < 3) fail('PANEL_ID 引用次数异常')
ok(`A9.7 main.key 与 sidebar.panellist.id 同源（PANEL_ID=${idDecl[1]}）`)

console.log('\nstatic checks ok')
