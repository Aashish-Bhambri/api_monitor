import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Activity, Ellipsis, ListFilter, Pause, Play, Plus, Trash2, Zap } from 'lucide-react'
import { Content, Sep, Topbar } from '@/components/layout/AppShell'
import { MonitorFormModal } from '@/components/MonitorFormModal'
import { Sparkline, UptimeBars } from '@/components/ui/charts'
import { Menu, MenuItem, useConfirm, useToast } from '@/components/ui/overlay'
import { Button, Card, Dot, Empty, ErrorNote, MethodBadge, PageHead, Segmented, Skeleton, StatusPill, Url } from '@/components/ui/ui'
import { useMonitorActions, useMonitors, useProjectStats } from '@/hooks/queries'
import { useNow, useProject } from '@/hooks/useProject'
import { ago, cn, intervalLabel, ms, pct } from '@/lib/format'
import { historyBars, staleFor } from '@/lib/stats'
import { HTTP_METHODS, type HttpMethod, type Monitor, type MonitorStatus, type StatsSummary } from '@/lib/types'

const STATUS_ORDER: Record<MonitorStatus, number> = { DOWN: 0, UP: 1, PENDING: 2, PAUSED: 3 }
type Filter = 'ALL' | MonitorStatus
type Sort = 'status' | 'latency' | 'uptime' | 'newest'

export function useMonitorRowActions() {
  const a = useMonitorActions()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn()
      toast(ok)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Action failed', 'down')
    }
  }
  return {
    dialog,
    test: (m: Monitor) =>
      run(async () => {
        const r = await a.test.mutateAsync(m.id)
        if (!r.success) throw new Error(`Check failed · ${r.statusCode ?? r.error ?? 'no response'} · ${ms(r.responseTime)}`)
      }, 'Check passed'),
    pause: (m: Monitor) => run(() => a.pause.mutateAsync(m.id), 'Monitor paused'),
    resume: (m: Monitor) => run(() => a.resume.mutateAsync(m.id), 'Monitor resumed'),
    remove: async (m: Monitor, after?: () => void) => {
      const ok = await confirm({
        title: 'Delete monitor?',
        desc: `${m.method} ${m.url} and all of its checks, incidents and logs will be permanently deleted.`,
        action: 'Delete monitor',
      })
      if (ok) await run(() => a.remove.mutateAsync(m.id), 'Monitor deleted').then(after)
    },
  }
}

export default function MonitorsPage() {
  const { project } = useProject()
  const { data: monitors, isLoading, error, refetch } = useMonitors(project?.id)
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const now = useNow(5000)
  const actions = useMonitorRowActions()

  const filter = (params.get('status') as Filter) || 'ALL'
  const method = (params.get('method') as HttpMethod | null) ?? null
  const sort = (params.get('sort') as Sort) || 'status'
  const range = (params.get('range') as '1h' | '24h' | '7d') || '24h'
  const { data: stats } = useProjectStats(project?.id, range)
  const set = (k: string, v: string | null) =>
    setParams((p) => {
      if (v == null) p.delete(k)
      else p.set(k, v)
      return p
    })

  const rows = useMemo(() => {
    const empty: StatsSummary = { total: 0, failed: 0, uptime: null, p50: null, p95: null, avg: null, max: null }
    const list = (monitors ?? []).map((m) => {
      const s = stats?.monitors[m.id] ?? empty
      return { m, s: { ...s, slow: (s.p50 ?? 0) >= 1000 } }
    })
    const filtered = list.filter(({ m }) => (filter === 'ALL' || m.status === filter) && (!method || m.method === method))
    return filtered.sort((a, b) => {
      if (sort === 'latency') return (b.s.p50 ?? -1) - (a.s.p50 ?? -1)
      if (sort === 'uptime') return (a.s.uptime ?? 101) - (b.s.uptime ?? 101)
      if (sort === 'newest') return b.m.createdAt.localeCompare(a.m.createdAt)
      return STATUS_ORDER[a.m.status] - STATUS_ORDER[b.m.status] || a.m.url.localeCompare(b.m.url)
    })
  }, [monitors, stats, filter, method, sort])

  const count = (s: MonitorStatus) => monitors?.filter((m) => m.status === s).length ?? 0
  const totalChecks = rows.reduce((n, r) => n + r.s.total, 0)

  const chip = (value: Filter, label: string, n: number, dot?: React.ReactNode) => (
    <button
      onClick={() => set('status', value === 'ALL' ? null : value)}
      className={cn(
        'inline-flex h-[30px] cursor-pointer items-center gap-[7px] rounded-[7px] border px-2.5 text-[12.5px] transition-colors',
        filter === value ? 'border-line-strong bg-hover text-fg' : 'border-line bg-surface text-fg-2 hover:border-line-strong',
      )}
    >
      {dot}
      {label} <b className="font-mono text-[11.5px] font-medium text-muted">{n}</b>
    </button>
  )

  return (
    <>
      <Topbar
        crumbs={
          <>
            <span>{project?.name}</span>
            <Sep />
            <b>Monitors</b>
          </>
        }
        right={
          <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
            New monitor
          </Button>
        }
      />
      <Content>
        <PageHead title="Monitors" desc="HTTP checks scheduled by the worker queue. Click a row for history, incidents and logs." />
        <div className="flex flex-wrap items-center gap-2">
          {chip('ALL', 'All', monitors?.length ?? 0)}
          {chip('UP', 'Up', count('UP'), <Dot tone="up" halo={false} />)}
          {chip('DOWN', 'Down', count('DOWN'), <Dot tone="down" halo={false} />)}
          {chip('PAUSED', 'Paused', count('PAUSED'), <Dot tone="idle" halo={false} />)}
          {chip('PENDING', 'Pending', count('PENDING'), <span className="size-[7px] rounded-full border-[1.5px] border-idle" />)}
          <span className="flex-1" />
          <Menu
            trigger={(t) => (
              <button onClick={t} className="inline-flex h-[30px] cursor-pointer items-center gap-[7px] rounded-[7px] border border-line bg-surface px-2.5 text-[12.5px] text-fg-2 hover:border-line-strong">
                <ListFilter size={15} className="text-muted" />
                Method: {method ?? 'Any'}
              </button>
            )}
          >
            {(close) =>
              [null, ...HTTP_METHODS].map((m) => (
                <MenuItem
                  key={m ?? 'any'}
                  onClick={() => {
                    set('method', m)
                    close()
                  }}
                >
                  {m ? <MethodBadge method={m} small /> : 'Any method'}
                </MenuItem>
              ))
            }
          </Menu>
          <Menu
            trigger={(t) => (
              <button onClick={t} className="inline-flex h-[30px] cursor-pointer items-center rounded-[7px] border border-line bg-surface px-2.5 text-[12.5px] text-fg-2 hover:border-line-strong">
                Sort: {{ status: 'Status', latency: 'Slowest', uptime: 'Lowest uptime', newest: 'Newest' }[sort]}
              </button>
            )}
          >
            {(close) =>
              (['status', 'latency', 'uptime', 'newest'] as Sort[]).map((s) => (
                <MenuItem
                  key={s}
                  onClick={() => {
                    set('sort', s === 'status' ? null : s)
                    close()
                  }}
                >
                  {{ status: 'Status', latency: 'Slowest first', uptime: 'Lowest uptime first', newest: 'Newest first' }[s]}
                </MenuItem>
              ))
            }
          </Menu>
          <Segmented size="sm" options={['1h', '24h', '7d'] as const} value={range as '1h' | '24h' | '7d'} onChange={(v) => set('range', v === '24h' ? null : v)} />
        </div>

        {error ? (
          <ErrorNote error={error} onRetry={refetch} />
        ) : (
          <Card className="overflow-x-auto">
            <table className="tbl min-w-[880px]">
              <thead>
                <tr>
                  <th>Status</th>
                  <th className="w-full">Endpoint</th>
                  <th>Last 45 checks</th>
                  <th className="text-right">Uptime {range}</th>
                  <th>Latency</th>
                  <th className="text-right">p50</th>
                  <th className="text-right">p95</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {isLoading &&
                  Array.from({ length: 5 }, (_, i) => (
                    <tr key={i}>
                      <td colSpan={8}>
                        <Skeleton className="h-8" />
                      </td>
                    </tr>
                  ))}
                {rows.map(({ m, s }) => {
                  const tone = m.status === 'DOWN' ? 'text-down' : s.slow ? 'text-warn' : 'text-fg'
                  return (
                    <tr key={m.id} className="cursor-pointer hover:bg-hover/60" onClick={() => navigate(`/app/monitors/${m.id}`)}>
                      <td className="pr-0">
                        <StatusPill status={m.status} />
                      </td>
                      <td className="max-w-0">
                        <div className="flex items-center gap-2.5">
                          <MethodBadge method={m.method} />
                          <Url url={m.url} className="truncate" />
                        </div>
                        <div className="mt-[3px] font-mono text-[11.5px] text-faint">
                          every {intervalLabel(m.interval)} · last check{' '}
                          <span className={staleFor(m, now) ? 'text-warn' : undefined} title={staleFor(m, now) ? 'Overdue: the check scheduler may not be running' : undefined}>
                            {ago(m.results[0]?.checkedAt, now)}
                          </span>
                          {m.results[0] && (
                            <>
                              {' · '}
                              <span className={m.results[0].success ? 'text-muted' : 'text-down'}>{m.results[0].statusCode ?? 'no response'}</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td>
                        <UptimeBars bars={historyBars(m.results, 45)} height={20} className="w-[180px]" />
                      </td>
                      <td className={cn('tabular text-right font-mono', m.status === 'DOWN' ? 'text-down' : 'text-fg')}>{pct(s.uptime)}</td>
                      <td>
                        <Sparkline
                          values={m.results.slice(0, 40).reverse().map((r) => r.responseTime)}
                          width={80}
                          color={m.status === 'DOWN' ? 'var(--color-down)' : s.slow ? 'var(--color-warn)' : 'var(--color-fg-2)'}
                        />
                      </td>
                      <td className={cn('tabular text-right font-mono', tone)}>{ms(s.p50)}</td>
                      <td className="tabular text-right font-mono text-muted">{ms(s.p95)}</td>
                      <td className="pl-1">
                        <Menu
                          trigger={(t) => (
                            <button aria-label="Monitor actions" onClick={t} className="cursor-pointer rounded-md p-1 text-faint hover:bg-hover hover:text-fg">
                              <Ellipsis size={16} />
                            </button>
                          )}
                        >
                          {(close) => (
                            <>
                              <MenuItem icon={<Zap size={14} />} onClick={() => (close(), actions.test(m))}>
                                Run check now
                              </MenuItem>
                              {m.status === 'PAUSED' ? (
                                <MenuItem icon={<Play size={14} />} onClick={() => (close(), actions.resume(m))}>
                                  Resume
                                </MenuItem>
                              ) : (
                                <MenuItem icon={<Pause size={14} />} onClick={() => (close(), actions.pause(m))}>
                                  Pause
                                </MenuItem>
                              )}
                              <MenuItem danger icon={<Trash2 size={14} />} onClick={() => (close(), actions.remove(m))}>
                                Delete
                              </MenuItem>
                            </>
                          )}
                        </Menu>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!isLoading && rows.length === 0 && (
              <Empty
                icon={Activity}
                title={monitors?.length ? 'No monitors match these filters' : 'No monitors yet'}
                desc={monitors?.length ? 'Try a different status or method.' : 'Add an endpoint and we’ll start checking it right away.'}
                action={
                  monitors?.length ? (
                    <Button onClick={() => setParams({})}>Clear filters</Button>
                  ) : (
                    <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                      New monitor
                    </Button>
                  )
                }
              />
            )}
          </Card>
        )}
        <div className="flex gap-[18px] font-mono text-[11.5px] text-faint">
          <span>
            {rows.length} monitor{rows.length === 1 ? '' : 's'} · {totalChecks.toLocaleString()} checks in range
          </span>
          <span className="ml-auto">Auto-refresh every 15s</span>
        </div>
      </Content>
      <MonitorFormModal open={creating} onClose={() => setCreating(false)} />
      {actions.dialog}
    </>
  )
}
