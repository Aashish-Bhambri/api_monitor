import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Check, ChevronRight, Plus, TriangleAlert } from 'lucide-react'
import { Content, Topbar } from '@/components/layout/AppShell'
import { MonitorFormModal } from '@/components/MonitorFormModal'
import { LineChart, UptimeBars } from '@/components/ui/charts'
import { useToast } from '@/components/ui/overlay'
import { Button, Card, CardHeader, Dot, Empty, ErrorNote, MethodBadge, PageHead, Segmented, Skeleton, Stat, StatRow, statusTone, Url, type Tone } from '@/components/ui/ui'
import { useIncidents, useMonitorActions, useMonitors, useProjectStats } from '@/hooks/queries'
import { useNow, useProject } from '@/hooks/useProject'
import { clock, cn, dateShort, duration, intervalLabel, ms, num, pathOf, pct, RANGES, whenShort } from '@/lib/format'
import { historyBars, incidentEnd, incidentSeconds, staleFor } from '@/lib/stats'
import { StaleChecksBanner } from '@/components/StaleChecksBanner'

type OvRange = '1h' | '24h' | '7d' | '30d'

export default function Overview() {
  const { project } = useProject()
  const { data: monitors, isLoading, error, refetch } = useMonitors(project?.id)
  const { data: allIncidents = [] } = useIncidents()
  const { resolveIncident, acknowledgeIncident } = useMonitorActions()
  const [range, setRange] = useState<OvRange>('24h')
  const { data: stats, isLoading: statsLoading } = useProjectStats(project?.id, range)
  const [creating, setCreating] = useState(false)
  const now = useNow()
  const toast = useToast()
  const navigate = useNavigate()

  const incidents = useMemo(() => allIncidents.filter((i) => i.monitor.projectId === project?.id), [allIncidents, project?.id])
  const ongoing = incidents.filter((i) => i.status === 'ONGOING')
  const list = useMemo(() => monitors ?? [], [monitors])

  // Uptime, percentiles and the chart come from the server over the whole range;
  // incident bands and events come from the incidents list.
  const rangeIncidents = useMemo(() => incidents.filter((i) => incidentEnd(i, now) >= now - RANGES[range]), [incidents, range, now])
  const data = {
    total: stats?.total ?? 0,
    uptime: stats?.uptime ?? null,
    p50: stats?.p50 ?? null,
    prevUptime: stats?.previous.uptime ?? null,
    prevP50: stats?.previous.p50 ?? null,
    incidents: rangeIncidents,
    mttr: stats?.incidents.mttr ?? null,
    buckets: (stats?.series ?? []).map((p) => ({ ...p, t: new Date(p.t).getTime() })),
  }

  const counts = { UP: 0, DOWN: 0, PAUSED: 0, PENDING: 0 }
  list.forEach((m) => counts[m.status]++)
  const active = list.length - counts.PAUSED
  const hosts = new Set(list.map((m) => { try { return new URL(m.url).host } catch { return m.url } })).size
  const intervals = list.map((m) => m.interval)

  // Recent events from incidents + monitor creation
  const events = useMemo(() => {
    type Ev = { t: string; tone: Tone; title: React.ReactNode; url: string; id: string }
    const out: Ev[] = []
    for (const i of incidents) {
      out.push({ t: i.startedAt, tone: 'down', id: `${i.id}-s`, url: i.monitor.url, title: <>Went down{i.cause ? <> · <span className="font-mono text-down">{i.cause.match(/HTTP (\d{3})/)?.[1] ?? 'error'}</span></> : null}</> })
      if (i.resolvedAt) out.push({ t: i.resolvedAt, tone: 'up', id: `${i.id}-r`, url: i.monitor.url, title: <>Recovered after {duration(incidentSeconds(i, now))}</> })
    }
    for (const m of list) {
      const slow = m.results[0]
      if (slow?.success && slow.responseTime >= 1000) out.push({ t: slow.checkedAt, tone: 'warn', id: `${m.id}-slow`, url: m.url, title: <>Slow response · <span className="font-mono text-warn">{ms(slow.responseTime)}</span></> })
      out.push({ t: m.createdAt, tone: 'idle', id: `${m.id}-c`, url: m.url, title: 'Monitor created' })
    }
    return out.sort((a, b) => b.t.localeCompare(a.t)).slice(0, 5)
  }, [incidents, list, now])

  const banner = ongoing[0]
  const bands = data.incidents.map((i) => [new Date(i.startedAt).getTime(), incidentEnd(i, now)] as [number, number])
  const hasChart = data.buckets.some((b) => b.count > 0)
  const delta = (a: number | null, b: number | null, unit: string, lowerIsGood: boolean) => {
    if (a == null || b == null) return { text: `across ${num(data.total)} checks`, tone: 'flat' as const }
    const d = a - b
    const good = lowerIsGood ? d <= 0 : d >= 0
    return { text: `${d >= 0 ? '+' : '−'}${unit === '%' ? Math.abs(d).toFixed(2) : num(Math.round(Math.abs(d)))}${unit} vs previous ${range}`, tone: Math.abs(d) < 0.005 ? ('flat' as const) : good ? ('good' as const) : ('bad' as const) }
  }
  const upDelta = delta(data.uptime, data.prevUptime, '%', false)
  const p50Delta = delta(data.p50, data.prevP50, 'ms', true)

  return (
    <>
      <Topbar crumbs={<b>Overview</b>} right={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New monitor</Button>} />
      <Content>
        <PageHead
          title="Overview"
          desc={list.length ? `${list.length} monitor${list.length === 1 ? '' : 's'} across ${hosts} host${hosts === 1 ? '' : 's'} · checks running every ${intervalLabel(Math.min(...intervals))}${Math.min(...intervals) !== Math.max(...intervals) ? `–${intervalLabel(Math.max(...intervals))}` : ''}` : project?.name}
          actions={<Segmented options={['1h', '24h', '7d', '30d'] as const} value={range} onChange={setRange} />}
        />

        {banner && (
          <div className="flex flex-wrap items-center gap-3.5 rounded-lg border border-down/28 bg-gradient-to-r from-down/9 to-down/2 py-3 pr-3.5 pl-4">
            <div className="grid size-7 flex-none place-items-center rounded-[7px] bg-down/12 text-down">
              <TriangleAlert size={16} strokeWidth={1.7} />
            </div>
            <div className="min-w-0">
              <div className="truncate font-medium">
                {banner.monitor.method} {pathOf(banner.monitor.url)} is down <span className="font-normal text-muted">— {banner.cause ?? 'check failing'}</span>
              </div>
              <div className="mt-0.5 font-mono text-[11.5px] text-muted">
                Ongoing for {duration((now - new Date(banner.startedAt).getTime()) / 1000)} · started {clock(banner.startedAt, true)}
                {ongoing.length > 1 && ` · ${ongoing.length - 1} more open incident${ongoing.length > 2 ? 's' : ''}`}
                {banner.acknowledgedAt && <span className="text-warn"> · acknowledged{banner.acknowledgedBy ? ` by ${banner.acknowledgedBy}` : ''}</span>}
              </div>
            </div>
            <div className="flex flex-none gap-2 sm:ml-auto">
              {banner.acknowledgedAt ? (
                <Button
                  size="sm"
                  loading={resolveIncident.isPending}
                  onClick={() => resolveIncident.mutateAsync(banner.id).then(() => toast('Incident resolved'), (e) => toast(e.message, 'down'))}
                >
                  Resolve
                </Button>
              ) : (
                <Button
                  size="sm"
                  icon={Check}
                  loading={acknowledgeIncident.isPending}
                  onClick={() => acknowledgeIncident.mutateAsync(banner.id).then(() => toast('Incident acknowledged'), (e) => toast(e.message, 'down'))}
                >
                  Acknowledge
                </Button>
              )}
              <Button size="sm" variant="primary" onClick={() => navigate(`/app/incidents?id=${banner.id}`)}>
                View incident
              </Button>
            </div>
          </div>
        )}

        {(() => {
          const stale = list.map((m) => staleFor(m, now)).filter((s): s is number => s != null)
          return stale.length ? <StaleChecksBanner count={stale.length} staleSeconds={Math.min(...stale)} /> : null
        })()}

        {error && <ErrorNote error={error} onRetry={refetch} />}

        {isLoading || (statsLoading && !stats) ? (
          <Skeleton className="h-[106px]" />
        ) : (
          <StatRow>
            <Stat label={<><Dot tone={counts.DOWN ? 'down' : 'up'} halo={false} />Operational</>} value={counts.UP} unit={`/ ${active} active`} sub={`${counts.DOWN} down · ${counts.PAUSED} paused · ${counts.PENDING} pending`} />
            <Stat label={`Uptime · ${range}`} value={data.uptime == null ? '—' : pct(data.uptime).replace('%', '')} unit={data.uptime == null ? undefined : '%'} sub={upDelta.text} subTone={upDelta.tone} />
            <Stat label="Response time · p50" value={data.p50 == null ? '—' : num(data.p50)} unit={data.p50 == null ? undefined : 'ms'} sub={p50Delta.text} subTone={p50Delta.tone} />
            <Stat label={`Incidents · ${range}`} value={data.incidents.length} unit={`${ongoing.length} open`} sub={data.mttr == null ? 'no resolved incidents' : `MTTR ${duration(data.mttr)}`} />
          </StatRow>
        )}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Card>
            <CardHeader
              title="Response time"
              sub="all monitors"
              right={
                <div className="flex gap-3.5 text-[11.5px] text-muted">
                  <span className="flex items-center gap-1.5"><i className="h-0.5 w-2.5 bg-fg" />p50</span>
                  <span className="flex items-center gap-1.5"><i className="h-0.5 w-2.5 bg-faint" />p95</span>
                  <span className="flex items-center gap-1.5"><i className="size-2 rounded-[2px] bg-down/50" />incident</span>
                </div>
              }
            />
            <div className="pt-3.5 pr-2 pb-2">
              {statsLoading && !stats ? (
                <Skeleton className="h-[250px]" />
              ) : hasChart ? (
                <LineChart
                  height={250}
                  xs={data.buckets.map((b) => b.t)}
                  domain={stats ? [new Date(stats.from).getTime(), new Date(stats.to).getTime()] : undefined}
                  series={[
                    { key: 'p95', label: 'p95', values: data.buckets.map((b) => b.p95), color: 'var(--color-faint)', dash: '3 3', width: 1.2 },
                    { key: 'p50', label: 'p50', values: data.buckets.map((b) => b.p50), color: 'var(--color-fg)', fill: true },
                  ]}
                  bands={bands}
                  xLabel={(x) => (range === '7d' || range === '30d' ? new Date(x).toLocaleDateString('en-US', { month: 'short', day: '2-digit' }) : clock(new Date(x).toISOString()))}
                  tooltip={(i) => {
                    const b = data.buckets[i]
                    return (
                      <>
                        <div className="font-mono text-[10.5px] text-muted">
                          {range === '7d' || range === '30d' ? `${dateShort(new Date(b.t).toISOString())} ` : ''}
                          {clock(new Date(b.t).toISOString())} · {b.count} check{b.count === 1 ? '' : 's'}
                        </div>
                        <div className="mt-0.5 font-mono text-[13px]">p50 {ms(b.p50)}</div>
                        <div className="font-mono text-[11px] text-muted">p95 {ms(b.p95)}</div>
                      </>
                    )
                  }}
                />
              ) : (
                <Empty title="No checks in this range" desc="Results appear here once the worker has run your monitors." />
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Recent events" right={<Button variant="ghost" size="sm" onClick={() => navigate('/app/incidents')}>View all</Button>} />
            {events.length === 0 ? (
              <Empty title="Nothing yet" />
            ) : (
              <ul>
                {events.map((e) => (
                  <li key={e.id} className="grid grid-cols-[16px_1fr_auto] items-start gap-2.5 border-b border-line px-4 py-[11px] last:border-b-0">
                    <Dot tone={e.tone} className="mt-1.5" />
                    <div className="min-w-0 text-[12.5px]">
                      {e.title}
                      <div className="truncate">
                        <Url url={e.url} className="text-[11.5px]" />
                      </div>
                    </div>
                    <span className="font-mono text-[11px] whitespace-nowrap text-faint">{whenShort(e.t)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="overflow-hidden">
          <CardHeader title="Monitors" sub={`history: last 60 checks · uptime and p50: ${range}`} right={<Button variant="ghost" size="sm" onClick={() => navigate('/app/monitors')}>All monitors <ChevronRight size={14} /></Button>} />
          {list.length === 0 && !isLoading ? (
            <Empty title="No monitors yet" desc="Add your first endpoint to start collecting checks." action={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New monitor</Button>} />
          ) : (
            <div className="overflow-x-auto">
            <table className="tbl min-w-[640px]">
              <thead>
                <tr>
                  <th />
                  <th className="w-full">Endpoint</th>
                  <th>History</th>
                  <th className="text-right">Uptime</th>
                  <th className="text-right">p50</th>
                </tr>
              </thead>
              <tbody>
                {[...list]
                  .sort((a, b) => ({ DOWN: 0, UP: 1, PENDING: 2, PAUSED: 3 })[a.status] - ({ DOWN: 0, UP: 1, PENDING: 2, PAUSED: 3 })[b.status])
                  .slice(0, 6)
                  .map((m) => {
                    const s = stats?.monitors[m.id]
                    const slow = (s?.p50 ?? 0) >= 1000
                    return (
                      <tr key={m.id} className="cursor-pointer hover:bg-hover/60" onClick={() => navigate(`/app/monitors/${m.id}`)}>
                        <td className="w-5 pr-0"><Dot tone={statusTone[m.status]} /></td>
                        <td className="max-w-0">
                          <Link to={`/app/monitors/${m.id}`} className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                            <MethodBadge method={m.method} />
                            <Url url={m.url} className="truncate" />
                          </Link>
                        </td>
                        <td><UptimeBars bars={historyBars(m.results, 60)} height={18} className="w-[200px] xl:w-[300px]" /></td>
                        <td className={cn('tabular text-right font-mono', m.status === 'DOWN' ? 'text-down' : 'text-fg-2')}>{pct(s?.uptime ?? null)}</td>
                        <td className={cn('tabular text-right font-mono', m.status === 'DOWN' ? 'text-down' : slow ? 'text-warn' : 'text-fg-2')}>{ms(s?.p50)}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
            </div>
          )}
        </Card>
      </Content>
      <MonitorFormModal open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
