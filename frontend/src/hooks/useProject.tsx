import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useProjects } from './queries'
import type { Project } from '@/lib/types'

const KEY = 'apimon.project'

interface ProjectState {
  projects: Project[]
  project: Project | null
  isLoading: boolean
  select: (id: string) => void
}

const ProjectContext = createContext<ProjectState | null>(null)

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { data: projects = [], isLoading } = useProjects()
  const [selected, setSelected] = useState<string | null>(() => localStorage.getItem(KEY))

  const project = projects.find((p) => p.id === selected) ?? projects[0] ?? null

  useEffect(() => {
    if (project && project.id !== selected) setSelected(project.id)
  }, [project, selected])

  const value = useMemo(
    () => ({
      projects,
      project,
      isLoading,
      select: (id: string) => {
        localStorage.setItem(KEY, id)
        setSelected(id)
      },
    }),
    [projects, project, isLoading],
  )
  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
}

export function useProject() {
  const ctx = useContext(ProjectContext)
  if (!ctx) throw new Error('useProject must be used inside <ProjectProvider>')
  return ctx
}

/** Re-render every `ms` so "12s ago" labels and live durations stay fresh. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}
