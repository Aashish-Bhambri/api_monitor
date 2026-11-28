import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, ChevronRight, TriangleAlert } from 'lucide-react'
import { Content, Sep, Topbar } from '@/components/layout/AppShell'
import { useToast } from '@/components/ui/overlay'
import { Button, Card, Dot, Empty, ErrorNote, MethodBadge, PageHead, Pill, Segmented, Skeleton, Url } from '@/components/ui/ui'
import { useIncidents, useMonitorActions } from '@/hooks/queries'
import { useNow, useProject } from '@/hooks/useProject'
import { clock, cn, dateShort, dayLabel, duration, ms, pathOf, RANGES, splitUrl } from '@/lib/format'
import { incidentEnd, incidentSeconds } from '@/lib/stats'
import type { IncidentWithMonitor } from '@/lib/types'

type StatusFilter = 'all' | 'ongoing' | 'resolved'
type R = '7d' | '30d' | '90d'

export default function IncidentsPage() {
  const { project } = useProject()
  const { data = [], isLoading, error, refetch } = useIncidents()
  const [params, setParams] = useSearchParams()
  const now = useNow()
  const status = (params.get('status') as StatusFilter) || 'all'
  const range = (params.get('range') as R) || '30d'
  const set = (k: string, v: string | null) =>
    setParams((p) => {
      if (v == null) p.delete(k)
      else p.set(k, v)
      return p
    })

  const list = useMemo(
    () =>
      data.filter(
        (i) =>
          i.monitor.projectId === project?.id &&
          (status === 'all' || i.status === status.toUpperCase()) &&
          (i.status === 'ONGOING' || incidentEnd(i, now) >= now - RANGES[range]),
      ),
    [data, project?.id, status, range, now],
  )
  const ongoing = list.filter((i) => i.status === 'ONGOING')
  const resolved = list.filter((i) => i.status === 'RESOLVED')
  const selected = list.find((i) => i.id === params.get('id')) ?? list[0]

  return (
    <>
      <Topbar crumbs={<><span>{project?.name}</span><Sep /><b>Incidents</b></>} />
      <Content>
        <PageHead
          title="Incidents"
          desc="Opened automatically when a check fails, resolved on the first successful check."
          actions={
            <>
              <Segmented mono={false} options={[{ value: 'all', label: 'All' }, { value: 'ongoing', label: 'Ongoing' }, { value: 'resolved', label: 'Resolved' }] as { value: StatusFilter; label: string }[]} value={status} onChange={(v) => set('status', v === 'all' ? null : v)} />
              <Segmented options={['7d', '30d', '90d'] as const} value={range} onChange={(v) => set('range', v === '30d' ? null : v)} />
            </>
          }
        />
        {error && <ErrorNote error={error} onRetry={refetch} />}
        {isLoading ? (
          <Skeleton className="h-96" />
        ) : list.length === 0 ? (
          <Card>
            <Empty icon={TriangleAlert} title="No incidents" desc={`Nothing ${status === 'all' ? '' : status + ' '}in the last ${range}. Incidents appear here when a monitor fails a check.`} />
          </Card>
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[440px_minmax(0,1fr)]">
            <Card className="overflow-hidden">
              {ongoing.length > 0 && <Group label={`ONGOING · ${ongoing.length}`} />}
              {ongoing.map((i) => <Item key={i.id} i={i} sel={i.id === selected?.id} now={now} onSelect={() => set('id', i.id)} />)}
              {resolved.length > 0 && <Group label="RESOLVED" />}
              {resolved.map((i) => <Item key={i.id} i={i} sel={i.id === selected?.id} now={now} onSelect={() => set('id', i.id)} />)}
            </Card>
            {selected && <Detail i={selected} now={now} />}
          </div>
        )}
      </Content>
    </>
  )
}

const Group = ({ label }: { label: string }) => (
  <div className="border-b border-line bg-canvas px-4 py-[9px] text-[11px] tracking-[.03em] text-faint">{label}</div>
)

function Item({ i, sel, now, onSelect }: { i: IncidentWithMonitor; sel: boolean; now: number; onSelect: () => void }) {
  const live = i.status === 'ONGOING'
  return (
    <button
      onClick={onSelect}
      className={cn(
        'grid w-full cursor-pointer grid-cols-[14px_1fr_auto] gap-3 border-b border-line px-4 py-3.5 text-left last:border-b-0 hover:bg-hover/50',
        sel && (live ? 'bg-hover shadow-[inset_2px_0_0_var(--color-down)]' : 'bg-hover shadow-[inset_2px_0_0_var(--color-fg)]'),
      )}
    >
      <Dot tone={live ? 'down' : 'up'} className="mt-[5px]" />
      <div className="min-w-0">
        <div className="truncate text-[13px] font-medium">
          {i.monitor.method} {pathOf(i.monitor.url)}
        </div>
        <div className="mt-[3px] truncate text-xs text-muted">{i.cause ?? 'Check failed'}</div>
        <div className="mt-1.5 flex gap-2.5 font-mono text-[11px] text-faint">
          <span>
            {dayLabel(i.startedAt)} {clock(i.startedAt)}
            {i.resolvedAt && ` → ${clock(i.resolvedAt)}`}
          </span>
          <span className="truncate">{splitUrl(i.monitor.url).host}</span>
          {live && i.acknowledgedAt && <span className="truncate text-warn">ACK{i.acknowledgedBy ? ` · ${i.acknowledgedBy.split('@')[0]}` : ''}</span>}
        </div>
      </div>
      <div className={cn('text-right font-mono text-xs', live ? 'text-down' : 'text-muted')}>{duration(incidentSeconds(i, now))}</div>
    </button>
  )
}

function Detail({ i, now }: { i: IncidentWithMonitor; now: number }) {
  const { resolveIncident, acknowledgeIncident } = useMonitorActions()
  const toast = useToast()
  const live = i.status === 'ONGOING'
  const start = new Date(i.startedAt).getTime()
  const end = incidentEnd(i, now)
  // monitor.results holds the monitor's 5 most recent checks
  const checks = i.monitor.results.filter((r) => {
    const t = new Date(r.checkedAt).getTime()
    return t >= start - 120e3 && t <= end + 1000
  })
  const last = i.monitor.results[0]

  type Ev = { t: string; color: string; title: React.ReactNode; sub?: React.ReactNode; pre?: string }
  const timeline: Ev[] = [
    ...checks.map((r) => ({
      t: r.checkedAt,
      color: r.success ? (r.responseTime >= 1000 ? 'var(--color-warn)' : 'var(--color-up)') : 'var(--color-down)',
      title: r.success ? `Check passed · ${ms(r.responseTime)}` : `Check failed · ${r.statusCode ?? 'no response'}`,
      sub: r.success ? undefined : `Response time ${ms(r.responseTime)}`,
    })),
    { t: i.startedAt, color: 'var(--color-down)', title: 'Incident opened', pre: i.cause ?? undefined },
    ...(i.acknowledgedAt ? [{ t: i.acknowledgedAt, color: 'var(--color-warn)', title: 'Acknowledged', sub: i.acknowledgedBy ? `by ${i.acknowledgedBy}` : undefined }] : []),
    ...(i.resolvedAt ? [{ t: i.resolvedAt, color: 'var(--color-up)', title: `Resolved after ${duration(incidentSeconds(i, now))}`, sub: 'First successful check closed the incident' }] : []),
  ].sort((a, b) => b.t.localeCompare(a.t))

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-2.5 border-b border-line p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <Pill tone={live ? 'down' : 'up'}>{i.status}</Pill>
            <span className="font-mono text-[11.5px] text-faint">INC-{i.id.slice(-6).toUpperCase()}</span>
          </div>
          <div className="mt-2 flex items-center gap-2.5 truncate text-[17px] font-semibold tracking-[-.01em]">
            <MethodBadge method={i.monitor.method} />
            <Url url={i.monitor.url} className="truncate text-[14px]" />
          </div>
        </div>
        <div className="flex flex-none flex-wrap gap-2 sm:ml-auto">
          {live && !i.acknowledgedAt && (
            <Button icon={Check} loading={acknowledgeIncident.isPending} onClick={() => acknowledgeIncident.mutateAsync(i.id).then(() => toast('Incident acknowledged'), (e) => toast(e.message, 'down'))}>
              Acknowledge
            </Button>
          )}
          {live && (
            <Button loading={resolveIncident.isPending} onClick={() => resolveIncident.mutateAsync(i.id).then(() => toast('Incident resolved'), (e) => toast(e.message, 'down'))}>
              Resolve
            </Button>
          )}
          <Link to={`/app/monitors/${i.monitorId}`}>
            <Button>
              Open monitor <ChevronRight size={14} />
            </Button>
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-2 border-b border-line sm:grid-cols-4">
        {[
          ['Started', `${dateShort(i.startedAt)} ${clock(i.startedAt, true)}`, ''],
          ['Duration', duration(incidentSeconds(i, now)), live ? 'text-down' : ''],
          ['Monitor status', i.monitor.status, i.monitor.status === 'DOWN' ? 'text-down' : i.monitor.status === 'UP' ? 'text-up' : 'text-muted'],
          ['Last status', last ? String(last.statusCode ?? 'NO RESPONSE') : '—', last && !last.success ? 'text-down' : ''],
        ].map(([k, v, c]) => (
          <div key={k} className="border-line px-4 py-3.5 not-last:border-b odd:border-r sm:border-r sm:not-last:border-b-0 sm:last:border-r-0 [&:nth-child(3)]:border-b-0">
            <div className="text-[11.5px] text-muted">{k}</div>
            <div className={cn('mt-1 font-mono text-sm', c)}>{v}</div>
          </div>
        ))}
      </div>
      <div className="p-4">
        <div className="mb-3.5 text-xs font-medium text-fg-2">Timeline</div>
        {timeline.map((e, k) => (
          <div key={k} className="relative grid grid-cols-[72px_18px_1fr] gap-2.5 pb-5 last:pb-0">
            <div className="pt-px text-right font-mono text-[11.5px] text-faint">{clock(e.t, true)}</div>
            <div className="relative flex justify-center">
              {k < timeline.length - 1 && <span className="absolute top-3.5 -bottom-[22px] w-px bg-line-strong" />}
              <span className="mt-1 size-[9px] rounded-full border-2 border-canvas outline outline-line-strong" style={{ background: e.color }} />
            </div>
            <div className="min-w-0 text-[12.5px]">
              {e.title}
              {e.sub && <div className="mt-0.5 text-xs text-muted">{e.sub}</div>}
              {e.pre && (
                <pre className="mt-2 rounded-[7px] border border-line bg-canvas px-3 py-2.5 font-mono text-[11.5px] leading-[1.6] whitespace-pre-wrap text-fg-2">{e.pre}</pre>
              )}
            </div>
          </div>
        ))}
        {live && <p className="mt-4 text-xs text-faint">The timeline shows the monitor’s most recent checks. Full history is in Logs.</p>}
      </div>
    </Card>
  )
}
