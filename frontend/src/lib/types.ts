// Types mirroring server/prisma/schema.prisma and the controllers' JSON shapes.
// Dates arrive over JSON as ISO strings, so they're `string` here.

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD'
export const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']
export type MonitorStatus = 'UP' | 'DOWN' | 'PENDING' | 'PAUSED'
export type IncidentStatus = 'ONGOING' | 'RESOLVED'
export type AlertChannelType = 'EMAIL' | 'SLACK'

export interface Project {
  id: string
  userId: number
  name: string
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface MonitorResult {
  id: string
  monitorId: string
  responseTime: number // ms
  statusCode: number | null // null = timeout / connection failure
  success: boolean
  checkedAt: string
}

export interface Incident {
  id: string
  monitorId: string
  startedAt: string
  resolvedAt: string | null
  duration: number | null // seconds, set on recovery
  status: IncidentStatus
  cause: string | null
  acknowledgedAt: string | null
  acknowledgedBy: string | null
}

export interface MonitorLog {
  id: string
  monitorId: string
  requestDetails: Record<string, unknown> | null
  error: string | null
  executionResult: string // JSON string of ExecutionResult
  createdAt: string
}

export interface Monitor {
  id: string
  projectId: string
  url: string
  method: HttpMethod
  interval: number // seconds
  timeout: number // ms
  expectedStatus: string | null // e.g. "200-299"; null = 200–399
  headers: Record<string, string> | null
  body: string | null
  status: MonitorStatus
  createdAt: string
  updatedAt: string
  project?: { id: string; name: string }
  results: MonitorResult[] // newest first, max 100
}

export interface MonitorDetail extends Monitor {
  incidents: Incident[] // newest 5
  logs: MonitorLog[] // newest 20
}

export interface IncidentWithMonitor extends Incident {
  monitor: Omit<Monitor, 'project'> & { project: Project }
}

export interface LogWithMonitor extends MonitorLog {
  monitor: Omit<Monitor, 'project' | 'results'> & { project: Project }
}

export interface AlertPreferences {
  onDown?: boolean
  onRecovery?: boolean
  onSlow?: boolean
  alertAfter?: number
}

export interface AlertChannel {
  id: string
  projectId: string
  type: AlertChannelType
  destination: string
  preferences: AlertPreferences | null
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export interface ExecutionResult {
  statusCode: number | null
  responseTime: number
  success: boolean
  error?: string
}

export interface TestUrlResult {
  ok: boolean
  statusCode: number | null
  statusText: string
  responseTime: number
  size: number
  headers: Record<string, string>
  body: string
  truncated: boolean
  error?: string
}

export interface MonitorSettings {
  url: string
  method: HttpMethod
  interval: number
  timeout?: number
  expectedStatus?: string | null
  headers?: Record<string, string> | null
  body?: string | null
}

export interface User {
  id: number
  email: string
  createdAt: string
}

export type StatsRange = '1h' | '24h' | '7d' | '30d'

export interface StatsSummary {
  total: number
  failed: number
  uptime: number | null
  p50: number | null
  p95: number | null
  avg: number | null
  max: number | null
}

export interface StatsPoint {
  t: string
  count: number
  failed: number
  p50: number | null
  p95: number | null
}

export interface IncidentStats {
  count: number
  open: number
  mttr: number | null
  longest: { id: string; duration: number; startedAt: string } | null
}

export interface MonitorStatsResponse extends StatsSummary {
  range: StatsRange
  from: string
  to: string
  previous: StatsSummary
  /** "check": every check is its own point (sparse range). "bucket": 72 time buckets. */
  resolution: 'check' | 'bucket'
  bucketSeconds: number | null
  series: StatsPoint[]
  statusCodes: { code: number | null; count: number }[]
  incidents: IncidentStats
}

export interface ProjectStatsResponse extends StatsSummary {
  range: StatsRange
  from: string
  to: string
  previous: StatsSummary
  /** "check": every check is its own point (sparse range). "bucket": 72 time buckets. */
  resolution: 'check' | 'bucket'
  bucketSeconds: number | null
  series: StatsPoint[]
  incidents: IncidentStats
  monitors: Record<string, StatsSummary>
}
