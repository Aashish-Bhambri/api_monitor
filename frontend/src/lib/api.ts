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
  MonitorStatus,
  Project,
  TestUrlResult,
} from './types'

// In dev, Vite proxies /api to the Express server. In production, vercel.json
// rewrites /api to the deployed server, or VITE_API_URL points at it directly.
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api'

const TOKEN_KEY = 'apimon.token'
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn
}

async function request<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = init
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = tokenStore.get()
  if (auth && token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection.')
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && auth) onUnauthorized?.()
    throw new ApiError(res.status, data.message || data.error || `Request failed (${res.status})`)
  }
  return data as T
}

export const api = {
  // auth
  signup: (email: string, password: string) =>
    request<{ message: string }>('/auth/signup', { method: 'POST', body: { email, password }, auth: false }),
  login: (email: string, password: string) =>
    request<{ token: string }>('/auth/login', { method: 'POST', body: { email, password }, auth: false }),

  // projects
  projects: () => request<{ projects: Project[] }>('/projects').then((r) => r.projects),
  createProject: (name: string, description?: string) =>
    request<{ project: Project }>('/projects', { method: 'POST', body: { name, description } }).then((r) => r.project),
  updateProject: (id: string, data: { name?: string; description?: string | null }) =>
    request<{ project: Project }>(`/projects/${id}`, { method: 'PATCH', body: data }).then((r) => r.project),
  deleteProject: (id: string) => request(`/projects/${id}`, { method: 'DELETE' }),

  // monitors
  monitors: (projectId?: string) =>
    request<{ monitors: Monitor[] }>(`/monitors${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`).then(
      (r) => r.monitors,
    ),
  monitor: (id: string) => request<{ monitor: MonitorDetail }>(`/monitors/${id}`).then((r) => r.monitor),
  createMonitor: (data: { projectId: string; url: string; method: HttpMethod; interval: number }) =>
    request<{ monitor: Monitor }>('/monitors', { method: 'POST', body: data }),
  updateMonitor: (id: string, data: { url?: string; method?: HttpMethod; interval?: number; status?: MonitorStatus }) =>
    request(`/monitors/${id}`, { method: 'PATCH', body: data }),
  deleteMonitor: (id: string) => request(`/monitors/${id}`, { method: 'DELETE' }),
  testMonitor: (id: string) =>
    request<{ testResult: ExecutionResult & { savedAt: string } }>(`/monitors/${id}/test`, { method: 'POST' }).then(
      (r) => r.testResult,
    ),
  pauseMonitor: (id: string) => request(`/monitors/${id}/pause`, { method: 'PATCH' }),
  resumeMonitor: (id: string) => request(`/monitors/${id}/resume`, { method: 'PATCH' }),
  testUrl: (data: { url: string; method: HttpMethod; headers?: Record<string, string>; body?: string }) =>
    request<{ result: TestUrlResult }>('/monitors/test-url', { method: 'POST', body: data }).then((r) => r.result),

  // incidents & logs
  incidents: () => request<{ incidents: IncidentWithMonitor[] }>('/monitors/incidents').then((r) => r.incidents),
  resolveIncident: (id: string) => request(`/monitors/incidents/${id}/acknowledge`, { method: 'PATCH' }),
  logs: () => request<{ logs: LogWithMonitor[] }>('/monitors/logs').then((r) => r.logs),

  // alert channels
  alertChannels: (projectId: string) =>
    request<{ channels: AlertChannel[] }>(`/projects/${projectId}/alert-channels`).then((r) => r.channels),
  createAlertChannel: (projectId: string, data: { type: AlertChannelType; destination: string; preferences?: AlertPreferences }) =>
    request<{ channel: AlertChannel }>(`/projects/${projectId}/alert-channels`, { method: 'POST', body: data }).then(
      (r) => r.channel,
    ),
  updateAlertChannel: (
    projectId: string,
    id: string,
    data: { destination?: string; preferences?: AlertPreferences; enabled?: boolean },
  ) =>
    request<{ channel: AlertChannel }>(`/projects/${projectId}/alert-channels/${id}`, { method: 'PATCH', body: data }).then(
      (r) => r.channel,
    ),
  deleteAlertChannel: (projectId: string, id: string) =>
    request(`/projects/${projectId}/alert-channels/${id}`, { method: 'DELETE' }),
}
