import type {
  AlertChannel,
  AlertChannelType,
  AlertPreferences,
  ExecutionResult,
  HttpMethod,
  IncidentWithMonitor,
  LogWithMonitor,
  Monitor,
  MonitorDetail,
  MonitorSettings,
  MonitorStatsResponse,
  MonitorStatus,
  Project,
  ProjectStatsResponse,
  StatsRange,
  TestUrlResult,
  User,
} from './types'

// In dev, Vite proxies /api to the Express server. In production, vercel.json
// rewrites /api to the deployed server, or VITE_API_URL points at it directly.
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api'

/**
 * Sessions: a short-lived access token (kept here + localStorage so reloads are instant)
 * and a long-lived refresh token in an httpOnly cookie the server rotates on /auth/refresh.
 */
const TOKEN_KEY = 'apimon.token'
type Listener = (token: string | null) => void
const listeners = new Set<Listener>()
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string | null) => {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else localStorage.removeItem(TOKEN_KEY)
    listeners.forEach((l) => l(t))
  },
  subscribe: (l: Listener) => {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let onSessionLost: (() => void) | null = null
export const setSessionLostHandler = (fn: () => void) => {
  onSessionLost = fn
}

async function raw(path: string, init: { method?: string; body?: unknown; token?: string | null }) {
  const headers: Record<string, string> = {}
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  if (init.token) headers.Authorization = `Bearer ${init.token}`
  try {
    return await fetch(`${BASE}${path}`, {
      method: init.method ?? 'GET',
      headers,
      credentials: 'include', // refresh cookie
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection.')
  }
}

/** One refresh at a time, shared by every request that hit a 401 together. */
let refreshing: Promise<string | null> | null = null
export function refreshSession(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const res = await raw('/auth/refresh', { method: 'POST' })
      if (!res.ok) return null
      const data = (await res.json()) as { token: string }
      tokenStore.set(data.token)
      return data.token
    } catch {
      return null
    } finally {
      setTimeout(() => (refreshing = null), 0)
    }
  })()
  return refreshing
}

async function request<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const auth = init.auth ?? true
  let res = await raw(path, { ...init, token: auth ? tokenStore.get() : null })

  if (res.status === 401 && auth) {
    const fresh = await refreshSession()
    if (fresh) res = await raw(path, { ...init, token: fresh })
    if (res.status === 401) {
      tokenStore.set(null)
      onSessionLost?.()
    }
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.message || data.error || `Request failed (${res.status})`)
  return data as T
}

type Session = { token: string; user: User }

export const api = {
  // auth
  signup: (email: string, password: string) => request<Session>('/auth/signup', { method: 'POST', body: { email, password }, auth: false }),
  login: (email: string, password: string) => request<Session>('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  logout: () => request('/auth/logout', { method: 'POST', auth: false }),
  me: () => request<{ user: User }>('/auth/me').then((r) => r.user),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ token: string; message: string }>('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  deleteAccount: (password: string) => request('/auth/account', { method: 'DELETE', body: { password } }),
  forgotPassword: (email: string) => request<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
  resetPassword: (token: string, password: string) =>
    request<{ message: string }>('/auth/reset-password', { method: 'POST', body: { token, password }, auth: false }),

  // projects
  projects: () => request<{ projects: Project[] }>('/projects').then((r) => r.projects),
  createProject: (name: string, description?: string) =>
    request<{ project: Project }>('/projects', { method: 'POST', body: { name, description } }).then((r) => r.project),
  updateProject: (id: string, data: { name?: string; description?: string | null }) =>
    request<{ project: Project }>(`/projects/${id}`, { method: 'PATCH', body: data }).then((r) => r.project),
  deleteProject: (id: string) => request(`/projects/${id}`, { method: 'DELETE' }),
  projectStats: (id: string, range: StatsRange) =>
    request<{ stats: ProjectStatsResponse }>(`/projects/${id}/stats?range=${range}`).then((r) => r.stats),

  // monitors
  monitors: (projectId?: string) =>
    request<{ monitors: Monitor[] }>(`/monitors${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`).then((r) => r.monitors),
  monitor: (id: string) => request<{ monitor: MonitorDetail }>(`/monitors/${id}`).then((r) => r.monitor),
  monitorStats: (id: string, range: StatsRange) =>
    request<{ stats: MonitorStatsResponse }>(`/monitors/${id}/stats?range=${range}`).then((r) => r.stats),
  createMonitor: (data: MonitorSettings & { projectId: string }) => request<{ monitor: Monitor }>('/monitors', { method: 'POST', body: data }),
  updateMonitor: (id: string, data: Partial<MonitorSettings> & { status?: MonitorStatus }) =>
    request(`/monitors/${id}`, { method: 'PATCH', body: data }),
  deleteMonitor: (id: string) => request(`/monitors/${id}`, { method: 'DELETE' }),
  testMonitor: (id: string) =>
    request<{ testResult: ExecutionResult & { savedAt: string } }>(`/monitors/${id}/test`, { method: 'POST' }).then((r) => r.testResult),
  pauseMonitor: (id: string) => request(`/monitors/${id}/pause`, { method: 'PATCH' }),
  resumeMonitor: (id: string) => request(`/monitors/${id}/resume`, { method: 'PATCH' }),
  testUrl: (data: { url: string; method: HttpMethod; headers?: Record<string, string>; body?: string; timeout?: number; expectedStatus?: string }) =>
    request<{ result: TestUrlResult }>('/monitors/test-url', { method: 'POST', body: data }).then((r) => r.result),

  // incidents & logs
  incidents: () => request<{ incidents: IncidentWithMonitor[] }>('/monitors/incidents').then((r) => r.incidents),
  acknowledgeIncident: (id: string) => request(`/monitors/incidents/${id}/acknowledge`, { method: 'PATCH' }),
  resolveIncident: (id: string) => request(`/monitors/incidents/${id}/resolve`, { method: 'PATCH' }),
  logs: () => request<{ logs: LogWithMonitor[] }>('/monitors/logs').then((r) => r.logs),

  // alert channels
  alertChannels: (projectId: string) =>
    request<{ channels: AlertChannel[] }>(`/projects/${projectId}/alert-channels`).then((r) => r.channels),
  createAlertChannel: (projectId: string, data: { type: AlertChannelType; destination: string; preferences?: AlertPreferences }) =>
    request<{ channel: AlertChannel }>(`/projects/${projectId}/alert-channels`, { method: 'POST', body: data }).then((r) => r.channel),
  updateAlertChannel: (projectId: string, id: string, data: { destination?: string; preferences?: AlertPreferences; enabled?: boolean }) =>
    request<{ channel: AlertChannel }>(`/projects/${projectId}/alert-channels/${id}`, { method: 'PATCH', body: data }).then((r) => r.channel),
  deleteAlertChannel: (projectId: string, id: string) => request(`/projects/${projectId}/alert-channels/${id}`, { method: 'DELETE' }),
}
