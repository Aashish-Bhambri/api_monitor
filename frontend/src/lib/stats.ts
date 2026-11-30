import { percentile, RANGES, SLOW_MS, type RangeKey } from './format'
import type { Incident, MonitorResult } from './types'

export function inRange(results: MonitorResult[], range: RangeKey, now = Date.now()) {
  const from = now - RANGES[range]
  return results.filter((r) => new Date(r.checkedAt).getTime() >= from)
}

export interface MonitorStats {
  total: number
  failed: number
  uptime: number | null
  p50: number | null
  p95: number | null
  last: MonitorResult | null
  slow: boolean
}

export function monitorStats(results: MonitorResult[]): MonitorStats {
  const times = results.map((r) => r.responseTime)
  const failed = results.filter((r) => !r.success).length
  const p50 = percentile(times, 50)
  return {
    total: results.length,
    failed,
    uptime: results.length ? ((results.length - failed) / results.length) * 100 : null,
    p50,
    p95: percentile(times, 95),
    last: results[0] ?? null,
    slow: p50 != null && p50 >= SLOW_MS,
  }
}

export type BarKind = 'up' | 'warn' | 'down' | 'empty'
/** Oldest → newest bars, padded with empties at the start. */
export function historyBars(results: MonitorResult[], count: number): BarKind[] {
  const recent = results.slice(0, count).reverse()
  const bars: BarKind[] = recent.map((r) => (!r.success ? 'down' : r.responseTime >= SLOW_MS ? 'warn' : 'up'))
  return [...Array<BarKind>(Math.max(0, count - bars.length)).fill('empty'), ...bars]
}

export interface Bucket {
  t: number
  p50: number | null
  p95: number | null
  count: number
}
/** Aggregate many monitors' results into fixed time buckets for the overview chart. */
export function bucketize(results: MonitorResult[], range: RangeKey, buckets = 60, now = Date.now()): Bucket[] {
  const span = RANGES[range]
  const from = now - span
  const size = span / buckets
  const groups: number[][] = Array.from({ length: buckets }, () => [])
  for (const r of results) {
    const t = new Date(r.checkedAt).getTime()
    if (t < from) continue
    const i = Math.min(buckets - 1, Math.floor((t - from) / size))
    groups[i].push(r.responseTime)
  }
  return groups.map((g, i) => ({ t: from + (i + 0.5) * size, p50: percentile(g, 50), p95: percentile(g, 95), count: g.length }))
}

export function incidentEnd(i: Incident, now = Date.now()) {
  return i.resolvedAt ? new Date(i.resolvedAt).getTime() : now
}

export function incidentSeconds(i: Incident, now = Date.now()) {
  return i.duration ?? Math.round((incidentEnd(i, now) - new Date(i.startedAt).getTime()) / 1000)
}

/**
 * A monitor is "stale" when it should be running but hasn't been checked for 3 intervals
 * (at least 5 minutes) — usually because the queue worker isn't running.
 */
export function staleFor(m: { status: string; interval: number; createdAt: string; results: { checkedAt: string }[] }, now = Date.now()): number | null {
  if (m.status === 'PAUSED') return null
  const last = m.results[0] ? new Date(m.results[0].checkedAt).getTime() : new Date(m.createdAt).getTime()
  const grace = Math.max(3 * m.interval * 1000, 5 * 60_000)
  const age = now - last
  return age > grace ? Math.round(age / 1000) : null
}
