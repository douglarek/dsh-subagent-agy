window.__ModuleLoader__.load({
  id: '@douglarek/dsh-subagent-agy',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'subagentAgy'
    const TAB_ID = '@douglarek/dsh-subagent-agy'
    const TAB_KIND = 'agy-runs'
    const API_PATH = '/api/agy-runs'
    const POLL_MS = 1500

    const EN = {
      'tab.title': 'agy Runs',
      'tab.description': 'Inspect Antigravity (agy) subagent transcripts',
      'row.title': 'subagent_agy',
      'row.preparing': 'Preparing…',
      'row.running': 'Dispatched',
      'row.ok': 'Started',
      'row.stopped': 'Stopped',
      'row.error': 'Failed',
      'row.view': 'View execution →',
      'row.details': 'Details',
      'row.hideDetails': 'Hide details',
      'row.session': 'session: {key}',
      'panel.heading': 'agy Subagent Runs',
      'panel.refresh': 'Refresh',
      'panel.loading': 'Loading runs…',
      'panel.loadingMd': 'Loading transcript…',
      'panel.empty': 'No agy subagent runs recorded in this session yet.',
      'panel.noSession': 'No active session selected.',
      'panel.selectRun': 'Select a run to view its transcript.',
      'panel.polling': 'Live polling (1.5s)',
      'panel.error': 'Load failed: {message}',
      'panel.modelDefault': 'default',
      'panel.noUsage': 'No token usage',
      'panel.usage': 'in {input} · out {output} · cache {cache} · thought {thought}',
      'panel.agySession': 'agy session: {id}',
      'panel.runId': 'run: {id}',
      'status.running': 'Running',
      'status.completed': 'Completed',
      'status.aborted': 'Aborted',
      'status.error': 'Error',
      'status.refusal': 'Refused',
      'status.max-tokens': 'Max tokens',
      'status.ended': 'Ended',
    }

    const ZH = {
      'tab.title': 'agy 执行记录',
      'tab.description': '查看 Antigravity (agy) 子代理执行过程与 transcript',
      'row.title': 'subagent_agy',
      'row.preparing': '准备中…',
      'row.running': '派发中',
      'row.ok': '已启动',
      'row.stopped': '已停止',
      'row.error': '失败',
      'row.view': '查看执行过程 →',
      'row.details': '详情',
      'row.hideDetails': '收起',
      'row.session': '会话键: {key}',
      'panel.heading': 'agy 子代理执行过程',
      'panel.refresh': '刷新',
      'panel.loading': '正在加载运行列表…',
      'panel.loadingMd': '正在加载执行记录…',
      'panel.empty': '当前会话还没有 agy 子代理运行记录。',
      'panel.noSession': '当前没有选中的会话。',
      'panel.selectRun': '请选择左侧或上方的运行记录以查看内容。',
      'panel.polling': '实时轮询中 (1.5s)',
      'panel.error': '加载失败：{message}',
      'panel.modelDefault': '默认模型',
      'panel.noUsage': '暂无词元统计',
      'panel.usage': '输入 {input} · 输出 {output} · 缓存 {cache} · 思考 {thought}',
      'panel.agySession': 'agy 会话: {id}',
      'panel.runId': 'run: {id}',
      'status.running': '运行中',
      'status.completed': '已完成',
      'status.aborted': '已中止',
      'status.error': '出错',
      'status.refusal': '已拒绝',
      'status.max-tokens': '达到上限',
      'status.ended': '已结束',
    }

    const CSS = `
.agy-row{display:flex;flex-direction:column;gap:4px;padding:4px 0;font-size:var(--dsh-content-font-size-secondary,13px);color:var(--dsw-alias-label-primary)}
.agy-row-head{display:flex;align-items:center;gap:8px;min-width:0;min-height:24px}
.agy-row-dot{width:7px;height:7px;border-radius:99px;flex:none;background:var(--dsw-alias-label-tertiary)}
.agy-row-dot[data-state="preparing"],.agy-row-dot[data-state="running"]{background:var(--dsw-static-blue-500,#3b82f6)}
.agy-row-dot[data-state="ok"]{background:var(--dsw-static-green-500,#22c55e)}
.agy-row-dot[data-state="error"]{background:var(--dsw-static-red-500,#ef4444)}
.agy-row-dot[data-state="stopped"]{background:var(--dsw-static-amber-500,#f59e0b)}
.agy-row-title{font-weight:500;flex:none;color:var(--dsw-alias-label-primary)}
.agy-row-pill{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:99px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11px;flex:none;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.agy-row-summary{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.agy-row-actions{display:inline-flex;align-items:center;gap:6px;flex:none;margin-left:auto}
.agy-row-toggle{border:0;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11.5px;cursor:pointer;padding:2px 4px;border-radius:4px}
.agy-row-toggle:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
.agy-row-btn{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 9px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;font-weight:500;cursor:pointer;white-space:nowrap}
.agy-row-btn:hover:not(:disabled){border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-interactive-bg-hover)}
.agy-row-btn:disabled{opacity:.5;cursor:default}
.agy-row-detail{margin-left:15px;padding:6px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;word-break:break-word;font-family:var(--ds-font-family-code,ui-monospace,Menlo,monospace);max-height:180px;overflow:auto}
.agy-panel{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.45}
.agy-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}
.agy-panel-title{display:flex;align-items:center;gap:8px;min-width:0;font-weight:600;font-size:13px}
.agy-panel-live{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:99px;font-size:11px;font-weight:500;color:var(--dsw-static-blue-500,#3b82f6);background:color-mix(in srgb,var(--dsw-static-blue-500,#3b82f6) 12%,transparent)}
.agy-panel-btn{height:26px;padding:0 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;cursor:pointer;flex:none}
.agy-panel-btn:hover:not(:disabled){border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-interactive-bg-hover)}
.agy-panel-btn:disabled{opacity:.5;cursor:default}
.agy-panel-err{margin:10px 12px 0;padding:8px 10px;border-radius:7px;border:1px solid color-mix(in srgb,var(--dsw-static-red-500,#ef4444) 40%,transparent);background:color-mix(in srgb,var(--dsw-static-red-500,#ef4444) 10%,transparent);color:var(--dsw-alias-state-error-primary,#ef4444);font-size:12px;flex:none}
.agy-panel-list{display:flex;flex-direction:column;gap:6px;padding:10px 12px;max-height:220px;overflow-y:auto;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}
.agy-run{display:flex;flex-direction:column;gap:4px;text-align:left;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;cursor:pointer;width:100%}
.agy-run:hover{border-color:var(--dsw-alias-border-l2)}
.agy-run[data-active="true"]{border-color:var(--dsw-alias-brand-primary,#4176e6);background:var(--dsw-alias-interactive-bg-hover)}
.agy-run-top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.agy-run-time{font-weight:600;font-size:12px;font-variant-numeric:tabular-nums}
.agy-run-badge{display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:99px;font-size:10.5px;font-weight:500;flex:none;background:color-mix(in srgb,var(--dsw-alias-label-secondary) 14%,transparent);color:var(--dsw-alias-label-secondary)}
.agy-run-badge[data-status="running"]{color:var(--dsw-static-blue-500,#3b82f6);background:color-mix(in srgb,var(--dsw-static-blue-500,#3b82f6) 14%,transparent)}
.agy-run-badge[data-status="completed"]{color:var(--dsw-static-green-500,#22c55e);background:color-mix(in srgb,var(--dsw-static-green-500,#22c55e) 14%,transparent)}
.agy-run-badge[data-status="error"],.agy-run-badge[data-status="refusal"]{color:var(--dsw-static-red-500,#ef4444);background:color-mix(in srgb,var(--dsw-static-red-500,#ef4444) 14%,transparent)}
.agy-run-badge[data-status="aborted"],.agy-run-badge[data-status="max-tokens"]{color:var(--dsw-static-amber-500,#f59e0b);background:color-mix(in srgb,var(--dsw-static-amber-500,#f59e0b) 14%,transparent)}
.agy-run-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;min-width:0}
.agy-run-model{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--ds-font-family-code,ui-monospace,Menlo,monospace)}
.agy-run-usage{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.agy-viewer{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.agy-viewer-meta{display:flex;flex-wrap:wrap;gap:6px 12px;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);flex:none}
.agy-viewer-body{flex:1 1 auto;min-height:0;overflow:auto;padding:12px}
.agy-md{margin:0;white-space:pre-wrap;word-break:break-word;font-family:var(--ds-font-family-code,ui-monospace,Menlo,monospace);font-size:12px;line-height:1.55;color:var(--dsw-alias-label-primary)}
.agy-empty{padding:24px 16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12.5px}
`

    function interpolate(template, params) {
      if (!params) return template
      return template.replace(/\{(\w+)\}/g, (_match, key) => (params[key] === undefined ? '' : String(params[key])))
    }

    function createFallbackT() {
      const lang = typeof navigator !== 'undefined' && String(navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en'
      const dict = lang === 'zh' ? ZH : EN
      return (key, params) => interpolate(dict[key] || EN[key] || key, params)
    }

    function StyleTag() {
      return h('style', { 'data-dsh-subagent-agy': '1' }, CSS)
    }

    function safeArgText(block, key) {
      try {
        if (block && block.args && typeof block.args.text === 'function') {
          const val = block.args.text(key)
          if (typeof val === 'string' && val.length > 0) return val
        }
      } catch {}
      try {
        const raw = block && ('kind' in block ? block.call && block.call.argsRaw : block.argsRaw)
        if (typeof raw === 'string' && raw.length > 0) {
          const parsed = JSON.parse(raw)
          if (parsed && typeof parsed[key] === 'string' && parsed[key].length > 0) return parsed[key]
        }
      } catch {}
      return ''
    }

    function safeRawArgs(block) {
      try {
        if (!block) return ''
        if ('kind' in block) return typeof block.call?.argsRaw === 'string' ? block.call.argsRaw : ''
        if (block.phase === 'start' && typeof block.argsRaw === 'string') return block.argsRaw
      } catch {}
      return ''
    }

    function safeResultText(block) {
      try {
        if (!block || !('kind' in block) || !Array.isArray(block.content)) return ''
        return block.content
          .filter((item) => item && item.type === 'text' && typeof item.text === 'string')
          .map((item) => item.text)
          .join('\n')
      } catch {}
      return ''
    }

    function toolRowState(phase, block) {
      if (phase === 'preparing') return 'preparing'
      if (phase !== 'result') return 'running'
      if (block?.error?.code === 'interrupted') return 'stopped'
      if (block?.isError) return 'error'
      return 'ok'
    }

    function formatTime(iso) {
      if (!iso) return '—'
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return String(iso)
      const pad = (n) => String(n).padStart(2, '0')
      return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    }

    function formatDuration(startedAt, endedAt) {
      if (!startedAt || !endedAt) return ''
      const ms = Date.parse(endedAt) - Date.parse(startedAt)
      if (!Number.isFinite(ms) || ms < 0) return ''
      if (ms < 1000) return `${ms}ms`
      const sec = ms / 1000
      if (sec < 60) return `${sec.toFixed(1)}s`
      const min = Math.floor(sec / 60)
      const rem = Math.round(sec % 60)
      return `${min}m${rem}s`
    }

    function formatCount(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '0'
      if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`
      if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
      return String(n)
    }

    function formatUsage(usage, t) {
      if (!usage || typeof usage !== 'object') return t('panel.noUsage')
      return t('panel.usage', {
        input: formatCount(usage.inputTokens ?? 0),
        output: formatCount(usage.outputTokens ?? 0),
        cache: formatCount(usage.cachedReadTokens ?? 0),
        thought: formatCount(usage.thoughtTokens ?? 0),
      })
    }

    function runStatusKey(status) {
      if (status === 'running') return 'status.running'
      if (status === 'completed') return 'status.completed'
      if (status === 'aborted') return 'status.aborted'
      if (status === 'error') return 'status.error'
      if (status === 'refusal') return 'status.refusal'
      if (status === 'max-tokens') return 'status.max-tokens'
      return 'status.ended'
    }

    async function fetchJson(url, signal) {
      const res = await fetch(url, { cache: 'no-store', signal })
      let data = null
      try {
        data = await res.json()
      } catch {
        data = null
      }
      if (!res.ok) {
        const message = (data && typeof data.error === 'string' && data.error) || `HTTP ${res.status}`
        throw new Error(message)
      }
      return data
    }

    async function fetchText(url, signal) {
      const res = await fetch(url, { cache: 'no-store', signal })
      if (!res.ok) {
        let message = `HTTP ${res.status}`
        try {
          const data = await res.json()
          if (data && typeof data.error === 'string' && data.error) message = data.error
        } catch {}
        throw new Error(message)
      }
      return res.text()
    }

    function makeToolRow(openRuns, fallbackT) {
      return function AgyToolRow(props) {
        const t = props.t || fallbackT
        const { phase, callId, block, sessionId } = props
        const [expanded, setExpanded] = useState(false)

        const state = toolRowState(phase, block)
        const description = safeArgText(block, 'description')
        const agySession = safeArgText(block, 'session')
        const rawArgs = safeRawArgs(block)
        const resultText = safeResultText(block)
        const hasDetail = rawArgs.length > 0 || resultText.length > 0

        const stateText =
          state === 'preparing'
            ? t('row.preparing')
            : state === 'running'
              ? t('row.running')
              : state === 'stopped'
                ? t('row.stopped')
                : state === 'error'
                  ? t('row.error')
                  : t('row.ok')

        const summary = description || stateText

        const handleOpen = useCallback(
          (event) => {
            event.stopPropagation()
            if (!sessionId) return
            openRuns(sessionId, {
              sessionId,
              agySession: agySession || undefined,
              description: description || undefined,
              callId,
            })
          },
          [sessionId, agySession, description, callId],
        )

        return h(
          'div',
          { className: 'agy-row', 'data-phase': phase || 'unknown' },
          h(StyleTag),
          h(
            'div',
            { className: 'agy-row-head' },
            h('span', { className: 'agy-row-dot', 'data-state': state, 'aria-hidden': true }),
            h('span', { className: 'agy-row-title' }, t('row.title')),
            agySession ? h('span', { className: 'agy-row-pill', title: agySession }, t('row.session', { key: agySession })) : null,
            h('span', { className: 'agy-row-summary', title: summary }, summary),
            h(
              'div',
              { className: 'agy-row-actions' },
              hasDetail
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'agy-row-toggle',
                      onClick: (e) => {
                        e.stopPropagation()
                        setExpanded((prev) => !prev)
                      },
                    },
                    expanded ? t('row.hideDetails') : t('row.details'),
                  )
                : null,
              h(
                'button',
                {
                  type: 'button',
                  className: 'agy-row-btn',
                  disabled: !sessionId,
                  onClick: handleOpen,
                },
                t('row.view'),
              ),
            ),
          ),
          expanded && hasDetail
            ? h(
                'div',
                { className: 'agy-row-detail' },
                [rawArgs, resultText].filter(Boolean).join('\n\n'),
              )
            : null,
        )
      }
    }

    function makePanel(fallbackT) {
      return function AgyRunsPanel(props) {
        const t = props.t || fallbackT
        const tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null
        const tab = tabInfo ? tabInfo.tab : null
        const visible = tab ? tab.visible !== false : true
        const navRevision = tab?.navigation?.revision ?? 0
        const navParams = tab?.navigation?.params
        const sessionId = props.sessionId || navParams?.sessionId || ''

        const [runs, setRuns] = useState([])
        const [selectedStem, setSelectedStem] = useState('')
        const [markdown, setMarkdown] = useState('')
        const [loadingRuns, setLoadingRuns] = useState(false)
        const [loadingMd, setLoadingMd] = useState(false)
        const [error, setError] = useState('')
        const lastNavRevisionRef = useRef(-1)

        const loadRuns = useCallback(
          async (signal, forceSelectLatest = false) => {
            if (!sessionId) return
            setLoadingRuns(true)
            try {
              const data = await fetchJson(`${API_PATH}?session=${encodeURIComponent(sessionId)}`, signal)
              const list = Array.isArray(data?.runs) ? data.runs : []
              setRuns(list)
              setError('')
              setSelectedStem((current) => {
                if (list.length === 0) return ''
                if (forceSelectLatest || !current || !list.some((item) => item.stem === current)) {
                  return list[0].stem
                }
                return current
              })
            } catch (err) {
              if (signal?.aborted) return
              setError(err instanceof Error ? err.message : String(err))
            } finally {
              if (!signal?.aborted) setLoadingRuns(false)
            }
          },
          [sessionId],
        )

        const loadTranscript = useCallback(
          async (stem, signal) => {
            if (!sessionId || !stem) {
              setMarkdown('')
              return
            }
            setLoadingMd(true)
            try {
              const text = await fetchText(
                `${API_PATH}?session=${encodeURIComponent(sessionId)}&run=${encodeURIComponent(stem)}&format=md`,
                signal,
              )
              if (signal?.aborted) return
              setMarkdown(text)
              setError('')
            } catch (err) {
              if (signal?.aborted) return
              setError(err instanceof Error ? err.message : String(err))
            } finally {
              if (!signal?.aborted) setLoadingMd(false)
            }
          },
          [sessionId],
        )

        useEffect(() => {
          if (!sessionId) {
            setRuns([])
            setSelectedStem('')
            setMarkdown('')
            return
          }
          const controller = new AbortController()
          const navChanged = lastNavRevisionRef.current !== navRevision
          lastNavRevisionRef.current = navRevision
          loadRuns(controller.signal, navChanged)
          return () => controller.abort()
        }, [sessionId, navRevision, loadRuns])

        useEffect(() => {
          if (!sessionId || !selectedStem) {
            setMarkdown('')
            return
          }
          const controller = new AbortController()
          loadTranscript(selectedStem, controller.signal)
          return () => controller.abort()
        }, [sessionId, selectedStem, loadTranscript])

        const hasRunning = useMemo(
          () => runs.some((run) => (run.status || (run.endedAt || run.stopReason ? 'ended' : 'running')) === 'running'),
          [runs],
        )

        const selectedRun = useMemo(
          () => runs.find((run) => run.stem === selectedStem) || null,
          [runs, selectedStem],
        )

        useEffect(() => {
          if (!sessionId || !visible || !hasRunning) return
          let active = true
          let inFlight = null
          const onAbort = () => {
            active = false
            inFlight?.abort()
          }
          const tabSignal = tab?.signal
          if (tabSignal?.aborted) return
          tabSignal?.addEventListener?.('abort', onAbort, { once: true })

          const timer = setInterval(() => {
            if (!active) return
            inFlight?.abort()
            const controller = new AbortController()
            inFlight = controller
            loadRuns(controller.signal, false)
            if (selectedStem) {
              loadTranscript(selectedStem, controller.signal)
            }
          }, POLL_MS)

          return () => {
            active = false
            clearInterval(timer)
            inFlight?.abort()
            tabSignal?.removeEventListener?.('abort', onAbort)
          }
        }, [sessionId, visible, hasRunning, selectedStem, tab?.signal, loadRuns, loadTranscript])

        const handleManualRefresh = useCallback(() => {
          if (!sessionId) return
          loadRuns(undefined, false)
          if (selectedStem) loadTranscript(selectedStem, undefined)
        }, [sessionId, selectedStem, loadRuns, loadTranscript])

        if (!sessionId) {
          return h('div', { className: 'agy-panel' }, h(StyleTag), h('div', { className: 'agy-empty' }, t('panel.noSession')))
        }

        return h(
          'div',
          { className: 'agy-panel' },
          h(StyleTag),
          h(
            'div',
            { className: 'agy-panel-head' },
            h(
              'div',
              { className: 'agy-panel-title' },
              h('span', null, t('panel.heading')),
              hasRunning ? h('span', { className: 'agy-panel-live' }, t('panel.polling')) : null,
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'agy-panel-btn',
                disabled: loadingRuns || loadingMd,
                onClick: handleManualRefresh,
              },
              t('panel.refresh'),
            ),
          ),
          error ? h('div', { className: 'agy-panel-err' }, t('panel.error', { message: error })) : null,
          h(
            'div',
            { className: 'agy-panel-list' },
            loadingRuns && runs.length === 0
              ? h('div', { className: 'agy-empty' }, t('panel.loading'))
              : runs.length === 0
                ? h('div', { className: 'agy-empty' }, t('panel.empty'))
                : runs.map((run) => {
                    const status = run.status || (run.endedAt || run.stopReason ? 'ended' : 'running')
                    const duration = formatDuration(run.startedAt, run.endedAt)
                    const active = run.stem === selectedStem
                    return h(
                      'button',
                      {
                        key: run.stem,
                        type: 'button',
                        className: 'agy-run',
                        'data-active': active,
                        onClick: () => setSelectedStem(run.stem),
                      },
                      h(
                        'div',
                        { className: 'agy-run-top' },
                        h(
                          'span',
                          { className: 'agy-run-time' },
                          duration ? `${formatTime(run.startedAt)} · ${duration}` : formatTime(run.startedAt),
                        ),
                        h('span', { className: 'agy-run-badge', 'data-status': status }, t(runStatusKey(status))),
                      ),
                      h(
                        'div',
                        { className: 'agy-run-meta' },
                        h('span', { className: 'agy-run-model' }, run.model || t('panel.modelDefault')),
                        h('span', { className: 'agy-run-usage' }, formatUsage(run.usage, t)),
                      ),
                    )
                  }),
          ),
          h(
            'div',
            { className: 'agy-viewer' },
            selectedRun
              ? h(
                  'div',
                  { className: 'agy-viewer-meta' },
                  h('span', null, t('panel.runId', { id: selectedRun.runId || selectedRun.stem })),
                  selectedRun.sessionId ? h('span', null, t('panel.agySession', { id: selectedRun.sessionId })) : null,
                  selectedRun.usage ? h('span', null, formatUsage(selectedRun.usage, t)) : null,
                )
              : null,
            h(
              'div',
              { className: 'agy-viewer-body' },
              !selectedStem
                ? h('div', { className: 'agy-empty' }, t('panel.selectRun'))
                : loadingMd && !markdown
                  ? h('div', { className: 'agy-empty' }, t('panel.loadingMd'))
                  : h('pre', { className: 'agy-md' }, markdown),
            ),
          ),
        )
      }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        const locale = ctx.get('locale') ?? null
        if (locale && typeof locale.register === 'function') {
          ctx.effect(() => locale.register(NS, 'en', EN), 'subagent-agy: en dictionary')
          ctx.effect(() => locale.register(NS, 'zh', ZH), 'subagent-agy: zh dictionary')
        }

        const fallbackT = locale && typeof locale.bind === 'function' ? locale.bind(NS) : createFallbackT()

        ctx.effect(
          () =>
            ctx.sidebarRightTabs.register({
              id: TAB_ID,
              kind: TAB_KIND,
              title: () => fallbackT('tab.title'),
              guide: [
                {
                  id: 'agy-runs',
                  order: 90,
                  title: () => fallbackT('tab.title'),
                  description: () => fallbackT('tab.description'),
                },
              ],
            }),
          'subagent-agy: sidebar tab type',
        )

        const AgyRunsPanel = makePanel(fallbackT)
        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.right.pane.tab', () =>
              ctx.slots.register(
                {
                  name: 'sidebar.right.pane.tab',
                  key: TAB_ID,
                  locale: NS,
                },
                AgyRunsPanel,
              ),
            ),
          'subagent-agy: sidebar tab body',
        )

        const openRuns = (sessionId, params) => {
          if (typeof ctx.sidebarRight?.openTab === 'function') {
            ctx.sidebarRight.openTab(TAB_KIND, { params: { ...params, sessionId } })
          }
        }
        const AgyToolRow = makeToolRow(openRuns, fallbackT)
        ctx.effect(
          () =>
            ctx.slots.inject('tool.call.toolview', () =>
              ctx.slots.register(
                {
                  name: 'tool.call.toolview',
                  key: 'subagent_agy',
                  locale: NS,
                  inject: (sessionId) => ({ sessionId }),
                },
                AgyToolRow,
              ),
            ),
          'subagent-agy: toolview',
        )
      },
    }
  },
})
