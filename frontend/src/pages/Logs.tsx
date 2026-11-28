import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AlignLeft, Copy, ListFilter, Search, TriangleAlert, X } from 'lucide-react'
import { Sep, Topbar } from '@/components/layout/AppShell'
import { Menu, MenuItem, useToast } from '@/components/ui/overlay'
import { Button, Dot, Empty, ErrorNote, MethodBadge, Pill, Segmented, Skeleton, Url } from '@/components/ui/ui'
import { useLogs } from '@/hooks/queries'
import { useNow, useProject } from '@/hooks/useProject'
import { clock, cn, dateTime, ms, outcome, parseExecution, pathOf, RANGES, type CheckOutcome } from '@/lib/format'
import type { LogWithMonitor } from '@/lib/types'

type R = '15m' | '1h' | '24h'
const outcomeColor: Record<CheckOutcome, string> = {
  SUCCESS: 'text-up',
  SLOW: 'text-warn',
  HTTP_ERROR: 'text-down',
  TIMEOUT: 'text-down',
  NETWORK_ERROR: 'text-down',
}

function enrich(l: LogWithMonitor) {
  const r = parseExecution(l.executionResult)
  return { l, r, o: r ? outcome({ ...r, error: l.error }) : ('SUCCESS' as CheckOutcome) }
}

export default function LogsPage() {
  const { project } = useProject()
  const [live, setLive] = useState(true)
  const { data = [], isLoading, error, refetch } = useLogs(live)
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const now = useNow(10_000)
  const toast = useToast()
  const range = (params.get('range') as R) || '1h'
  const monitorId = params.get('monitor')
  const failuresOnly = params.get('failures') === '1'
  const set = (k: string, v: string | null) =>
    setParams((p) => {
      if (v == null) p.delete(k)
      else p.set(k, v)
      return p
    })

  const projectLogs = useMemo(() => data.filter((l) => l.monitor.projectId === project?.id).map(enrich), [data, project?.id])
  const monitors = useMemo(() => {
    const m = new Map<string, LogWithMonitor['monitor']>()
    projectLogs.forEach(({ l }) => m.set(l.monitorId, l.monitor))
    return [...m.values()]
  }, [projectLogs])

  const rows = useMemo(() => {
    const from = now - RANGES[range]
    const s = q.trim().toLowerCase()
    return projectLogs.filter(({ l, o }) => {
      if (new Date(l.createdAt).getTime() < from) return false
      if (monitorId && l.monitorId !== monitorId) return false
      if (failuresOnly && o === 'SUCCESS') return false
      if (s && !`${l.monitor.method} ${l.monitor.url} ${o} ${l.error ?? ''}`.toLowerCase().includes(s)) return false
      return true
    })
  }, [projectLogs, range, monitorId, failuresOnly, q, now])

  // histogram: 72 buckets over the range
  const hist = useMemo(() => {
    const n = 72
    const from = now - RANGES[range]
    const size = RANGES[range] / n
    const b = Array.from({ length: n }, () => ({ total: 0, fail: 0 }))
    rows.forEach(({ l, o }) => {
      const i = Math.min(n - 1, Math.floor((new Date(l.createdAt).getTime() - from) / size))
      if (i < 0) return
      b[i].total++
      if (o !== 'SUCCESS') b[i].fail++
    })
    const max = Math.max(1, ...b.map((x) => x.total))
    return b.map((x) => ({ ...x, h: x.total ? 18 + (x.total / max) * 82 : 6 }))
  }, [rows, range, now])

  const selected = rows.find((r) => r.l.id === params.get('id')) ?? null
  const selMonitor = monitors.find((m) => m.id === monitorId)

  return (
    <>
      <Topbar
        crumbs={<><span>{project?.name}</span><Sep /><b>Logs</b></>}
        right={
          <button onClick={() => setLive((v) => !v)} className={cn('flex cursor-pointer items-center gap-[7px] font-mono text-[11.5px]', live ? 'text-up' : 'text-muted')} title={live ? 'Pause live updates' : 'Resume live updates'}>
            <Dot tone={live ? 'up' : 'idle'} />
            {live ? 'Live' : 'Paused'}
          </button>
        }
      />
      <div className={cn('grid min-h-0 flex-1 grid-cols-1', selected && 'lg:grid-cols-[minmax(0,1fr)_420px]')}>
        <div className="flex min-w-0 flex-col lg:border-r lg:border-line">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <div className="flex h-[34px] min-w-[200px] flex-1 basis-full items-center gap-2 rounded-[7px] border border-line-strong bg-canvas px-[11px] text-faint focus-within:border-fg md:basis-auto">
              <Search size={16} strokeWidth={1.7} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by URL, result or error…" className="w-full bg-transparent font-mono text-xs text-fg outline-none placeholder:text-faint" />
            </div>
            <Button variant={failuresOnly ? 'primary' : 'secondary'} onClick={() => set('failures', failuresOnly ? null : '1')}>
              Failures only
            </Button>
            <Menu
              trigger={(t) => (
                <Button icon={ListFilter} onClick={t}>
                  Monitor: {selMonitor ? pathOf(selMonitor.url).slice(0, 18) : 'All'}
                </Button>
              )}
            >
              {(close) => (
                <>
                  <MenuItem onClick={() => (close(), set('monitor', null))}>All monitors</MenuItem>
                  {monitors.map((m) => (
                    <MenuItem key={m.id} onClick={() => (close(), set('monitor', m.id))}>
                      <MethodBadge method={m.method} small />
                      <span className="truncate font-mono text-xs">{pathOf(m.url)}</span>
                    </MenuItem>
                  ))}
                </>
              )}
            </Menu>
            <Segmented options={['15m', '1h', '24h'] as const} value={range} onChange={(v) => set('range', v === '1h' ? null : v)} />
          </div>
          <div className="flex h-[34px] items-end gap-[2px] border-b border-line px-4 pb-2.5" aria-hidden>
            {hist.map((b, i) => (
              <i key={i} className={cn('flex-1 rounded-[1px]', b.fail ? 'bg-down/80' : 'bg-line-strong')} style={{ height: `${b.h}%` }} title={`${b.total} checks, ${b.fail} failed`} />
            ))}
          </div>
          <div className="grid grid-cols-[64px_44px_1fr_64px] gap-3.5 border-b border-line px-4 py-[9px] text-[11.5px] text-faint md:grid-cols-[150px_108px_62px_1fr_74px]">
            <span>Timestamp</span>
            <span className="hidden md:block">Result</span>
            <span>Status</span>
            <span>Request</span>
            <span className="text-right">Duration</span>
          </div>
          {error && <div className="p-4"><ErrorNote error={error} onRetry={refetch} /></div>}
          {isLoading && <div className="space-y-2 p-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-6" />)}</div>}
          {!isLoading && rows.length === 0 && <Empty icon={AlignLeft} title="No logs in this range" desc="Each scheduled check writes a log entry. Try a longer range or clear filters." />}
          <div className="overflow-y-auto">
            {rows.map(({ l, r, o }) => (
              <button
                key={l.id}
                onClick={() => set('id', l.id === selected?.l.id ? null : l.id)}
                className={cn(
                  'grid w-full cursor-pointer grid-cols-[64px_44px_1fr_64px] items-center gap-3.5 md:grid-cols-[150px_108px_62px_1fr_74px] border-b border-line/60 px-4 py-[7px] text-left font-mono text-xs hover:bg-hover/50',
                  selected?.l.id === l.id && 'bg-hover shadow-[inset_2px_0_0_var(--color-fg)]',
                )}
              >
                <span className="text-faint">
                  <span className="md:hidden">{clock(l.createdAt, true)}</span>
                  <span className="hidden md:inline">{dateTime(l.createdAt)}</span>
                </span>
                <span className={cn('hidden text-[11px] font-medium md:block', outcomeColor[o])}>{o}</span>
                <span className={r?.success ? 'text-fg-2' : 'text-down'}>{r?.statusCode ?? '—'}</span>
                <span className="flex min-w-0 items-center gap-2.5 text-fg-2">
                  <MethodBadge method={l.monitor.method} small />
                  <span className="truncate">{l.monitor.url.replace(/^https?:\/\//, '')}</span>
                </span>
                <span className="tabular text-right text-fg-2">{ms(r?.responseTime)}</span>
              </button>
            ))}
          </div>
        </div>

        {selected && (
          <div className="fixed inset-0 z-40 flex flex-col gap-4 overflow-y-auto bg-canvas p-[18px] lg:static lg:z-auto">
            <div className="flex items-center gap-2.5">
              <Pill tone={selected.o === 'SUCCESS' ? 'up' : 'down'}>{selected.o}</Pill>
              <span className="truncate font-mono text-[11.5px] text-faint">{selected.l.id}</span>
              <button aria-label="Close details" onClick={() => set('id', null)} className="ml-auto cursor-pointer text-faint hover:text-fg">
                <X size={16} />
              </button>
            </div>
            <div>
              <div className="flex items-center gap-2.5 text-[15px] font-medium">
                <MethodBadge method={selected.l.monitor.method} />
                <Url url={selected.l.monitor.url} className="truncate" />
              </div>
              <div className="mt-1.5 font-mono text-[11.5px] text-muted">{new Date(selected.l.createdAt).toISOString().replace('T', ' ').replace('Z', ' UTC')}</div>
            </div>
            {selected.l.error && (
              <div>
                <div className="mb-1.5 text-xs font-medium text-fg-2">Error</div>
                <pre className="overflow-x-auto rounded-lg border border-line bg-surface px-3.5 py-3 font-mono text-[11.5px] leading-[1.65] whitespace-pre-wrap text-down">{selected.l.error}</pre>
              </div>
            )}
            <div>
              <div className="mb-1.5 text-xs font-medium text-fg-2">Request details</div>
              <Json value={selected.l.requestDetails} />
            </div>
            <div>
              <div className="mb-1.5 text-xs font-medium text-fg-2">Execution result</div>
              <Json value={selected.r ?? selected.l.executionResult} />
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                icon={Copy}
                onClick={() => {
                  const m = selected.l.monitor
                  navigator.clipboard.writeText(`curl -X ${m.method} '${m.url}' --max-time 10`)
                  toast('cURL command copied')
                }}
              >
                Copy as cURL
              </Button>
              {selected.o !== 'SUCCESS' && (
                <Link to="/app/incidents">
                  <Button size="sm" icon={TriangleAlert}>View incidents</Button>
                </Link>
              )}
              <Link to={`/app/monitors/${selected.l.monitorId}`}>
                <Button size="sm" variant="ghost">Open monitor</Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

/** Minimal syntax-highlighted JSON. */
export function Json({ value }: { value: unknown }) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  const parts = (text ?? 'null').split(/("(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b-?\d+(?:\.\d+)?\b|\btrue\b|\bfalse\b|\bnull\b)/g)
  return (
    <pre className="overflow-x-auto rounded-lg border border-line bg-surface px-3.5 py-3 font-mono text-[11.5px] leading-[1.65] text-fg-2">
      {parts.map((p, i) => {
        if (i % 2 === 0) return p
        const isKey = /^"/.test(p) && /^\s*:/.test(parts[i + 1] ?? '')
        const cls = isKey ? 'text-post' : p.startsWith('"') ? 'text-[#B7D9A8]' : /^(true|false|null)$/.test(p) ? 'text-patch' : 'text-put'
        return <span key={i} className={cls}>{p}</span>
      })}
    </pre>
  )
}
