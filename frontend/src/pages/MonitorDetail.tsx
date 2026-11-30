import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ChevronRight, Clock, Copy, Ellipsis, ExternalLink, Folder, Globe, Pause, Play, RefreshCw, Trash2, TriangleAlert, Zap } from 'lucide-react'
import { Content, Sep, Topbar } from '@/components/layout/AppShell'
import { MonitorFormModal } from '@/components/MonitorFormModal'
import { LineChart, UptimeBars } from '@/components/ui/charts'
import { Menu, MenuItem, useToast } from '@/components/ui/overlay'
import { Button, Card, CardHeader, Empty, ErrorNote, MethodBadge, Pill, Segmented, Skeleton, Stat, StatRow, StatusPill, type Tone } from '@/components/ui/ui'
import { useIncidents, useMonitor, useMonitorActions, useMonitorStats } from '@/hooks/queries'
import { useNow } from '@/hooks/useProject'
import { ago, clock, cn, dateShort, dateTime, duration, intervalLabel, ms, num, outcome, parseExecution, pathOf, pct, splitUrl } from '@/lib/format'
import { historyBars, incidentSeconds, staleFor } from '@/lib/stats'
import { StaleChecksBanner } from '@/components/StaleChecksBanner'
import type { Incident, MonitorDetail, MonitorResult, StatsRange } from '@/lib/types'
import { useMonitorRowActions } from './Monitors'

const outcomeTone = (o: string): Tone => (o === 'SUCCESS' ? 'up' : o === 'SLOW' ? 'warn' : 'down')

export default function MonitorDetailPage() {
  const { id = '' } = useParams()
  const { data: m, isLoading, error, refetch } = useMonitor(id)
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'overview'
  const [editing, setEditing] = useState(false)
  const actions = useMonitorRowActions()
  const navigate = useNavigate()
  const { data: allIncidents = [] } = useIncidents()
  const incidents = allIncidents.filter((i) => i.monitorId === id)
  const ongoing = incidents.find((i) => i.status === 'ONGOING')
  const now = useNow()

  if (isLoading)
    return (
      <>
        <Topbar crumbs={<b>Monitor</b>} />
        <Content>
          <Skeleton className="h-16" />
          <Skeleton className="h-28" />
          <Skeleton className="h-72" />
        </Content>
      </>
    )
  if (error || !m)
    return (
      <>
        <Topbar crumbs={<b>Monitor</b>} />
        <Content>
          <ErrorNote error={error ?? new Error('Monitor not found')} onRetry={refetch} />
        </Content>
      </>
    )

  const { host, path } = splitUrl(m.url)
  const setTab = (t: string) => setParams(t === 'overview' ? {} : { tab: t })

  return (
    <>
      <Topbar
        crumbs={
          <>
            <Link to="/app/monitors" className="hover:text-fg">
              Monitors
            </Link>
            <Sep />
            <b className="truncate font-mono text-[12.5px]">{pathOf(m.url)}</b>
          </>
        }
      />
      <Content>
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0">
            <h1 className="flex min-w-0 items-center gap-3 font-mono text-[16px] font-medium tracking-[-.01em] sm:text-[19px]">
              <MethodBadge method={m.method} />
              <span className="truncate">
                <span className="text-muted">{host}</span>
                {path}
              </span>
              <a href={m.url} target="_blank" rel="noreferrer" aria-label="Open URL" className="text-faint hover:text-fg">
                <ExternalLink size={15} />
              </a>
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-[18px] text-xs text-muted [&_svg]:size-3.5">
              <StatusPill status={m.status} extra={m.status === 'DOWN' && ongoing ? duration((now - new Date(ongoing.startedAt).getTime()) / 1000) : undefined} />
              <span className="flex items-center gap-1.5">
                <Clock />
                Every {m.interval}s
              </span>
              <span className="flex items-center gap-1.5">
                <RefreshCw />
                Last check {ago(m.results[0]?.checkedAt, now)}
              </span>
              <span className="flex items-center gap-1.5">
                <Globe />
                Timeout {m.timeout / 1000}s
              </span>
              <span className="flex items-center gap-1.5">
                <Folder />
                {m.project?.name}
              </span>
            </div>
          </div>
          <div className="flex flex-none flex-wrap gap-2 lg:ml-auto">
            <Button icon={Zap} onClick={() => actions.test(m)}>
              Run check now
            </Button>
            {m.status === 'PAUSED' ? (
              <Button icon={Play} onClick={() => actions.resume(m)}>
                Resume
              </Button>
            ) : (
              <Button icon={Pause} onClick={() => actions.pause(m)}>
                Pause
              </Button>
            )}
            <Button onClick={() => setEditing(true)}>Edit</Button>
            <Menu
              trigger={(t) => (
                <Button aria-label="More actions" className="px-2" onClick={t}>
                  <Ellipsis size={16} />
                </Button>
              )}
            >
              {(close) => (
                <>
                  <MenuItem icon={<Copy size={14} />} onClick={() => (close(), navigator.clipboard.writeText(m.id))}>
                    Copy monitor ID
                  </MenuItem>
                  <MenuItem danger icon={<Trash2 size={14} />} onClick={() => (close(), actions.remove(m, () => navigate('/app/monitors')))}>
                    Delete monitor
                  </MenuItem>
                </>
              )}
            </Menu>
          </div>
        </div>

        {(() => {
          const stale = staleFor(m, now)
          return stale ? <StaleChecksBanner count={1} staleSeconds={stale} interval={m.interval} /> : null
        })()}

        <div className="-mt-1 flex gap-[22px] overflow-x-auto border-b border-line" role="tablist">
          {[
            ['overview', 'Overview'],
            ['incidents', 'Incidents', incidents.filter((i) => i.status === 'ONGOING').length],
            ['logs', 'Logs'],
            ['settings', 'Settings'],
          ].map(([k, label, n]) => (
            <button
              key={k as string}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k as string)}
              className={cn('cursor-pointer py-2.5 text-[13px]', tab === k ? 'text-fg shadow-[inset_0_-1.5px_0_var(--color-fg)]' : 'text-muted hover:text-fg-2')}
            >
              {label}
              {!!n && <b className="ml-1 font-mono text-[11px] font-medium text-down">{n}</b>}
            </button>
          ))}
        </div>

        {tab === 'overview' && <OverviewTab m={m} incidents={incidents} onOpenLogs={() => setTab('logs')} />}
        {tab === 'incidents' && <IncidentsTab incidents={incidents} now={now} />}
        {tab === 'logs' && <LogsTab m={m} />}
        {tab === 'settings' && <SettingsTab m={m} onEdit={() => setEditing(true)} onDelete={() => actions.remove(m, () => navigate('/app/monitors'))} />}
      </Content>
      <MonitorFormModal open={editing} onClose={() => setEditing(false)} monitor={m} />
      {actions.dialog}
    </>
  )
}

function OverviewTab({ m, incidents, onOpenLogs }: { m: MonitorDetail; incidents: Incident[]; onOpenLogs: () => void }) {
  const [range, setRange] = useState<StatsRange>('24h')
  const { data: day } = useMonitorStats(m.id, '24h')
  const { data: chart, isPlaceholderData, error: chartError, refetch: refetchChart } = useMonitorStats(m.id, range)
  const now = useNow(30_000)

  // Incidents · 30d from the incident list the page already loaded (no extra stats request)
  const month = incidents.filter((i) => now - new Date(i.startedAt).getTime() < 30 * 86400e3 || i.status === 'ONGOING')
  const resolvedMonth = month.filter((i) => i.status === 'RESOLVED')
  const mttr = resolvedMonth.length ? resolvedMonth.reduce((n, i) => n + incidentSeconds(i, now), 0) / resolvedMonth.length : null
  const longest = month.reduce<Incident | null>((a, i) => (!a || incidentSeconds(i, now) > incidentSeconds(a, now) ? i : a), null)

  // Sparse ranges come back as one point per check; dense ranges as 72 time buckets.
  const perCheck = chart?.resolution === 'check'
  const points = useMemo(() => (chart?.series ?? []).map((p) => ({ ...p, t: new Date(p.t).getTime() })), [chart])
  const domain = useMemo<[number, number] | undefined>(
    () => (chart ? [new Date(chart.from).getTime(), new Date(chart.to).getTime()] : undefined),
    [chart],
  )
  const bands = useMemo(() => {
    if (!chart || !domain) return []
    const half = chart.bucketSeconds ? (chart.bucketSeconds * 1000) / 2 : (domain[1] - domain[0]) / 400
    return points.filter((p) => p.failed > 0).map((p) => [p.t - half, p.t + half] as [number, number])
  }, [points, chart, domain])

  const allBars = historyBars(m.results, 120)
  const failedBars = allBars.filter((b) => b === 'down').length
  const codesTotal = (day?.statusCodes ?? []).reduce((n, c) => n + c.count, 0)
  const lastHour = m.results.filter((r) => now - new Date(r.checkedAt).getTime() < 3600e3).map((r) => r.responseTime)
  const lastHourP50 = lastHour.length ? [...lastHour].sort((a, b) => a - b)[Math.ceil(lastHour.length / 2) - 1] : null
  const multiDay = range === '7d' || range === '30d'
  const xLabel = (x: number) =>
    multiDay ? new Date(x).toLocaleDateString('en-US', { month: 'short', day: '2-digit' }) : clock(new Date(x).toISOString())
  const pointTime = (t: number) => {
    const iso = new Date(t).toISOString()
    if (!perCheck) return multiDay ? `${dateShort(iso)} ${clock(iso)}` : clock(iso)
    return multiDay ? `${dateShort(iso)} ${clock(iso, true)}` : clock(iso, true)
  }

  return (
    <>
      {!day ? (
        <Skeleton className="h-[106px]" />
      ) : (
        <StatRow>
          <Stat
            label="Uptime · 24h"
            value={day.uptime == null ? '—' : pct(day.uptime).replace('%', '')}
            unit={day.uptime == null ? undefined : '%'}
            valueTone={day.uptime != null && day.uptime < 99 ? 'down' : undefined}
            sub={`${num(day.failed)} failed of ${num(day.total)} checks`}
          />
          <Stat
            label="Response · p50"
            value={day.p50 == null ? '—' : num(day.p50)}
            unit={day.p50 == null ? undefined : 'ms'}
            sub={lastHourP50 != null && day.p50 != null ? `${lastHourP50 >= day.p50 ? '+' : '−'}${num(Math.abs(lastHourP50 - day.p50))}ms last hour` : 'no checks in the last hour'}
            subTone={lastHourP50 != null && day.p50 != null ? (lastHourP50 > day.p50 * 1.2 ? 'bad' : lastHourP50 < day.p50 ? 'good' : 'flat') : 'flat'}
          />
          <Stat
            label="Response · p95"
            value={day.p95 == null ? '—' : day.p95 >= 1000 ? (day.p95 / 1000).toFixed(1) : num(day.p95)}
            unit={day.p95 == null ? undefined : day.p95 >= 1000 ? 's' : 'ms'}
            sub={day.max == null ? 'no checks' : `slowest ${ms(day.max)}`}
            subTone={(day.max ?? 0) >= m.timeout - 100 ? 'bad' : 'flat'}
          />
          <Stat
            label="Incidents · 30d"
            value={month.length}
            unit={mttr != null ? `avg ${duration(mttr)}` : undefined}
            sub={longest ? `longest ${duration(incidentSeconds(longest, now))} · ${dateShort(longest.startedAt)}` : 'none in 30 days'}
          />
        </StatRow>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader
            title="Response time"
            sub={<span className="hidden sm:inline">{perCheck ? 'each check' : 'p50 / p95'} · last {range}</span>}
            right={<Segmented size="sm" options={['1h', '24h', '7d', '30d'] as const} value={range} onChange={setRange} />}
          />
          <div className={cn('relative pt-3.5 pr-2 pb-1.5 transition-opacity', isPlaceholderData && 'opacity-40')} aria-busy={isPlaceholderData}>
            {chartError && !chart ? (
              <div className="px-4 pb-4">
                <ErrorNote error={chartError} onRetry={refetchChart} />
              </div>
            ) : !chart ? (
              <Skeleton className="mx-4 h-[300px]" />
            ) : chart.total === 0 ? (
              <Empty title="No checks in this range" desc="The chart fills in as the worker runs checks." />
            ) : (
              <LineChart
                height={300}
                xs={points.map((p) => p.t)}
                domain={domain}
                // Per-check mode: a gap of 3+ missed intervals (or 1/24 of the range) means no data — don't bridge it.
                maxGap={perCheck && domain ? Math.max(3 * m.interval * 1000, (domain[1] - domain[0]) / 24) : undefined}
                series={
                  perCheck
                    ? [{ key: 'rt', label: 'response', values: points.map((p) => p.p50), color: 'var(--color-fg)', fill: true }]
                    : [
                        { key: 'p95', label: 'p95', values: points.map((p) => p.p95), color: 'var(--color-faint)', dash: '3 3', width: 1.2 },
                        { key: 'p50', label: 'p50', values: points.map((p) => p.p50), color: 'var(--color-fg)', fill: true },
                      ]
                }
                bands={bands}
                xLabel={xLabel}
                tooltip={(i) => {
                  const p = points[i]
                  if (perCheck)
                    return (
                      <>
                        <div className="font-mono text-[10.5px] text-muted">{pointTime(p.t)}</div>
                        <div className={cn('mt-0.5 font-mono text-[13px]', p.failed ? 'text-down' : 'text-fg')}>
                          {ms(p.p50)}
                          {p.failed > 0 && ' · failed'}
                        </div>
                      </>
                    )
                  return (
                    <>
                      <div className="font-mono text-[10.5px] text-muted">
                        {pointTime(p.t)} · {p.count} check{p.count === 1 ? '' : 's'}
                        {p.failed > 0 && <span className="text-down"> · {p.failed} failed</span>}
                      </div>
                      <div className="mt-0.5 font-mono text-[13px]">p50 {ms(p.p50)}</div>
                      <div className="font-mono text-[11px] text-muted">p95 {ms(p.p95)}</div>
                    </>
                  )
                }}
              />
            )}
          </div>
          {chart && chart.total > 0 && chart.total < 3 && (
            <p className="px-4 pb-2 text-[11.5px] text-faint">
              Only {chart.total} check{chart.total === 1 ? '' : 's'} in the last {range}. The line fills in as scheduled checks run.
            </p>
          )}
          <div className="px-4 pt-0.5 pb-4">
            <UptimeBars bars={allBars} height={14} />
            <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-faint">
              <span>
                last {Math.min(120, m.results.length)} checks
                {m.results.length > 0 && ` · since ${dateShort(m.results[Math.min(119, m.results.length - 1)].checkedAt)} ${clock(m.results[Math.min(119, m.results.length - 1)].checkedAt)}`}
              </span>
              {failedBars > 0 && <span className="text-down">● {failedBars} failed</span>}
            </div>
          </div>
        </Card>

        <div className="grid gap-5 md:grid-cols-2 xl:flex xl:flex-col">
          <Card>
            <CardHeader title="Status codes" right={<span className="text-xs text-muted">24h</span>} />
            <div className="flex flex-col gap-3 p-4">
              {!day?.statusCodes.length && <span className="text-muted">No checks in the last 24h</span>}
              {day?.statusCodes.map(({ code, count }) => {
                const ok = code != null && code < 400
                return (
                  <div key={String(code)} className="grid grid-cols-[46px_1fr_52px] items-center gap-2.5 text-xs">
                    <Pill tone={code == null ? 'idle' : ok ? 'up' : 'down'}>{code ?? '—'}</Pill>
                    <div className="h-1.5 overflow-hidden rounded-[3px] bg-line">
                      <i className={cn('block h-full rounded-[3px]', code == null ? 'bg-idle' : ok ? 'bg-up' : 'bg-down')} style={{ width: `${Math.max(1, (count / codesTotal) * 100)}%` }} />
                    </div>
                    <span className="tabular text-right font-mono">{num(count)}</span>
                  </div>
                )
              })}
            </div>
          </Card>
          <Card>
            <CardHeader title="Configuration" />
            <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2.5 p-4 text-[12.5px]">
              <dt className="text-muted">Method</dt>
              <dd className="font-mono text-xs">{m.method}</dd>
              <dt className="text-muted">Interval</dt>
              <dd className="font-mono text-xs">{m.interval} seconds</dd>
              <dt className="text-muted">Expected</dt>
              <dd className="font-mono text-xs">
                {m.expectedStatus ?? '2xx–3xx'} within {m.timeout / 1000}s
              </dd>
              {m.headers && (
                <>
                  <dt className="text-muted">Headers</dt>
                  <dd className="truncate font-mono text-xs">{Object.keys(m.headers).join(', ')}</dd>
                </>
              )}
              {m.body && (
                <>
                  <dt className="text-muted">Body</dt>
                  <dd className="font-mono text-xs">{num(new TextEncoder().encode(m.body).length)} bytes</dd>
                </>
              )}
              <dt className="text-muted">Created</dt>
              <dd className="font-mono text-xs">{new Date(m.createdAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</dd>
              <dt className="text-muted">Monitor ID</dt>
              <dd className="flex items-center gap-1.5 font-mono text-xs text-muted">
                {m.id.slice(0, 5)}…{m.id.slice(-4)}
                <button aria-label="Copy monitor ID" className="cursor-pointer hover:text-fg" onClick={() => navigator.clipboard.writeText(m.id)}>
                  <Copy size={12} />
                </button>
              </dd>
            </dl>
          </Card>
        </div>
      </div>

      <Card className="overflow-x-auto">
        <CardHeader
          title="Recent checks"
          right={
            <Button variant="ghost" size="sm" onClick={onOpenLogs}>
              Open logs <ChevronRight size={14} />
            </Button>
          }
        />
        <ChecksTable results={m.results.slice(0, 8)} logs={m.logs} />
      </Card>
    </>
  )
}

function ChecksTable({ results, logs }: { results: MonitorResult[]; logs: MonitorDetail['logs'] }) {
  if (!results.length) return <Empty title="No checks yet" desc="The first check runs within one interval of creating the monitor." />
  return (
    <table className="tbl compact">
      <thead>
        <tr>
          <th>Checked at</th>
          <th>Result</th>
          <th>Status</th>
          <th className="w-full">Error</th>
          <th className="text-right">Response time</th>
        </tr>
      </thead>
      <tbody>
        {results.map((r) => {
          const log = logs.find((l) => Math.abs(new Date(l.createdAt).getTime() - new Date(r.checkedAt).getTime()) < 3000)
          const o = outcome({ ...r, error: log?.error })
          const label = o === 'SUCCESS' && r.responseTime >= 1000 ? 'SLOW' : o
          return (
            <tr key={r.id}>
              <td className="font-mono text-muted">{clock(r.checkedAt, true)}</td>
              <td>
                <Pill tone={outcomeTone(label)}>{label === 'SLOW' ? 'SUCCESS' : label}</Pill>
              </td>
              <td className={cn('font-mono', r.statusCode == null ? 'text-faint' : r.success ? 'text-fg' : 'text-down')}>{r.statusCode ?? '—'}</td>
              <td className="max-w-0 truncate font-mono text-xs text-muted">{log?.error ?? ''}</td>
              <td className={cn('tabular text-right font-mono', label === 'SLOW' ? 'text-warn' : 'text-fg')}>{ms(r.responseTime)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function IncidentsTab({ incidents, now }: { incidents: Incident[]; now: number }) {
  const { acknowledgeIncident, resolveIncident } = useMonitorActions()
  const toast = useToast()
  if (!incidents.length) return <Card><Empty icon={TriangleAlert} title="No incidents" desc="This monitor hasn't failed a check yet." /></Card>
  return (
    <Card className="overflow-x-auto">
      <table className="tbl min-w-[760px]">
        <thead>
          <tr>
            <th>Status</th>
            <th className="w-full">Cause</th>
            <th>Started</th>
            <th>Resolved</th>
            <th className="text-right">Duration</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {incidents.map((i) => (
            <tr key={i.id}>
              <td>
                <Pill tone={i.status === 'ONGOING' ? 'down' : 'up'}>{i.status}</Pill>
                {i.status === 'ONGOING' && i.acknowledgedAt && <div className="mt-1 font-mono text-[10.5px] text-warn" title={i.acknowledgedBy ?? undefined}>ACKNOWLEDGED</div>}
              </td>
              <td className="max-w-0 truncate text-fg-2">
                <Link to={`/app/incidents?id=${i.id}`} className="hover:text-fg">
                  {i.cause ?? 'Check failed'}
                </Link>
              </td>
              <td className="font-mono text-muted">{dateTime(i.startedAt)}</td>
              <td className="font-mono text-muted">{i.resolvedAt ? dateTime(i.resolvedAt) : '—'}</td>
              <td className={cn('tabular text-right font-mono', i.status === 'ONGOING' ? 'text-down' : 'text-fg-2')}>
                {duration(incidentSeconds(i, now))}
              </td>
              <td className="pl-0">
                {i.status === 'ONGOING' && (
                  <div className="flex justify-end gap-1.5">
                    {!i.acknowledgedAt && (
                      <Button size="sm" onClick={() => acknowledgeIncident.mutateAsync(i.id).then(() => toast('Incident acknowledged'), (e) => toast(e.message, 'down'))}>
                        Acknowledge
                      </Button>
                    )}
                    <Button size="sm" onClick={() => resolveIncident.mutateAsync(i.id).then(() => toast('Incident resolved'), (e) => toast(e.message, 'down'))}>
                      Resolve
                    </Button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function LogsTab({ m }: { m: MonitorDetail }) {
  if (!m.logs.length) return <Card><Empty title="No logs yet" desc="Each scheduled check writes a log entry." /></Card>
  return (
    <Card className="overflow-x-auto">
      <table className="tbl compact min-w-[720px]">
        <thead>
          <tr>
            <th>Timestamp</th>
            <th>Result</th>
            <th>Status</th>
            <th className="w-full">Error</th>
            <th className="text-right">Duration</th>
          </tr>
        </thead>
        <tbody>
          {m.logs.map((l) => {
            const r = parseExecution(l.executionResult)
            const o = r ? outcome({ ...r, error: l.error }) : 'SUCCESS'
            return (
              <tr key={l.id}>
                <td className="font-mono text-muted">{dateTime(l.createdAt)}</td>
                <td className={cn('font-mono text-[11px] font-medium', o === 'SUCCESS' ? 'text-up' : 'text-down')}>{o}</td>
                <td className={cn('font-mono', r?.success ? 'text-fg-2' : 'text-down')}>{r?.statusCode ?? '—'}</td>
                <td className="max-w-0 truncate font-mono text-xs text-muted">{l.error ?? ''}</td>
                <td className="tabular text-right font-mono text-fg-2">{ms(r?.responseTime)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="border-t border-line px-4 py-2.5 text-right">
        <Link to="/app/logs" className="text-xs text-muted hover:text-fg">
          All logs →
        </Link>
      </div>
    </Card>
  )
}

function SettingsTab({ m, onEdit, onDelete }: { m: MonitorDetail; onEdit: () => void; onDelete: () => void }) {
  const toast = useToast()
  return (
    <div className="grid max-w-3xl gap-5">
      <Card>
        <CardHeader title="Request" right={<Button size="sm" onClick={onEdit}>Edit</Button>} />
        <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-3 p-4 text-[12.5px]">
          <dt className="text-muted">URL</dt>
          <dd className="font-mono text-xs break-all">{m.url}</dd>
          <dt className="text-muted">Method</dt>
          <dd>
            <MethodBadge method={m.method} />
          </dd>
          <dt className="text-muted">Interval</dt>
          <dd className="font-mono text-xs">
            {intervalLabel(m.interval)} ({m.interval}s)
          </dd>
          <dt className="text-muted">Timeout</dt>
          <dd className="font-mono text-xs">{num(m.timeout)} ms</dd>
          <dt className="text-muted">Expected status</dt>
          <dd className="font-mono text-xs">{m.expectedStatus ?? '200–399 (default)'}</dd>
          <dt className="text-muted">Headers</dt>
          <dd className="font-mono text-xs break-all">
            {m.headers ? Object.keys(m.headers).map((k) => <div key={k}>{k}: <span className="text-faint">••••••</span></div>) : <span className="text-faint">none</span>}
          </dd>
          {m.method !== 'GET' && m.method !== 'HEAD' && (
            <>
              <dt className="text-muted">Body</dt>
              <dd className="max-h-32 overflow-auto font-mono text-xs break-all whitespace-pre-wrap text-fg-2">{m.body ?? <span className="text-faint">none</span>}</dd>
            </>
          )}
          <dt className="text-muted">Monitor ID</dt>
          <dd className="flex items-center gap-2 font-mono text-xs text-muted">
            {m.id}
            <button
              aria-label="Copy"
              className="cursor-pointer hover:text-fg"
              onClick={() => {
                navigator.clipboard.writeText(m.id)
                toast('Copied')
              }}
            >
              <Copy size={12} />
            </button>
          </dd>
        </dl>
      </Card>
      <Card className="border-down/25">
        <CardHeader title="Delete monitor" />
        <div className="flex items-center gap-4 p-4">
          <p className="text-muted">Permanently deletes this monitor with all of its checks, incidents and logs.</p>
          <Button variant="danger" icon={Trash2} className="ml-auto" onClick={onDelete}>
            Delete
          </Button>
        </div>
      </Card>
    </div>
  )
}
