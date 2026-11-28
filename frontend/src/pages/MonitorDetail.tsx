import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ChevronRight, Clock, Copy, Ellipsis, ExternalLink, Folder, Globe, Pause, Play, RefreshCw, Trash2, TriangleAlert, Zap } from 'lucide-react'
import { Content, Sep, Topbar } from '@/components/layout/AppShell'
import { MonitorFormModal } from '@/components/MonitorFormModal'
import { LineChart, UptimeBars } from '@/components/ui/charts'
import { Menu, MenuItem, useToast } from '@/components/ui/overlay'
import { Button, Card, CardHeader, Empty, ErrorNote, MethodBadge, Pill, Segmented, Skeleton, Stat, StatRow, StatusPill, type Tone } from '@/components/ui/ui'
import { useIncidents, useMonitor } from '@/hooks/queries'
import { useNow } from '@/hooks/useProject'
import { ago, clock, cn, dateShort, dateTime, duration, intervalLabel, ms, num, outcome, parseExecution, pathOf, pct, splitUrl, type RangeKey } from '@/lib/format'
import { historyBars, incidentEnd, incidentSeconds, inRange, monitorStats } from '@/lib/stats'
import type { Incident, MonitorDetail, MonitorResult } from '@/lib/types'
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
        <div className="flex items-start gap-4">
          <div className="min-w-0">
            <h1 className="flex items-center gap-3 font-mono text-[19px] font-medium tracking-[-.01em]">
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
                Timeout 10s
              </span>
              <span className="flex items-center gap-1.5">
                <Folder />
                {m.project?.name}
              </span>
            </div>
          </div>
          <div className="ml-auto flex flex-none gap-2">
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

        <div className="-mt-1 flex gap-[22px] border-b border-line" role="tablist">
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

        {tab === 'overview' && <OverviewTab m={m} incidents={incidents} now={now} onOpenLogs={() => setTab('logs')} />}
        {tab === 'incidents' && <IncidentsTab incidents={incidents} now={now} />}
        {tab === 'logs' && <LogsTab m={m} />}
        {tab === 'settings' && <SettingsTab m={m} onEdit={() => setEditing(true)} onDelete={() => actions.remove(m, () => navigate('/app/monitors'))} />}
      </Content>
      <MonitorFormModal open={editing} onClose={() => setEditing(false)} monitor={m} />
      {actions.dialog}
    </>
  )
}

function OverviewTab({ m, incidents, now, onOpenLogs }: { m: MonitorDetail; incidents: Incident[]; now: number; onOpenLogs: () => void }) {
  const [range, setRange] = useState<RangeKey>('24h')
  const day = inRange(m.results, '24h', now)
  const s = monitorStats(day)
  const recent = monitorStats(inRange(m.results, '1h', now))
  const chartResults = useMemo(() => inRange(m.results, range, now).slice().reverse(), [m.results, range, now])
  const month = incidents.filter((i) => now - new Date(i.startedAt).getTime() < 30 * 86400e3)
  const longest = month.reduce<Incident | null>((a, i) => (!a || incidentSeconds(i, now) > incidentSeconds(a, now) ? i : a), null)
  const avgInc = month.length ? month.reduce((n, i) => n + incidentSeconds(i, now), 0) / month.length : 0

  // Contiguous failed checks → red bands
  const bands = useMemo(() => {
    const out: [number, number][] = []
    let start: number | null = null
    chartResults.forEach((r, i) => {
      const t = new Date(r.checkedAt).getTime()
      if (!r.success && start == null) start = t
      if ((r.success || i === chartResults.length - 1) && start != null) {
        out.push([start, r.success ? t : t + 1])
        start = null
      }
    })
    return out
  }, [chartResults])

  const codes = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of day) map.set(r.statusCode == null ? '—' : String(r.statusCode), (map.get(r.statusCode == null ? '—' : String(r.statusCode)) ?? 0) + 1)
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [day])

  const allBars = historyBars(m.results, 120)
  const failedBars = allBars.filter((b) => b === 'down').length

  return (
    <>
      <StatRow>
        <Stat label="Uptime · 24h" value={s.uptime == null ? '—' : pct(s.uptime).replace('%', '')} unit={s.uptime == null ? undefined : '%'} valueTone={s.uptime != null && s.uptime < 99 ? 'down' : undefined} sub={`${num(s.failed)} failed of ${num(s.total)} checks`} />
        <Stat
          label="Response · p50"
          value={s.p50 == null ? '—' : num(s.p50)}
          unit={s.p50 == null ? undefined : 'ms'}
          sub={recent.p50 != null && s.p50 != null ? `${recent.p50 >= s.p50 ? '+' : '−'}${num(Math.abs(recent.p50 - s.p50))}ms last hour` : 'no checks in the last hour'}
          subTone={recent.p50 != null && s.p50 != null ? (recent.p50 > s.p50 * 1.2 ? 'bad' : recent.p50 < s.p50 ? 'good' : 'flat') : 'flat'}
        />
        <Stat
          label="Response · p95"
          value={s.p95 == null ? '—' : s.p95 >= 1000 ? (s.p95 / 1000).toFixed(1) : num(s.p95)}
          unit={s.p95 == null ? undefined : s.p95 >= 1000 ? 's' : 'ms'}
          sub={`slowest ${ms(Math.max(0, ...day.map((r) => r.responseTime)))}`}
          subTone={day.some((r) => r.responseTime >= 9900) ? 'bad' : 'flat'}
        />
        <Stat
          label="Incidents · 30d"
          value={month.length}
          unit={month.length ? `avg ${duration(avgInc)}` : undefined}
          sub={longest ? `longest ${duration(incidentSeconds(longest, now))} · ${dateShort(longest.startedAt)}` : 'none in 30 days'}
        />
      </StatRow>

      <div className="grid grid-cols-[minmax(0,1fr)_340px] gap-5">
        <Card>
          <CardHeader
            title="Response time"
            sub={`per check · last ${range}`}
            right={<Segmented size="sm" options={['1h', '24h', '7d'] as const} value={range as '1h' | '24h' | '7d'} onChange={setRange} />}
          />
          <div className="pt-3.5 pr-2 pb-1.5">
            {chartResults.length < 2 ? (
              <Empty title="Not enough checks yet" desc="The chart fills in as the worker runs checks." />
            ) : (
              <LineChart
                height={300}
                xs={chartResults.map((r) => new Date(r.checkedAt).getTime())}
                series={[{ key: 'rt', label: 'Response', values: chartResults.map((r) => r.responseTime), color: 'var(--color-fg)', fill: true }]}
                bands={bands}
                xLabel={(x) => clock(new Date(x).toISOString(), new Date(chartResults[chartResults.length - 1].checkedAt).getTime() - new Date(chartResults[0].checkedAt).getTime() < 600e3)}
                tooltip={(i) => <CheckTip r={chartResults[i]} />}
              />
            )}
          </div>
          <div className="px-4 pt-0.5 pb-4">
            <UptimeBars bars={allBars} height={14} />
            <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-faint">
              <span>{Math.min(120, m.results.length)} checks</span>
              {failedBars > 0 && <span className="text-down">● {failedBars} failed</span>}
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Status codes" right={<span className="text-xs text-muted">24h</span>} />
            <div className="flex flex-col gap-3 p-4">
              {codes.length === 0 && <span className="text-muted">No checks in the last 24h</span>}
              {codes.map(([code, n]) => {
                const ok = code !== '—' && Number(code) < 400
                return (
                  <div key={code} className="grid grid-cols-[46px_1fr_52px] items-center gap-2.5 text-xs">
                    <Pill tone={code === '—' ? 'idle' : ok ? 'up' : 'down'}>{code}</Pill>
                    <div className="h-1.5 overflow-hidden rounded-[3px] bg-line">
                      <i className={cn('block h-full rounded-[3px]', code === '—' ? 'bg-idle' : ok ? 'bg-up' : 'bg-down')} style={{ width: `${Math.max(1, (n / day.length) * 100)}%` }} />
                    </div>
                    <span className="tabular text-right font-mono">{num(n)}</span>
                  </div>
                )
              })}
            </div>
          </Card>
          <Card>
            <CardHeader title="Configuration" />
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2.5 p-4 text-[12.5px]">
              <dt className="text-muted">Method</dt>
              <dd className="font-mono text-xs">{m.method}</dd>
              <dt className="text-muted">Interval</dt>
              <dd className="font-mono text-xs">{m.interval} seconds</dd>
              <dt className="text-muted">Expected</dt>
              <dd className="font-mono text-xs">2xx–3xx within 10s</dd>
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

      <Card>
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

function CheckTip({ r }: { r: MonitorResult }) {
  return (
    <>
      <div className="font-mono text-[10.5px] text-muted">
        {clock(r.checkedAt, true)} · {r.statusCode ?? 'no response'}
      </div>
      <div className={cn('mt-0.5 font-mono text-[13px]', r.success ? 'text-fg' : 'text-down')}>{ms(r.responseTime)}</div>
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
  if (!incidents.length) return <Card><Empty icon={TriangleAlert} title="No incidents" desc="This monitor hasn't failed a check yet." /></Card>
  return (
    <Card className="overflow-hidden">
      <table className="tbl">
        <thead>
          <tr>
            <th>Status</th>
            <th className="w-full">Cause</th>
            <th>Started</th>
            <th>Resolved</th>
            <th className="text-right">Duration</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((i) => (
            <tr key={i.id}>
              <td>
                <Pill tone={i.status === 'ONGOING' ? 'down' : 'up'}>{i.status}</Pill>
              </td>
              <td className="max-w-0 truncate text-fg-2">
                <Link to={`/app/incidents?id=${i.id}`} className="hover:text-fg">
                  {i.cause ?? 'Check failed'}
                </Link>
              </td>
              <td className="font-mono text-muted">{dateTime(i.startedAt)}</td>
              <td className="font-mono text-muted">{i.resolvedAt ? dateTime(i.resolvedAt) : '—'}</td>
              <td className={cn('tabular text-right font-mono', i.status === 'ONGOING' ? 'text-down' : 'text-fg-2')}>
                {duration(i.duration ?? (incidentEnd(i, now) - new Date(i.startedAt).getTime()) / 1000)}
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
    <Card className="overflow-hidden">
      <table className="tbl compact">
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
