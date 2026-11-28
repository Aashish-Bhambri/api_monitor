import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import {
  Activity,
  AlignLeft,
  Bell,
  Check,
  ChevronDown,
  FlaskConical,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  Settings,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useProject } from '@/hooks/useProject'
import { useAlertChannels, useIncidents, useMonitors } from '@/hooks/queries'
import { cn } from '@/lib/format'
import { BrandMark } from '@/components/Brand'
import { Kbd, MethodBadge, Spinner, Url, Dot, statusTone } from '@/components/ui/ui'
import { Menu, MenuItem } from '@/components/ui/overlay'
import { CreateProjectModal } from '@/components/CreateProjectModal'

const initials = (s: string) =>
  s
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?'

function NavItem({ to, icon: Icon, label, count, alert, end }: { to: string; icon: LucideIcon; label: string; count?: number; alert?: boolean; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 rounded-[6px] px-2 py-[7px] text-[13px] transition-colors',
          isActive ? 'bg-hover text-fg [&>svg]:text-fg' : 'text-fg-2 hover:bg-hover/60 hover:text-fg [&>svg]:text-muted',
        )
      }
    >
      <Icon size={16} strokeWidth={1.7} />
      {label}
      {count != null && count > 0 && (
        <span className={cn('ml-auto font-mono text-[11px]', alert ? 'rounded-[4px] bg-down/12 px-1.5 text-down' : 'text-muted')}>{count}</span>
      )}
    </NavLink>
  )
}

function Sidebar() {
  const { projects, project, select } = useProject()
  const { email, logout } = useAuth()
  const { data: monitors } = useMonitors(project?.id)
  const { data: incidents } = useIncidents()
  const { data: channels } = useAlertChannels(project?.id)
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const ongoing = incidents?.filter((i) => i.status === 'ONGOING' && i.monitor.projectId === project?.id).length ?? 0

  return (
    <aside className="sticky top-0 flex h-screen flex-col gap-1 border-r border-line bg-canvas px-2.5 py-3.5">
      <Link to="/app" className="flex items-center gap-[9px] px-2 pt-1 pb-3.5 text-sm font-semibold tracking-[-.01em]">
        <BrandMark />
        API Monitor
      </Link>

      <Menu
        align="left"
        trigger={(toggle) => (
          <button onClick={toggle} className="mb-3.5 flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-surface p-2 text-left hover:border-line-strong">
            <div className="grid size-6 flex-none place-items-center rounded-[6px] bg-[#1E2A24] font-mono text-[11px] font-semibold text-up">
              {project ? initials(project.name) : '—'}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium">{project?.name ?? 'No project'}</div>
              <div className="text-[11px] text-muted">
                {projects.length} project{projects.length === 1 ? '' : 's'}
              </div>
            </div>
            <ChevronDown size={16} className="ml-auto flex-none text-faint" />
          </button>
        )}
      >
        {(close) => (
          <>
            {projects.map((p) => (
              <MenuItem
                key={p.id}
                onClick={() => {
                  select(p.id)
                  close()
                }}
                icon={<Check size={14} className={p.id === project?.id ? '' : 'opacity-0'} />}
              >
                <span className="truncate">{p.name}</span>
              </MenuItem>
            ))}
            <div className="my-1 border-t border-line" />
            <MenuItem
              onClick={() => {
                close()
                setCreating(true)
              }}
              icon={<Plus size={14} />}
            >
              New project
            </MenuItem>
          </>
        )}
      </Menu>

      <nav className="flex flex-col gap-0.5">
        <NavItem to="/app" end icon={LayoutGrid} label="Overview" />
        <NavItem to="/app/monitors" icon={Activity} label="Monitors" count={monitors?.length} />
        <NavItem to="/app/incidents" icon={TriangleAlert} label="Incidents" count={ongoing} alert />
        <NavItem to="/app/logs" icon={AlignLeft} label="Logs" />
        <NavItem to="/app/tester" icon={FlaskConical} label="API tester" />
      </nav>
      <div className="px-2 pt-2.5 pb-1.5 text-[11px] tracking-[.02em] text-faint">Project</div>
      <nav className="flex flex-col gap-0.5">
        <NavItem to="/app/alerts" icon={Bell} label="Alert channels" count={channels?.length} />
        <NavItem to="/app/settings" icon={Settings} label="Project settings" />
      </nav>

      <div className="mt-auto flex items-center gap-2.5 border-t border-line pt-3 pl-1.5">
        <div className="grid size-[26px] flex-none place-items-center rounded-full bg-gradient-to-br from-[#3B4250] to-[#22262D] text-[11px] font-semibold text-fg-2">
          {initials(email ?? '')}
        </div>
        <div className="min-w-0">
          <div className="truncate text-[12.5px]">{email}</div>
          <div className="text-[11px] text-faint">Owner</div>
        </div>
        <button
          aria-label="Sign out"
          title="Sign out"
          onClick={() => {
            logout()
            navigate('/login')
          }}
          className="ml-auto cursor-pointer rounded-md p-1.5 text-faint hover:bg-hover hover:text-fg"
        >
          <LogOut size={14} />
        </button>
      </div>
      <CreateProjectModal open={creating} onClose={() => setCreating(false)} />
    </aside>
  )
}

/* ---------- Search (Ctrl/⌘ K) ---------- */
function SearchBox() {
  const { project } = useProject()
  const { data: monitors = [] } = useMonitors(project?.id)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return monitors.slice(0, 6)
    return monitors.filter((m) => m.url.toLowerCase().includes(s) || m.method.toLowerCase() === s).slice(0, 8)
  }, [q, monitors])

  const go = (id: string) => {
    setOpen(false)
    setQ('')
    input.current?.blur()
    navigate(`/app/monitors/${id}`)
  }

  return (
    <div className="relative">
      <div className="flex h-8 w-[260px] items-center gap-2 rounded-[7px] border border-line bg-surface px-2.5 text-faint focus-within:border-line-strong">
        <Search size={16} strokeWidth={1.7} />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, matches.length - 1))
            if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
            if (e.key === 'Enter' && matches[active]) go(matches[active].id)
            if (e.key === 'Escape') input.current?.blur()
          }}
          placeholder="Search monitors, URLs…"
          className="w-full bg-transparent text-[13px] text-fg outline-none placeholder:text-faint"
        />
        <Kbd className="ml-auto">Ctrl K</Kbd>
      </div>
      {open && (
        <div className="absolute top-[calc(100%+4px)] right-0 z-40 w-[420px] rounded-lg border border-line-strong bg-surface-2 p-1 shadow-[0_16px_40px_rgba(0,0,0,.5)]">
          {matches.length === 0 ? (
            <div className="px-3 py-4 text-center text-muted">No monitors match “{q}”</div>
          ) : (
            matches.map((m, i) => (
              <button
                key={m.id}
                onMouseDown={() => go(m.id)}
                onMouseEnter={() => setActive(i)}
                className={cn('flex w-full cursor-pointer items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-left', i === active && 'bg-hover')}
              >
                <Dot tone={statusTone[m.status]} halo={false} />
                <MethodBadge method={m.method} small />
                <Url url={m.url} className="truncate text-xs" />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export function Topbar({ crumbs, right }: { crumbs: ReactNode; right?: ReactNode }) {
  return (
    <div className="sticky top-0 z-30 flex h-[52px] flex-none items-center gap-3 border-b border-line bg-canvas/90 px-6 backdrop-blur">
      <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted [&_b]:font-medium [&_b]:text-fg">{crumbs}</div>
      <div className="ml-auto flex items-center gap-2.5">
        <SearchBox />
        {right}
      </div>
    </div>
  )
}
export const Sep = () => <span className="text-faint">/</span>

export function Content({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-5 p-6', className)}>{children}</div>
}

export function AppShell() {
  const { project, isLoading, projects } = useProject()
  return (
    <div className="grid min-h-screen grid-cols-[232px_minmax(0,1fr)]">
      <Sidebar />
      <main className="flex min-w-0 flex-col">
        {isLoading ? (
          <div className="grid flex-1 place-items-center">
            <Spinner />
          </div>
        ) : !project || projects.length === 0 ? (
          <FirstProject />
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  )
}

function FirstProject() {
  const [open, setOpen] = useState(true)
  return (
    <div className="grid flex-1 place-items-center p-10">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-4 grid size-10 place-items-center rounded-lg border border-line-strong bg-surface-2">
          <Activity size={18} className="text-muted" />
        </div>
        <h1 className="text-xl font-semibold tracking-[-.02em]">Create your first project</h1>
        <p className="mt-2 text-muted">Projects group monitors and decide where alerts go — e.g. “Payments Platform” or “Marketing site”.</p>
        <button onClick={() => setOpen(true)} className="mt-5 h-9 cursor-pointer rounded-md bg-fg px-4 font-medium text-canvas">
          New project
        </button>
      </div>
      <CreateProjectModal open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

