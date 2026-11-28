import type { ExecutionResult, MonitorResult } from './types'

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const num = (n: number) => n.toLocaleString('en-US')

export function ms(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—'
  return n >= 10_000 ? `${(n / 1000).toFixed(1)}s` : `${num(Math.round(n))}ms`
}

export function pct(n: number | null) {
  if (n == null) return '—'
  if (n >= 99.995) return '100.0%'
  return `${n.toFixed(2)}%`
}

export function intervalLabel(sec: number) {
  if (sec < 60) return `${sec}s`
  if (sec < 3600) return `${Math.round(sec / 60)}m`
  return `${Math.round(sec / 3600)}h`
}

export function duration(sec: number) {
  sec = Math.max(0, Math.round(sec))
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m) return `${m}m ${String(s).padStart(2, '0')}s`
  return `${s}s`
}

export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

const pad = (n: number) => String(n).padStart(2, '0')
export const clock = (iso: string, seconds = false) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}${seconds ? `:${pad(d.getSeconds())}` : ''}`
}
export const dateShort = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit' })
export const dateTime = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${clock(iso, true)}`
}
/** "14:41" today, "Mon" this week, otherwise "Nov 19". */
export function whenShort(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return clock(iso)
  if (now.getTime() - d.getTime() < 6 * 86400_000) return d.toLocaleDateString('en-US', { weekday: 'short' })
  return dateShort(iso)
}
export function dayLabel(iso: string) {
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString() ? 'Today' : dateShort(iso)
}

/** Split "https://api.acme.dev/v1/x?y" → { host: "api.acme.dev", path: "/v1/x?y" } */
export function splitUrl(url: string) {
  try {
    const u = new URL(url)
    return { host: u.host, path: `${u.pathname === '/' ? '' : u.pathname}${u.search}` }
  } catch {
    const m = url.replace(/^https?:\/\//, '').match(/^([^/?]+)(.*)$/)
    return { host: m?.[1] ?? url, path: m?.[2] ?? '' }
  }
}
export const pathOf = (url: string) => splitUrl(url).path || '/'

export function percentile(values: number[], p: number) {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const i = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))
  return s[i]
}

export const SLOW_MS = 1000

export type CheckOutcome = 'SUCCESS' | 'SLOW' | 'HTTP_ERROR' | 'TIMEOUT' | 'NETWORK_ERROR'
export function outcome(r: Pick<MonitorResult, 'success' | 'statusCode' | 'responseTime'> & { error?: string | null }): CheckOutcome {
  if (r.success) return 'SUCCESS'
  if (r.statusCode != null) return 'HTTP_ERROR'
  if (r.error?.toLowerCase().includes('timeout') || r.responseTime >= 9900) return 'TIMEOUT'
  return 'NETWORK_ERROR'
}

export function parseExecution(raw: string): ExecutionResult | null {
  try {
    const v = JSON.parse(raw)
    return typeof v === 'object' && v ? (v as ExecutionResult) : null
  } catch {
    return null
  }
}

export const RANGES = { '15m': 15 * 60e3, '1h': 3600e3, '24h': 86400e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3, '90d': 90 * 86400e3 } as const
export type RangeKey = keyof typeof RANGES
