/**
 * 研发看板 —— Client 半边（普通 DSH 客户端插件，slot 注册；不是工作台）。
 *
 * 官方依据：dsh-plugin-kit/references/ui-plugin.md
 *  - window.__ModuleLoader__.load({ id }) 的 id 必须与 package.json 的 name 逐字一致。
 *  - 通过 ctx.slots.inject(ownerKey, () => ctx.slots.register(...)) 注册。
 *  - 不 require 任何宿主 Client 包（primitives 等）；样式只用 --dsw-alias-* token。
 *
 * #20 重排：按「要不要人动手」分两块——
 *  上块三张大卡片（待验收 / 待合并 / 待分诊），下块三行紧凑列表（待领取 / 开发中 / 挂起 hold）。
 *  字号收成三个 token，整个面板只有一层滚动。
 */
window.__ModuleLoader__.load({
  id: '@local/rd-board',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    const API = '/api/rd-board'
    const STORE_KEY = 'rd-board.repoDir'
    const CSS_ID = 'rd-board-style'

    /** 侧边栏图标与主面板必须引用同一个值（A9.7）。 */
    const PANEL_ID = 'rd-board'

    /** 上块：需要人动手的三桶，顺序即展示顺序。 */
    const ACTION_KEYS = ['verify', 'merge', 'triage']
    /** 下块：只需知道、不用人动手的三桶。 */
    const PASSIVE_KEYS = ['ready', 'doing', 'hold']
    /** 数据里缺某个桶时的兜底标题；正常情况一律用 JSON 里的 title。 */
    const FALLBACK_TITLE = {
      triage: '待分诊',
      ready: '待领取',
      doing: '开发中',
      verify: '待验收',
      merge: '待合并',
      hold: '挂起 hold'
    }

    const CSS = `
.rdb-root {
  --rdb-fs-base: 14px;
  --rdb-fs-title: 15px;
  --rdb-fs-metric: 20px;
  --rdb-search-w: 150px;
  container-type: inline-size;
  box-sizing: border-box;
  width: 100%; min-width: 0; height: 100%; min-height: 0;
  overflow-y: auto; overflow-x: hidden;
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: var(--rdb-fs-base);
  line-height: 1.5;
}
.rdb-inner {
  box-sizing: border-box; min-width: 0;
  padding: 14px 16px 24px;
  display: flex; flex-direction: column; gap: 6px;
}
.rdb-top {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-width: 0;
}
.rdb-h1 { margin: 0; font-size: 16px; font-weight: 650; line-height: 1.35; white-space: nowrap; }
.rdb-updated {
  font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
}
.rdb-top-right { margin-left: auto; display: flex; align-items: center; gap: 8px; min-width: 0; }
.rdb-search {
  box-sizing: border-box; width: var(--rdb-search-w); max-width: 100%;
  padding: 4px 8px; font-family: inherit; font-size: var(--rdb-fs-base);
  color: var(--dsw-alias-label-primary, inherit);
  background: var(--dsw-alias-bg-layer-2, transparent);
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.3));
  border-radius: 7px;
}
.rdb-btn {
  padding: 4px 12px; font-family: inherit; font-size: var(--rdb-fs-base);
  color: var(--dsw-alias-label-primary, inherit);
  background: transparent;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.35));
  border-radius: 7px; cursor: pointer; white-space: nowrap;
}
.rdb-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }
.rdb-btn:disabled { opacity: .55; cursor: default; }
.rdb-block { min-width: 0; }
.rdb-block-head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; min-width: 0; }
.rdb-block-head .rdb-block-title { margin: 0; }
.rdb-legend {
  display: flex; flex-wrap: wrap; gap: 4px 12px; min-width: 0;
  font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit);
}
.rdb-legend-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.rdb-legend-dot { width: 8px; height: 8px; border-radius: 2px; flex: 0 0 auto; display: inline-block; }
.rdb-legend-dot.is-warn { background: var(--dsw-alias-state-warn-primary, #d69e2e); }
.rdb-legend-dot.is-business { background: var(--dsw-alias-state-business-primary, #1f6feb); }
.rdb-legend-dot.is-success { background: var(--dsw-alias-state-success-primary, #2f9e44); }
[data-board-section="action"] { margin-top: 10px; }
[data-board-section="passive"] { margin-top: 16px; }
.rdb-block-title {
  margin: 0 0 8px; font-size: var(--rdb-fs-title); font-weight: 650; line-height: 1.35;
}
.rdb-action-grid { display: flex; flex-wrap: wrap; gap: 12px; min-width: 0; }
.rdb-action {
  box-sizing: border-box; flex: 1 1 300px; min-width: 300px;
  display: flex; flex-direction: column; gap: 8px;
  padding: 10px 12px 12px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.22));
  border-left: 3px solid var(--rdb-accent, transparent);
  background: var(--dsw-alias-bg-layer-1, transparent);
}
.rdb-action[data-bucket="triage"] { --rdb-accent: var(--dsw-alias-state-warn-primary, #d69e2e); }
.rdb-action[data-bucket="verify"] { --rdb-accent: var(--dsw-alias-state-business-primary, #1f6feb); }
.rdb-action[data-bucket="merge"] { --rdb-accent: var(--dsw-alias-state-success-primary, #2f9e44); }
.rdb-action.is-zero { opacity: .55; }
.rdb-action-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; min-width: 0; }
.rdb-action-title {
  margin: 0; font-size: var(--rdb-fs-title); font-weight: 650; line-height: 1.35;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
}
.rdb-metric {
  flex: 0 0 auto; font-size: var(--rdb-fs-metric); font-weight: 650; line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.rdb-zero { font-size: var(--rdb-fs-base); color: var(--dsw-alias-label-tertiary, inherit); }
.rdb-items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.rdb-item { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.rdb-num {
  flex: 0 0 auto; font-size: var(--rdb-fs-base);
  color: var(--dsw-alias-label-tertiary, inherit); font-variant-numeric: tabular-nums;
}
.rdb-title {
  min-width: 0; flex: 1 1 auto; font-size: var(--rdb-fs-base); line-height: 1.45;
  color: var(--dsw-alias-label-primary, inherit); text-decoration: none;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.rdb-title:hover { text-decoration: underline; }
.rdb-badge {
  flex: 0 0 auto; font-size: 12px; line-height: 1.3; padding: 1px 6px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-state-error-primary, #d9534f);
  color: var(--dsw-alias-state-error-primary, #d9534f); white-space: nowrap;
}
.rdb-passive-list { display: flex; flex-direction: column; min-width: 0; }
.rdb-passive-row[data-bucket="ready"] { order: 1; }
.rdb-passive-row[data-bucket="doing"] { order: 2; }
.rdb-passive-row[data-bucket="hold"] { order: 3; }
.rdb-passive-row {
  display: flex; align-items: baseline; gap: 8px; min-width: 0;
  padding: 5px 2px; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.16));
}
.rdb-passive-title { flex: 0 0 auto; font-size: var(--rdb-fs-base); font-weight: 600; white-space: nowrap; }
.rdb-passive-count {
  flex: 0 0 auto; font-size: var(--rdb-fs-base); color: var(--dsw-alias-label-tertiary, inherit);
  font-variant-numeric: tabular-nums;
}
.rdb-passive-items {
  min-width: 0; flex: 1 1 auto; font-size: var(--rdb-fs-base);
  display: flex; flex-wrap: wrap; gap: 2px 12px;
}
.rdb-passive-item {
  min-width: 0; max-width: 26em; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
  color: var(--dsw-alias-label-secondary, inherit); text-decoration: none;
}
.rdb-passive-item:hover { text-decoration: underline; }
.rdb-passive-num { color: var(--dsw-alias-label-tertiary, inherit); font-variant-numeric: tabular-nums; }
.rdb-closed { display: flex; flex-direction: column; min-width: 0; }
.rdb-closed-row {
  display: flex; align-items: baseline; gap: 8px; min-width: 0;
  padding: 4px 2px; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.16));
}
.rdb-closed-date {
  flex: 0 0 auto; font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit);
  font-variant-numeric: tabular-nums;
}
.rdb-banner {
  box-sizing: border-box; min-width: 0; margin-top: 8px; padding: 7px 12px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-state-warn-primary, #d69e2e);
  font-size: var(--rdb-fs-base); line-height: 1.5;
}
.rdb-error {
  box-sizing: border-box; min-width: 0; margin-top: 10px;
  border: 1px solid var(--dsw-alias-state-error-primary, #d9534f);
  border-radius: 10px; padding: 14px 16px;
  display: flex; flex-direction: column; gap: 8px;
}
.rdb-error-title {
  margin: 0; font-size: var(--rdb-fs-title); font-weight: 650; line-height: 1.35;
  color: var(--dsw-alias-state-error-primary, #d9534f);
}
.rdb-error-msg { font-size: var(--rdb-fs-base); line-height: 1.55; word-break: break-word; }
.rdb-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
  line-height: 1.5; word-break: break-all; color: var(--dsw-alias-label-secondary, inherit);
}
.rdb-log {
  margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
  color: var(--dsw-alias-label-tertiary, inherit);
}
.rdb-empty { font-size: var(--rdb-fs-base); color: var(--dsw-alias-label-tertiary, inherit); }
.rdb-prs { display: flex; flex-direction: column; gap: 4px; min-width: 0; margin-top: 4px; }
.rdb-pr { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.rdb-branch {
  flex: 0 0 auto; max-width: 42%; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
@container (max-width: 640px) {
  .rdb-action { flex-basis: 100%; min-width: 0; }
  .rdb-search { width: 100%; }
  .rdb-top-right { flex: 1 1 100%; margin-left: 0; }
}
`

    function ensureStyle() {
      if (typeof document === 'undefined') return
      if (document.getElementById(CSS_ID)) return
      const el = document.createElement('style')
      el.id = CSS_ID
      el.textContent = CSS
      document.head.appendChild(el)
    }

    /* ───────────────────────── 纯函数（供自测直接调用） ───────────────────────── */

    function columnsFromGroups(groups) {
      const list = Array.isArray(groups) ? groups : []
      return list.map((group) => ({
        key: String(group && group.key != null ? group.key : ''),
        title: String(group && group.title != null ? group.title : ''),
        items: Array.isArray(group && group.items) ? group.items : []
      }))
    }

    function boardNumbers(groups) {
      const set = new Set()
      for (const group of columnsFromGroups(groups)) {
        for (const item of group.items) set.add(Number(item.number))
      }
      return [...set].sort((a, b) => a - b)
    }

    function groupTitles(groups) {
      return columnsFromGroups(groups).map((group) => group.title)
    }

    function readRepoDir() {
      try {
        return window.localStorage.getItem(STORE_KEY) || ''
      } catch {
        return ''
      }
    }

    function writeRepoDir(value) {
      try {
        if (value) window.localStorage.setItem(STORE_KEY, value)
        else window.localStorage.removeItem(STORE_KEY)
      } catch {
        /* 隐私模式下写不进去，不影响本次会话 */
      }
    }

    function pad(n) {
      return String(n).padStart(2, '0')
    }

    function fmtTime(iso) {
      if (!iso) return '—'
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return String(iso)
      return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    }

    function fmtDate(iso) {
      if (!iso) return '—'
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return String(iso)
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    }

    function elapsed() {
      try {
        return Math.round(performance.now())
      } catch {
        return Date.now()
      }
    }

    async function fetchBoard(repoDir) {
      const q = repoDir ? `?repoDir=${encodeURIComponent(repoDir)}` : ''
      const response = await fetch(`${API}/board${q}`, { credentials: 'same-origin', cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (!data) throw new Error(`HTTP ${response.status} 且响应不是 JSON`)
      return data
    }

    const ERROR_TITLES = {
      'not-configured': '未配置仓库目录',
      'repo-missing': '无法读取仓库',
      'python-missing': '找不到 python3',
      auth: 'GitHub 认证失败（401）',
      timeout: '读取超时',
      'sweep-failed': '扫票脚本出错',
      parse: '扫票脚本出错'
    }

    /* ───────────────────────── 侧边栏图标（未改） ───────────────────────── */

    function BoardIcon(props) {
      const size = Number(props && props.size) > 0 ? Number(props.size) : 16
      const active = Boolean(props && props.active)
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': true,
          style: { display: 'block', opacity: active ? 1 : 0.78 }
        },
        h('rect', { x: 1.5, y: 2.5, width: 13, height: 11, rx: 2, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('path', { d: 'M5.5 2.5v11M10.5 2.5v11', stroke: 'currentColor', strokeWidth: 1.1, opacity: 0.8 })
      )
    }

    /* ───────────────────────── 渲染片段 ───────────────────────── */

    function IssueList(items) {
      return h(
        'ul',
        { className: 'rdb-items' },
        items.map((item) =>
          h(
            'li',
            { className: 'rdb-item', key: item.number },
            h('span', { className: 'rdb-num' }, `#${item.number}`),
            h('a', { className: 'rdb-title', href: item.url || '#', target: '_blank', rel: 'noreferrer', title: item.title || '' }, item.title || '(无标题)'),
            item.held ? h('span', { className: 'rdb-badge' }, 'hold') : null
          )
        )
      )
    }

    function ActionCard(group) {
      const count = group.items.length
      return h(
        'article',
        { className: 'rdb-action' + (count === 0 ? ' is-zero' : ''), key: group.key, 'data-bucket': group.key },
        h(
          'div',
          { className: 'rdb-action-head' },
          h('h3', { className: 'rdb-action-title', title: group.title }, group.title),
          h('span', { className: 'rdb-metric' }, count)
        ),
        count === 0
          ? h('div', { className: 'rdb-zero' }, '0 · 无')
          : IssueList(group.items)
      )
    }

    function PassiveRow(group) {
      return h(
        'div',
        { className: 'rdb-passive-row', key: group.key, 'data-bucket': group.key },
        h('span', { className: 'rdb-passive-title' }, group.title),
        h('span', { className: 'rdb-passive-count' }, group.items.length),
        h(
          'span',
          { className: 'rdb-passive-items' },
          group.items.length === 0
            ? '—'
            : group.items.map((item) =>
                h(
                  'a',
                  {
                    className: 'rdb-passive-item',
                    key: item.number,
                    href: item.url || '#',
                    target: '_blank',
                    rel: 'noreferrer',
                    title: item.title || ''
                  },
                  h('span', { className: 'rdb-passive-num' }, `#${item.number}`),
                  ' ',
                  item.title || '(无标题)'
                )
              )
        )
      )
    }

    /* ───────────────────────── 主面板 ───────────────────────── */

    function BoardPanel() {
      const [repoDir, setRepoDir] = React.useState(() => readRepoDir())
      const [state, setState] = React.useState({ status: 'loading', data: null, error: null })
      const [log, setLog] = React.useState([])
      const [slow, setSlow] = React.useState(false)
      const seqRef = React.useRef(0)

      const refresh = React.useCallback(async (dir) => {
        const n = seqRef.current + 1
        seqRef.current = n
        const startedAt = elapsed()
        setSlow(false)
        setState((prev) => ({ status: 'loading', data: prev.data, error: null }))
        try {
          const data = await fetchBoard(dir)
          const ms = elapsed() - startedAt
          setLog((prev) => [...prev.slice(-5), { n, at: new Date().toISOString(), ok: Boolean(data && data.ok), ms, t: elapsed() }])
          if (data && data.ok) setState({ status: 'ready', data, error: null })
          else setState((prev) => ({ status: 'error', data: prev.data, error: data || { kind: 'internal', message: '无法读取仓库：服务端返回空响应' } }))
        } catch (error) {
          const ms = elapsed() - startedAt
          setLog((prev) => [...prev.slice(-5), { n, at: new Date().toISOString(), ok: false, ms, t: elapsed() }])
          setState((prev) => ({
            status: 'error',
            data: prev.data,
            error: { kind: 'network', message: `无法读取仓库：请求失败 ${error && error.message ? error.message : String(error)}` }
          }))
        }
      }, [])

      React.useEffect(() => {
        ensureStyle()
        refresh(repoDir)
        // 只在本面板首次挂载时拉一次；之后靠「刷新 / 应用」手动触发（需求：不做自动轮询）。
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      React.useEffect(() => {
        if (state.status !== 'loading') return undefined
        const timer = setTimeout(() => setSlow(true), 10000)
        return () => clearTimeout(timer)
      }, [state.status])

      const applyRepo = () => {
        writeRepoDir(repoDir.trim())
        refresh(repoDir.trim())
      }
      const retry = () => refresh(repoDir.trim())

      const data = state.data
      const columns = data ? columnsFromGroups(data.groups) : []
      const byKey = new Map(columns.map((group) => [group.key, group]))
      const pick = (key) => byKey.get(key) || { key, title: FALLBACK_TITLE[key], items: [] }
      const prs = data && Array.isArray(data.prs) ? data.prs : []
      const issueNumbers = data ? boardNumbers(data.groups) : []
      const loading = state.status === 'loading'
      const hasData = Boolean(data)
      const showFullError = !hasData && state.status === 'error'
      const showStale = hasData && state.status === 'error'
      const errorKind = state.error && state.error.kind

      const toolbar = h(
        'header',
        { className: 'rdb-top' },
        h('h1', { className: 'rdb-h1' }, '研发看板'),
        h(
          'span',
          { className: 'rdb-updated' },
          hasData ? `更新于 ${fmtTime(data.generated_at || data.fetchedAt)}${showStale ? '（可能已过期）' : ''}` : showFullError ? '数据不可用' : '正在读取…'
        ),
        h(
          'div',
          { className: 'rdb-top-right' },
          h('input', {
            className: 'rdb-search',
            value: repoDir,
            placeholder: '仓库目录',
            spellCheck: false,
            title: '仓库目录（留空用默认配置）',
            onChange: (event) => setRepoDir(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') applyRepo()
            }
          }),
          h('button', { className: 'rdb-btn', type: 'button', onClick: applyRepo, disabled: loading }, '应用'),
          h('button', { className: 'rdb-btn', type: 'button', onClick: retry, disabled: loading }, loading ? '刷新中' : '刷新')
        )
      )

      const staleBanner = showStale
        ? h('div', { className: 'rdb-banner', role: 'status' }, `数据可能不是最新（${state.error && state.error.message ? state.error.message : '读取失败'}）`)
        : null

      const fullError = showFullError
        ? h(
            'section',
            { className: 'rdb-error', role: 'alert', 'data-error-kind': errorKind || 'unknown' },
            h('p', { className: 'rdb-error-title' }, ERROR_TITLES[errorKind] || '读取失败'),
            h(
              'div',
              { className: 'rdb-error-msg' },
              String(state.error.message || '未知错误'),
              state.error.code != null ? `（返回码 ${state.error.code}）` : ''
            ),
            state.error.command
              ? h('div', { className: 'rdb-mono' }, `尝试过的命令：${state.error.command}${state.error.attemptedDir ? `（工作目录 ${state.error.attemptedDir}）` : ''}`)
              : null,
            state.error.raw ? h('div', { className: 'rdb-mono' }, `原始错误：${state.error.raw}`) : null,
            h('div', { className: 'rdb-top-right' }, h('button', { className: 'rdb-btn', type: 'button', onClick: retry }, '重试')),
            h(
              'div',
              null,
              h('div', { className: 'rdb-updated' }, `请求记录（最近 ${log.length} 次，页面未重载）`),
              h(
                'ul',
                { className: 'rdb-log' },
                log.length === 0
                  ? h('li', null, '暂无记录')
                  : log.map((entry) => h('li', { key: entry.n }, `#${entry.n} ${fmtTime(entry.at)} ${entry.ok ? 'ok' : 'fail'} ${entry.ms}ms t=${entry.t}`))
              )
            )
          )
        : null

      const actionBlock =
        hasData && !showFullError
          ? h(
              'section',
              { className: 'rdb-block', 'data-board-section': 'action' },
              h(
                'div',
                { className: 'rdb-block-head' },
                h('h2', { className: 'rdb-block-title' }, '需要你动手'),
                h(
                  'div',
                  { className: 'rdb-legend', 'aria-label': '图例' },
                  h('span', { className: 'rdb-legend-item' }, h('i', { className: 'rdb-legend-dot is-warn' }), '待分诊：还没定级派单'),
                  h('span', { className: 'rdb-legend-item' }, h('i', { className: 'rdb-legend-dot is-business' }), '待验收：做完了等人验'),
                  h('span', { className: 'rdb-legend-item' }, h('i', { className: 'rdb-legend-dot is-success' }), '待合并：验过了等人合')
                )
              ),
              h('div', { className: 'rdb-action-grid' }, ACTION_KEYS.map((key) => ActionCard(pick(key))))
            )
          : null

      const passiveBlock =
        hasData && !showFullError
          ? h(
              'section',
              { className: 'rdb-block', 'data-board-section': 'passive' },
              h('h2', { className: 'rdb-block-title' }, '不需要你管'),
              h('div', { className: 'rdb-passive-list' }, PASSIVE_KEYS.map((key) => PassiveRow(pick(key))))
            )
          : null

      const prBlock =
        hasData && !showFullError
          ? h(
              'section',
              { className: 'rdb-block', 'data-board-section': 'prs' },
              h('h2', { className: 'rdb-block-title' }, '开放 PR'),
              data && data.prError
                ? h('div', { className: 'rdb-error-msg' }, String((data.prError && data.prError.message) || data.prError))
                : prs.length === 0
                  ? h('div', { className: 'rdb-empty' }, '无')
                  : h(
                      'div',
                      { className: 'rdb-prs' },
                      prs.map((pr) =>
                        h(
                          'div',
                          { className: 'rdb-pr', key: pr.number },
                          h('span', { className: 'rdb-num' }, `#${pr.number}`),
                          h(
                            'a',
                            { className: 'rdb-title', href: pr.url || '#', target: '_blank', rel: 'noreferrer', title: pr.title || '' },
                            pr.title || '(无标题)'
                          ),
                          h('span', { className: 'rdb-branch' }, `${pr.headRefName || '?'} → ${pr.baseRefName || '?'}`)
                        )
                      )
                    )
            )
          : null

      const closedBlock =
        hasData && !showFullError
          ? h(
              'section',
              { className: 'rdb-block', 'data-board-section': 'closed' },
              h('h2', { className: 'rdb-block-title' }, '最近完成'),
              data && data.closedError
                ? h('div', { className: 'rdb-empty' }, `读取失败（${data.closedError}）`)
                : !data || !Array.isArray(data.closed) || data.closed.length === 0
                  ? h('div', { className: 'rdb-empty' }, '无')
                  : h(
                      'div',
                      { className: 'rdb-closed' },
                      data.closed.map((item) =>
                        h(
                          'div',
                          { className: 'rdb-closed-row', key: item.number },
                          h('span', { className: 'rdb-num' }, `#${item.number}`),
                          h(
                            'a',
                            { className: 'rdb-title', href: item.url || '#', target: '_blank', rel: 'noreferrer', title: item.title || '' },
                            item.title || '(无标题)'
                          ),
                          h('span', { className: 'rdb-closed-date' }, fmtDate(item.closedAt))
                        )
                      )
                    )
            )
          : null

      const status = state.status
      return h(
        'div',
        {
          className: 'rdb-root',
          'data-workbench-root': '',
          'data-state': status,
          'data-issue-numbers': issueNumbers.join(',')
        },
        h(
          'div',
          { className: 'rdb-inner' },
          toolbar,
          loading && slow ? h('div', { className: 'rdb-banner' }, '仍在读取…（已超过 10 秒，可点「刷新」重新发起）') : null,
          loading && !hasData ? h('div', { className: 'rdb-empty' }, '正在读取…') : null,
          staleBanner,
          fullError,
          actionBlock,
          passiveBlock,
          prBlock,
          closedBlock
        )
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 30, label: () => '研发看板' }, BoardIcon)
        )
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, BoardPanel))
      },
      __test__: { columnsFromGroups, boardNumbers, groupTitles, fetchBoard, PANEL_ID }
    }
  }
})
