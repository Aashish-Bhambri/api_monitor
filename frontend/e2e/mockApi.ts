import type { Page, Route } from '@playwright/test'

/**
 * A tiny in-memory stand-in for the Express API, wired in with page.route().
 * It mirrors the real response shapes so the UI runs end to end without a database.
 */

type Json = Record<string, unknown>
const now = () => Date.now()
const iso = (ms: number) => new Date(ms).toISOString()

function jwt(payload: Json) {
  const b64 = (o: Json) => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`
}
const accessToken = (email: string, ttl = 900) => jwt({ userId: 1, email, typ: 'access', exp: Math.floor(now() / 1000) + ttl })

export interface MockState {
  users: { email: string; password: string }[]
  loggedIn: boolean
  refreshCookie: boolean
  projects: Json[]
  monitors: Json[]
  incidents: Json[]
  channels: Json[]
  calls: { method: string; path: string; body: unknown }[]
  /** When > 0, the next N authenticated requests return 401 (to exercise refresh). */
  expireNext: number
}

function results(monitorId: string, failing: boolean, n = 40) {
  return Array.from({ length: n }, (_, i) => ({
    id: `${monitorId}-r${i}`,
    monitorId,
    responseTime: failing && i < 6 ? 2800 + i * 10 : 120 + ((i * 37) % 60),
    statusCode: failing && i < 6 ? 503 : 200,
    success: !(failing && i < 6),
    checkedAt: iso(now() - i * 60_000),
  }))
}

export function seed(): MockState {
  const project = { id: 'p1', userId: 1, name: 'Payments Platform', description: null, createdAt: iso(now() - 86400e3), updatedAt: iso(now()) }
  const base = { projectId: 'p1', interval: 60, timeout: 10000, expectedStatus: null, headers: null, body: null, createdAt: iso(now() - 86400e3), updatedAt: iso(now()), project: { id: 'p1', name: 'Payments Platform' } }
  const m1 = { ...base, id: 'm1', url: 'https://api.acme.dev/v1/health', method: 'GET', status: 'UP', results: results('m1', false) }
  const m2 = { ...base, id: 'm2', url: 'https://api.acme.dev/v1/orders?limit=20', method: 'GET', status: 'DOWN', results: results('m2', true) }
  const incident = {
    id: 'inc1',
    monitorId: 'm2',
    startedAt: iso(now() - 6 * 60_000),
    resolvedAt: null,
    duration: null,
    status: 'ONGOING',
    cause: 'HTTP 503 - Failure detected during interval check',
    acknowledgedAt: null,
    acknowledgedBy: null,
  }
  return {
    users: [{ email: 'jordan@acme.dev', password: 'Corr3ct-horse' }],
    loggedIn: false,
    refreshCookie: false,
    projects: [project],
    monitors: [m1, m2],
    incidents: [incident],
    channels: [],
    calls: [],
    expireNext: 0,
  }
}

const summary = (rs: Json[]) => {
  const times = rs.map((r) => r.responseTime as number).sort((a, b) => a - b)
  const failed = rs.filter((r) => !r.success).length
  const p = (q: number) => (times.length ? times[Math.min(times.length - 1, Math.ceil(q * times.length) - 1)] : null)
  return { total: rs.length, failed, uptime: rs.length ? ((rs.length - failed) / rs.length) * 100 : null, p50: p(0.5), p95: p(0.95), avg: null, max: times.at(-1) ?? null }
}
const series = (rs: Json[]) =>
  Array.from({ length: 72 }, (_, i) => {
    const t = now() - 86400e3 + (i + 0.5) * 1200e3
    const inB = rs.filter((r) => Math.abs(new Date(r.checkedAt as string).getTime() - t) < 600e3)
    const s = summary(inB)
    return { t: iso(t), count: inB.length, failed: s.failed, p50: s.p50, p95: s.p95 }
  })
const incidentStats = { count: 1, open: 1, mttr: null, longest: null }
const RANGE_MS: Record<string, number> = { '1h': 3600e3, '24h': 86400e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3 }
/** Like the real server: only results inside the requested range count. */
const inRange = (rs: Json[], range: string | null) => rs.filter((r) => now() - new Date(r.checkedAt as string).getTime() <= (RANGE_MS[range ?? '24h'] ?? 86400e3))

export async function mockApi(page: Page, state: MockState = seed()) {
  const withIncidentMonitor = (i: Json) => {
    const m = state.monitors.find((x) => x.id === i.monitorId)!
    return { ...i, monitor: { ...m, project: state.projects[0], results: (m.results as Json[]).slice(0, 5) } }
  }

  await page.route('**/api/**', async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api/, '')
    const method = req.method()
    const body = req.postDataJSON?.() ?? null
    state.calls.push({ method, path, body })
    const json = (status: number, data: unknown, headers: Record<string, string> = {}) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data), headers })

    // ---- auth (no bearer needed)
    if (path === '/auth/login' && method === 'POST') {
      const u = state.users.find((x) => x.email === body.email && x.password === body.password)
      if (!u) return json(400, { error: 'Invalid email or password' })
      state.loggedIn = state.refreshCookie = true
      return json(200, { token: accessToken(u.email), user: { id: 1, email: u.email, createdAt: iso(now()) } })
    }
    if (path === '/auth/signup' && method === 'POST') {
      if (String(body.password).length < 8) return json(400, { error: 'Password must be at least 8 characters' })
      state.users.push({ email: body.email, password: body.password })
      state.loggedIn = state.refreshCookie = true
      return json(201, { token: accessToken(body.email), user: { id: 1, email: body.email, createdAt: iso(now()) } })
    }
    if (path === '/auth/refresh' && method === 'POST') {
      if (!state.refreshCookie) return json(401, { success: false, message: 'No session' })
      return json(200, { token: accessToken(state.users[0].email), user: { id: 1, email: state.users[0].email } })
    }
    if (path === '/auth/logout') {
      state.loggedIn = state.refreshCookie = false
      return json(200, { success: true })
    }
    if (path === '/auth/forgot-password') return json(200, { success: true, message: 'If an account exists for that email, a reset link is on its way.' })

    // ---- authenticated
    if (!req.headers().authorization?.startsWith('Bearer ')) return json(401, { success: false, message: 'Unauthorized' })
    if (state.expireNext > 0) {
      state.expireNext--
      return json(401, { success: false, message: 'Invalid or expired token' })
    }

    if (path === '/projects' && method === 'GET') return json(200, { success: true, projects: state.projects })
    if (/^\/projects\/[^/]+\/stats$/.test(path)) {
      const all = state.monitors.flatMap((m) => m.results as Json[])
      return json(200, {
        stats: {
          range: url.searchParams.get('range'),
          from: iso(now() - (RANGE_MS[url.searchParams.get('range') ?? '24h'] ?? 86400e3)),
          to: iso(now()),
          ...summary(all),
          previous: summary([]),
          resolution: 'bucket',
          bucketSeconds: (RANGE_MS[url.searchParams.get('range') ?? '24h'] ?? 86400e3) / 72 / 1000,
          series: series(all),
          incidents: incidentStats,
          monitors: Object.fromEntries(state.monitors.map((m) => [m.id, summary(m.results as Json[])])),
        },
      })
    }
    if (/^\/projects\/[^/]+\/alert-channels$/.test(path)) return json(200, { channels: state.channels })

    if (path === '/monitors' && method === 'GET') return json(200, { success: true, monitors: state.monitors })
    if (path === '/monitors' && method === 'POST') {
      const m = { ...body, id: `m${state.monitors.length + 1}`, status: 'PENDING', createdAt: iso(now()), updatedAt: iso(now()), timeout: body.timeout ?? 10000, project: { id: 'p1', name: 'Payments Platform' }, results: [] }
      state.monitors.unshift(m)
      return json(201, { success: true, monitor: m })
    }
    if (path === '/monitors/test-url') {
      return json(200, { result: { ok: true, statusCode: 200, statusText: 'OK', responseTime: 143, size: 2150, headers: { 'content-type': 'application/json' }, body: '{"ok":true}', truncated: false } })
    }
    if (path === '/monitors/incidents') return json(200, { incidents: state.incidents.map(withIncidentMonitor) })
    const ack = path.match(/^\/monitors\/incidents\/([^/]+)\/(acknowledge|resolve)$/)
    if (ack) {
      const inc = state.incidents.find((i) => i.id === ack[1])!
      if (ack[2] === 'acknowledge') Object.assign(inc, { acknowledgedAt: iso(now()), acknowledgedBy: state.users[0].email })
      else Object.assign(inc, { status: 'RESOLVED', resolvedAt: iso(now()), duration: 360 })
      return json(200, { incident: inc })
    }
    if (path === '/monitors/logs') return json(200, { logs: [] })
    const stats = path.match(/^\/monitors\/([^/]+)\/stats$/)
    if (stats) {
      const m = state.monitors.find((x) => x.id === stats[1])!
      const rs = inRange(m.results as Json[], url.searchParams.get('range'))
      const codes = Object.entries(rs.reduce<Record<string, number>>((a, r) => ((a[String(r.statusCode)] = (a[String(r.statusCode)] ?? 0) + 1), a), {})).map(([code, count]) => ({ code: Number(code), count }))
      const range = url.searchParams.get('range') ?? '24h'
      // Like the server: ≤150 checks → one point per check (oldest first); otherwise time buckets.
      const perCheck = rs.length <= 150
      const raw = [...rs]
        .sort((a, b) => String(a.checkedAt).localeCompare(String(b.checkedAt)))
        .map((r) => ({ t: r.checkedAt, count: 1, failed: r.success ? 0 : 1, p50: r.responseTime, p95: r.responseTime }))
      return json(200, {
        stats: {
          range,
          from: iso(now() - (RANGE_MS[range] ?? 86400e3)),
          to: iso(now()),
          ...summary(rs),
          previous: summary([]),
          resolution: perCheck ? 'check' : 'bucket',
          bucketSeconds: perCheck ? null : (RANGE_MS[range] ?? 86400e3) / 72 / 1000,
          series: perCheck ? raw : series(rs),
          statusCodes: codes,
          incidents: incidentStats,
        },
      })
    }
    const one = path.match(/^\/monitors\/([^/]+)$/)
    if (one && method === 'GET') {
      const m = state.monitors.find((x) => x.id === one[1])
      if (!m) return json(404, { success: false, message: 'Monitor not found' })
      return json(200, { monitor: { ...m, incidents: state.incidents.filter((i) => i.monitorId === m.id), logs: [] } })
    }
    return json(404, { success: false, message: `mock: no route for ${method} ${path}` })
  })
  return state
}
