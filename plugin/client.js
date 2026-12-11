/**
 * 研发看板 —— Client 半边（普通 DSH 客户端插件，slot 注册；不是工作台）。
 *
 * 官方依据：dsh-plugin-kit/references/ui-plugin.md
 *  - window.__ModuleLoader__.load({ id }) 的 id 必须与 package.json 的 name 逐字一致。
 *  - 通过 ctx.slots.inject(ownerKey, () => ctx.slots.register(...)) 注册。
 *  - 不 require 任何宿主 Client 包（primitives 等）；控件自己写，样式只用 --dsw-alias-* token。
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

    /** 默认展开：Chief 每天 9:30 只看「待分诊 + 挂起 hold」；其余点一次即可。 */
    const DEFAULT_OPEN = { triage: true, hold: true }

    const CSS = `
.rdb-root {
  container-type: inline-size;
  box-sizing: border-box;
  width: 100%; min-width: 0; height: 100%; min-height: 0;
  overflow-y: auto; overflow-x: hidden;
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px; line-height: 1.45;
}
.rdb-inner {
  box-sizing: border-box; min-width: 0; min-height: 100%;
  padding: 12px 14px 20px; display: flex; flex-direction: column; gap: 10px;
}
.rdb-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-width: 0; }
.rdb-h1 { margin: 0; font-size: 15px; font-weight: 650; line-height: 1.35; white-space: nowrap; flex: 0 0 auto; }
.rdb-sub {
  min-width: 0; flex: 1 1 160px; font-size: 12px;
  color: var(--dsw-alias-label-tertiary, inherit); opacity: .9;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.rdb-controls { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 0 1 auto; max-width: 100%; }
.rdb-input {
  box-sizing: border-box; min-width: 0; width: 270px; max-width: 100%;
  padding: 5px 8px; font: inherit; font-size: 12px;
  color: var(--dsw-alias-label-primary, inherit);
  background: var(--dsw-alias-bg-layer-2, transparent);
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.3));
  border-radius: 7px;
}
.rdb-btn {
  flex: 0 0 auto; padding: 5px 11px; font: inherit; font-size: 12px;
  color: var(--dsw-alias-label-primary, inherit);
  background: transparent;
  border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.35));
  border-radius: 7px; cursor: pointer; white-space: nowrap;
}
.rdb-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }
.rdb-btn:disabled { opacity: .55; cursor: default; }
.rdb-counts { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
.rdb-chip {
  display: flex; align-items: baseline; gap: 6px; min-width: 0;
  padding: 4px 9px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25));
  background: var(--dsw-alias-bg-layer-1, transparent);
}
.rdb-chip-n { font-size: 15px; font-weight: 650; font-variant-numeric: tabular-nums; line-height: 1.2; }
.rdb-chip-t {
  font-size: 12px; color: var(--dsw-alias-label-secondary, inherit);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 8em;
}
.rdb-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; min-width: 0; align-items: start; }
.rdb-card {
  box-sizing: border-box; min-width: 0; display: flex; flex-direction: column; gap: 6px;
  padding: 8px 10px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.22));
  background: var(--dsw-alias-bg-layer-1, transparent);
}
.rdb-card-head {
  display: flex; align-items: baseline; gap: 6px; min-width: 0; width: 100%;
  background: none; border: 0; padding: 0; margin: 0; font: inherit; color: inherit;
  cursor: pointer; text-align: left;
}
.rdb-caret { flex: 0 0 auto; font-size: 11px; color: var(--dsw-alias-label-tertiary, inherit); }
.rdb-card-title {
  margin: 0; font-size: 13px; font-weight: 650; line-height: 1.35;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1 1 auto;
}
.rdb-count { flex: 0 0 auto; font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit); font-variant-numeric: tabular-nums; }
.rdb-items {
  list-style: none; margin: 0; padding: 0; min-width: 0;
  display: flex; flex-direction: column; gap: 5px; max-height: 60vh; overflow-y: auto;
}
.rdb-card:not(.is-open) .rdb-items { max-height: 0; overflow: hidden; }
.rdb-item { display: flex; align-items: baseline; gap: 5px; min-width: 0; }
.rdb-num { flex: 0 0 auto; font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit); font-variant-numeric: tabular-nums; }
.rdb-title {
  min-width: 0; flex: 1 1 auto; font-size: 13px; line-height: 1.4;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  text-decoration: none; color: var(--dsw-alias-label-primary, inherit);
}
.rdb-title:hover { text-decoration: underline; }
.rdb-badge {
  flex: 0 0 auto; font-size: 11px; line-height: 1.3; padding: 1px 6px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-state-error-primary, #d9534f);
  color: var(--dsw-alias-state-error-primary, #d9534f); white-space: nowrap;
}
.rdb-empty { font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit); }
.rdb-banner {
  box-sizing: border-box; min-width: 0; padding: 8px 12px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-state-warn-primary, #d69e2e);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12px; line-height: 1.5;
}
.rdb-error {
  box-sizing: border-box; min-width: 0; flex: 1 1 auto;
  border: 1px solid var(--dsw-alias-state-error-primary, #d9534f);
  border-radius: 10px; padding: 14px 16px;
  display: flex; flex-direction: column; gap: 8px;
}
.rdb-error-title { font-size: 14px; font-weight: 650; margin: 0; line-height: 1.35; color: var(--dsw-alias-state-error-primary, #d9534f); }
.rdb-error-msg { font-size: 12px; line-height: 1.55; word-break: break-word; }
.rdb-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px;
  line-height: 1.5; word-break: break-all; color: var(--dsw-alias-label-secondary, inherit);
}
.rdb-log { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px;
  color: var(--dsw-alias-label-tertiary, inherit); }
.rdb-prs { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.rdb-pr { display: flex; align-items: baseline; gap: 5px; min-width: 0; }
.rdb-branch {
  flex: 0 0 auto; max-width: 45%; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px; color: var(--dsw-alias-label-tertiary, inherit);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
@container (max-width: 1023px) {
  .rdb-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 767px) {
  .rdb-grid { grid-template-columns: minmax(0, 1fr); }
  .rdb-input { width: 100%; }
  .rdb-controls { flex: 1 1 100%; }
  .rdb-card { padding: 6px 10px; }
  .rdb-card-head { position: sticky; top: 0; z-index: 1; background: var(--dsw-alias-bg-layer-1, transparent); }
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

    /* ───────────────────────── 侧边栏图标 ───────────────────────── */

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

    /* ───────────────────────── 主面板 ───────────────────────── */

    function BoardPanel() {
      const [repoDir, setRepoDir] = React.useState(() => readRepoDir())
      const [state, setState] = React.useState({ status: 'loading', data: null, error: null })
      const [log, setLog] = React.useState([])
      const [open, setOpen] = React.useState(DEFAULT_OPEN)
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
          setLog((prev) => [
            ...prev.slice(-5),
            { n, at: new Date().toISOString(), ok: Boolean(data && data.ok), ms, t: elapsed() }
          ])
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
      const prs = data && Array.isArray(data.prs) ? data.prs : []
      const issueNumbers = data ? boardNumbers(data.groups) : []
      const total = columns.reduce((sum, group) => sum + group.items.length, 0)
      const loading = state.status === 'loading'
      const hasData = Boolean(data)
      const showFullError = !hasData && state.status === 'error'
      const showStale = hasData && state.status === 'error'
      const errorKind = state.error && state.error.kind

      const toolbar = h(
        'header',
        { className: 'rdb-bar' },
        h('h1', { className: 'rdb-h1' }, '研发看板'),
        h(
          'span',
          { className: 'rdb-sub' },
          hasData
            ? `${data.repo || ''} · 更新于 ${fmtTime(data.generated_at || data.fetchedAt)}${showStale ? '（可能已过期）' : ''}`
            : showFullError
              ? '数据不可用'
              : '正在读取…'
        ),
        h(
          'div',
          { className: 'rdb-controls' },
          h('input', {
            className: 'rdb-input',
            value: repoDir,
            placeholder: '仓库目录（留空用默认配置）',
            spellCheck: false,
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
            h('div', { className: 'rdb-controls' }, h('button', { className: 'rdb-btn', type: 'button', onClick: retry }, '重试')),
            h(
              'div',
              null,
              h('div', { className: 'rdb-sub' }, `请求记录（最近 ${log.length} 次，页面未重载）`),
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

      const counts =
        hasData && !showFullError
          ? h(
              'div',
              { className: 'rdb-counts' },
              columns.map((group) =>
                h('div', { className: 'rdb-chip', key: group.key }, h('span', { className: 'rdb-chip-n' }, group.items.length), h('span', { className: 'rdb-chip-t' }, group.title))
              ),
              h('div', { className: 'rdb-chip', key: 'prs' }, h('span', { className: 'rdb-chip-n' }, prs.length), h('span', { className: 'rdb-chip-t' }, '开放 PR')),
              total === 0 ? h('div', { className: 'rdb-empty' }, '暂无开放票') : null
            )
          : null

      const grid =
        hasData && !showFullError
          ? h(
              'div',
              { className: 'rdb-grid' },
              columns.map((group) =>
                h(
                  'section',
                  {
                    className: 'rdb-card' + (open[group.key] ? ' is-open' : ''),
                    key: group.key,
                    'data-group': group.key,
                    'data-count': group.items.length
                  },
                  h(
                    'button',
                    {
                      className: 'rdb-card-head',
                      type: 'button',
                      'aria-expanded': Boolean(open[group.key]),
                      onClick: () => setOpen((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                    },
                    h('span', { className: 'rdb-caret' }, open[group.key] ? '▾' : '▸'),
                    h('h2', { className: 'rdb-card-title', title: group.title }, group.title),
                    h('span', { className: 'rdb-count' }, group.items.length)
                  ),
                  group.items.length === 0
                    ? h('div', { className: 'rdb-empty' }, '无')
                    : h(
                        'ul',
                        { className: 'rdb-items' },
                        group.items.map((item) =>
                          h(
                            'li',
                            { className: 'rdb-item', key: `${group.key}-${item.number}` },
                            h('span', { className: 'rdb-num' }, `#${item.number}`),
                            h(
                              'a',
                              { className: 'rdb-title', href: item.url || '#', target: '_blank', rel: 'noreferrer', title: item.title || '' },
                              item.title || '(无标题)'
                            ),
                            item.held ? h('span', { className: 'rdb-badge' }, 'hold') : null
                          )
                        )
                      )
                )
              )
            )
          : null

      const prPanel =
        hasData && !showFullError
          ? h(
              'section',
              { className: 'rdb-card is-open', 'data-group': 'prs' },
              h('div', { className: 'rdb-card-head' }, h('h2', { className: 'rdb-card-title' }, '开放 PR'), h('span', { className: 'rdb-count' }, prs.length)),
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
                          h('a', { className: 'rdb-title', href: pr.url || '#', target: '_blank', rel: 'noreferrer', title: pr.title || '' }, pr.title || '(无标题)'),
                          h('span', { className: 'rdb-branch' }, `${pr.headRefName || '?'} → ${pr.baseRefName || '?'}`)
                        )
                      )
                    )
            )
          : null

      return h(
        'div',
        {
          className: 'rdb-root',
          'data-workbench-root': '',
          'data-state': state.status,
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
          counts,
          grid,
          prPanel
        )
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 30, label: () => '研发看板' },
            BoardIcon
          )
        )
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, BoardPanel))
      },
      __test__: { columnsFromGroups, boardNumbers, groupTitles, fetchBoard, PANEL_ID }
    }
  }
})
