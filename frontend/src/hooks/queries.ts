import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { AlertPreferences, AlertChannelType, MonitorSettings, StatsRange } from '@/lib/types'

const POLL = 15_000

export const keys = {
  projects: ['projects'] as const,
  monitors: (projectId?: string) => ['monitors', projectId ?? 'all'] as const,
  monitor: (id: string) => ['monitor', id] as const,
  incidents: ['incidents'] as const,
  logs: ['logs'] as const,
  channels: (projectId: string) => ['channels', projectId] as const,
  monitorStats: (id: string, range: StatsRange) => ['stats', 'monitor', id, range] as const,
  projectStats: (id: string, range: StatsRange) => ['stats', 'project', id, range] as const,
}

export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: api.projects })

export const useMonitors = (projectId?: string) =>
  useQuery({
    queryKey: keys.monitors(projectId),
    queryFn: () => api.monitors(projectId),
    enabled: !!projectId,
    refetchInterval: POLL,
  })

export const useMonitor = (id: string) =>
  useQuery({ queryKey: keys.monitor(id), queryFn: () => api.monitor(id), refetchInterval: POLL })

/** Uptime / percentiles / time series over the full range, computed by the server. */
export const useMonitorStats = (id: string, range: StatsRange) =>
  useQuery({ queryKey: keys.monitorStats(id, range), queryFn: () => api.monitorStats(id, range), refetchInterval: 30_000, placeholderData: (prev) => prev })

export const useProjectStats = (projectId: string | undefined, range: StatsRange) =>
  useQuery({
    queryKey: keys.projectStats(projectId ?? '', range),
    queryFn: () => api.projectStats(projectId!, range),
    enabled: !!projectId,
    refetchInterval: 30_000,
    placeholderData: (prev) => prev,
  })

export const useIncidents = () => useQuery({ queryKey: keys.incidents, queryFn: api.incidents, refetchInterval: POLL })

export const useLogs = (live = true) =>
  useQuery({ queryKey: keys.logs, queryFn: api.logs, refetchInterval: live ? 10_000 : false })

export const useAlertChannels = (projectId?: string) =>
  useQuery({
    queryKey: keys.channels(projectId ?? ''),
    queryFn: () => api.alertChannels(projectId!),
    enabled: !!projectId,
  })

/** Invalidate everything monitor-related after a change. */
function useRefreshMonitors() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['monitors'] })
    qc.invalidateQueries({ queryKey: ['monitor'] })
    qc.invalidateQueries({ queryKey: keys.incidents })
    qc.invalidateQueries({ queryKey: keys.logs })
    qc.invalidateQueries({ queryKey: ['stats'] })
  }
}

export function useMonitorActions() {
  const refresh = useRefreshMonitors()
  return {
    create: useMutation({
      mutationFn: (d: MonitorSettings & { projectId: string }) => api.createMonitor(d),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, ...d }: Partial<MonitorSettings> & { id: string }) => api.updateMonitor(id, d),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.deleteMonitor(id), onSuccess: refresh }),
    test: useMutation({ mutationFn: (id: string) => api.testMonitor(id), onSuccess: refresh }),
    pause: useMutation({ mutationFn: (id: string) => api.pauseMonitor(id), onSuccess: refresh }),
    resume: useMutation({ mutationFn: (id: string) => api.resumeMonitor(id), onSuccess: refresh }),
    acknowledgeIncident: useMutation({ mutationFn: (id: string) => api.acknowledgeIncident(id), onSuccess: refresh }),
    resolveIncident: useMutation({ mutationFn: (id: string) => api.resolveIncident(id), onSuccess: refresh }),
  }
}

export function useProjectActions() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: keys.projects })
  return {
    create: useMutation({
      mutationFn: (d: { name: string; description?: string }) => api.createProject(d.name, d.description),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, ...d }: { id: string; name?: string; description?: string | null }) => api.updateProject(id, d),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.deleteProject(id), onSuccess: refresh }),
  }
}

export function useChannelActions(projectId: string) {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: keys.channels(projectId) })
  return {
    create: useMutation({
      mutationFn: (d: { type: AlertChannelType; destination: string }) => api.createAlertChannel(projectId, d),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, ...d }: { id: string; enabled?: boolean; preferences?: AlertPreferences; destination?: string }) =>
        api.updateAlertChannel(projectId, id, d),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.deleteAlertChannel(projectId, id), onSuccess: refresh }),
  }
}
