import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/format'
import type { BarKind } from '@/lib/stats'

/* ---------- Uptime bars ---------- */
const barColor: Record<BarKind, string> = {
  up: 'bg-up opacity-85',
  warn: 'bg-warn',
  down: 'bg-down',
  empty: 'bg-line-strong',
}
export function UptimeBars({ bars, height = 22, className, label }: { bars: BarKind[]; height?: number; className?: string; label?: string }) {
  const failed = bars.filter((b) => b === 'down').length
  return (
    <div
      className={cn('flex items-stretch gap-[2px]', className)}
      style={{ height }}
      role="img"
      aria-label={label ?? `${bars.length} checks, ${failed} failed`}
    >
      {bars.map((b, i) => (
        <i key={i} className={cn('flex-1 rounded-[1.5px]', barColor[b])} />
      ))}
    </div>
  )
}

/* ---------- Sparkline ---------- */
export function Sparkline({ values, width = 96, height = 24, color = 'var(--color-fg-2)' }: { values: number[]; width?: number; height?: number; color?: string }) {
  if (values.length < 2) return <span className="text-faint">—</span>
  const max = Math.max(...values)
  const min = Math.min(...values)
  const d = values
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * width).toFixed(1)} ${(height - 2 - ((v - min) / (max - min || 1)) * (height - 4)).toFixed(1)}`)
    .join('')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={1.3} strokeLinejoin="round" />
    </svg>
  )
}

/* ---------- Measure ---------- */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function niceMax(v: number) {
  if (v <= 0) return 100
  const raw = v / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  return step * 4
}

/* ---------- Time ticks ---------- */
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const STEPS = [MIN, 2 * MIN, 5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 5 * DAY, 7 * DAY]

/** Round, local-time-aligned tick positions (e.g. every 10 min, every 3 h, every day at midnight). */
export function timeTicks(x0: number, x1: number, maxTicks: number): number[] {
  const span = x1 - x0
  if (span <= 0 || maxTicks < 1) return []
  const step = STEPS.find((st) => span / st <= maxTicks) ?? Math.ceil(span / maxTicks / DAY) * DAY
  const ticks: number[] = []
  if (step >= DAY) {
    const d = new Date(x0)
    d.setHours(0, 0, 0, 0)
    if (d.getTime() < x0) d.setDate(d.getDate() + 1)
    const days = step / DAY
    for (; d.getTime() <= x1; d.setDate(d.getDate() + days)) ticks.push(d.getTime())
  } else {
    const offset = new Date(x0).getTimezoneOffset() * MIN // align to local clock, not UTC
    for (let t = Math.ceil((x0 - offset) / step) * step + offset; t <= x1; t += step) ticks.push(t)
  }
  return ticks
}

/* ---------- Line chart ---------- */
export interface Series {
  key: string
  label: string
  values: (number | null)[]
  color: string
  fill?: boolean
  dash?: string
  width?: number
}
export function LineChart({
  xs,
  series,
  height = 250,
  unit = 'ms',
  bands = [],
  xLabel,
  tooltip,
  ticks = 6,
  connectGaps = true,
  domain,
  maxGap,
}: {
  xs: number[] // x positions (timestamps), ascending
  series: Series[]
  height?: number
  unit?: string
  bands?: [number, number][] // x-domain ranges to shade red (incidents)
  xLabel: (x: number) => string
  tooltip?: (i: number) => ReactNode
  ticks?: number
  /** Draw lines across empty buckets instead of breaking them (sparse data stays readable). */
  connectGaps?: boolean
  /** Fixed x range, e.g. [rangeStart, now]. Defaults to the first/last x value. */
  domain?: [number, number]
  /** Break the line between points further apart than this many ms (a period with no checks). */
  maxGap?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pl = 54
  const pr = 16
  const pt = 10
  const pb = 24
  const iw = Math.max(0, width - pl - pr)
  const ih = height - pt - pb
  const x0 = domain?.[0] ?? xs[0] ?? 0
  const x1 = domain?.[1] ?? xs[xs.length - 1] ?? 1
  const yMax = useMemo(() => niceMax(Math.max(0, ...series.flatMap((s) => s.values.filter((v): v is number => v != null)))), [series])
  const X = (x: number) => pl + ((x - x0) / (x1 - x0 || 1)) * iw
  const Y = (v: number) => pt + ih - (Math.min(v, yMax) / yMax) * ih

  // Each series → list of segments. With connectGaps, empty buckets are skipped so the line stays
  // continuous; otherwise nulls break it.
  // maxGap: never draw a line between two points further apart than this (no data in between).
  const segments = series.map((s) => {
    const segs: [number, number][][] = []
    let cur: [number, number][] = []
    let lastX: number | null = null
    s.values.forEach((v, i) => {
      if (v == null) {
        if (!connectGaps && cur.length) {
          segs.push(cur)
          cur = []
        }
        return
      }
      if (maxGap != null && lastX != null && xs[i] - lastX > maxGap && cur.length) {
        segs.push(cur)
        cur = []
      }
      cur.push([X(xs[i]), Y(v)])
      lastX = xs[i]
    })
    if (cur.length) segs.push(cur)
    return segs
  })
  // With few data points, mark each one so a lone check is clearly visible.
  const pointCounts = series.map((s) => s.values.filter((v) => v != null).length)
  const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join("")
  const area = (pts: [number, number][]) => `${line(pts)}L${pts[pts.length - 1][0].toFixed(1)} ${pt + ih}L${pts[0][0].toFixed(1)} ${pt + ih}Z`

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - rect.left
    if (mx < pl || mx > pl + iw || !xs.length) return setHover(null)
    let best = 0
    let bd = Infinity
    xs.forEach((x, i) => {
      if (series[0].values[i] == null) return
      const d = Math.abs(X(x) - mx)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    setHover(bd === Infinity ? null : best)
  }

  // ~1 label per 90px so labels never collide on narrow screens; "now" sits at the right edge.
  const maxLabels = Math.max(2, Math.min(ticks, Math.floor(iw / 90)))
  const tickXs = timeTicks(x0, x1, maxLabels).filter((t) => X(t) - pl > 24 && pl + iw - X(t) > 44)
  const primary = series[series.length - 1]
  const hv = hover != null ? primary.values[hover] : null

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)} className="block">
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={s.color} stopOpacity={0.18} />
                <stop offset="1" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {bands.map(([a, b], i) => {
            const xa = X(Math.max(a, x0))
            const xb = X(Math.min(b, x1))
            if (xb <= xa) return null
            return (
              <g key={i}>
                <rect x={xa} y={pt} width={xb - xa} height={ih} fill="rgba(244,86,91,.08)" />
                <line x1={xa} x2={xa} y1={pt} y2={pt + ih} stroke="rgba(244,86,91,.35)" strokeDasharray="2 3" />
                <line x1={xb} x2={xb} y1={pt} y2={pt + ih} stroke="rgba(244,86,91,.35)" strokeDasharray="2 3" />
              </g>
            )
          })}
          {Array.from({ length: 5 }, (_, t) => {
            const v = (yMax / 4) * t
            const y = Y(v)
            return (
              <g key={t}>
                <line x1={pl} x2={width - pr} y1={y} y2={y} stroke="var(--color-line)" strokeDasharray={t ? '2 4' : undefined} />
                <text x={pl - 10} y={y + 3.5} textAnchor="end" fill="var(--color-faint)" fontSize={10.5} fontFamily="var(--font-mono)">
                  {Math.round(v)}
                  {t === 4 ? unit : ''}
                </text>
              </g>
            )
          })}
          {x1 > x0 && (
            <>
              {tickXs.map((t) => (
                <g key={t}>
                  <line x1={X(t)} x2={X(t)} y1={pt + ih} y2={pt + ih + 4} stroke="var(--color-line-strong)" />
                  <text x={X(t)} y={height - 6} textAnchor="middle" fill="var(--color-faint)" fontSize={10.5} fontFamily="var(--font-mono)">
                    {xLabel(t)}
                  </text>
                </g>
              ))}
              <text x={pl + iw} y={height - 6} textAnchor="end" fill="var(--color-faint)" fontSize={10.5} fontFamily="var(--font-mono)">
                now
              </text>
            </>
          )}
          {series.map((s, k) =>
            segments[k].map((pts, j) => (
              <g key={`${s.key}-${j}`}>
                {s.fill && pts.length > 1 && <path d={area(pts)} fill={`url(#fill-${s.key})`} />}
                {pts.length > 1 && (
                  <path d={line(pts)} fill="none" stroke={s.color} strokeWidth={s.width ?? 1.5} strokeLinejoin="round" strokeDasharray={s.dash} />
                )}
                {(pts.length === 1 || pointCounts[k] <= 24) &&
                  pts.map(([x, y], p) =>
                    s.dash ? (
                      <circle key={p} cx={x} cy={y} r={2} fill="var(--color-surface)" stroke={s.color} strokeWidth={1.2} />
                    ) : (
                      <circle key={p} cx={x} cy={y} r={pointCounts[k] <= 3 ? 4.5 : 3} fill={s.color} stroke="var(--color-surface)" strokeWidth={1.5} />
                    ),
                  )}
              </g>
            )),
          )}
          {hover != null && hv != null && (
            <g pointerEvents="none">
              <line x1={X(xs[hover])} x2={X(xs[hover])} y1={pt} y2={pt + ih} stroke="var(--color-line-strong)" />
              <circle cx={X(xs[hover])} cy={Y(hv)} r={3.5} fill="var(--color-canvas)" stroke="var(--color-fg)" strokeWidth={1.5} />
            </g>
          )}
        </svg>
      )}
      {hover != null && hv != null && tooltip && (
        <div
          className="pointer-events-none absolute z-10 min-w-[128px] rounded-md border border-line-strong bg-surface-2 px-2.5 py-2 shadow-lg"
          style={{
            left: Math.min(X(xs[hover]) + 10, width - 150),
            top: Math.max(0, Y(hv) - 44),
          }}
        >
          {tooltip(hover)}
        </div>
      )}
    </div>
  )
}
