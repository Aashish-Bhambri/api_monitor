import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import {
  Activity,
  AlignLeft,
  Bell,
  Check,
  ChevronDown,
  FlaskConical,
  LayoutGrid,
  LogOut,
  Menu as MenuIcon,
  UserRound,
  X,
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

/** Mobile: the sidebar is an off-canvas drawer toggled from the top bar. */
const DrawerContext = createContext<{ open: boolean; setOpen: (v: boolean) => void }>({ open: false, setOpen: () => {} })

function Sidebar() {
  const { open, setOpen } = useContext(DrawerContext)
  const { projects, project, select } = useProject()
  const { email, logout } = useAuth()
  const { data: monitors } = useMonitors(project?.id)
  const { data: incidents } = useIncidents()
  const { data: channels } = useAlertChannels(project?.id)
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const ongoing = incidents?.filter((i) => i.status === 'ONGOING' && i.monitor.projectId === project?.id).length ?? 0

  return (
    <>
    {open && <div className="fixed inset-0 z-40 bg-[rgba(5,6,7,.72)] lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
    <aside
      id="app-sidebar"
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex h-screen w-[264px] flex-col gap-1 overflow-y-auto border-r border-line bg-canvas px-2.5 py-3.5 transition-transform duration-200",
        "lg:sticky lg:top-0 lg:z-auto lg:w-auto lg:translate-x-0",
        open ? "translate-x-0 shadow-[0_0_60px_rgba(0,0,0,.6)]" : "-translate-x-full",
      )}
    >
      <div className="flex items-center">
        <Link to="/app" className="flex items-center gap-[9px] px-2 pt-1 pb-3.5 text-sm font-semibold tracking-[-.01em]">
          <BrandMark />
          API Monitor
        </Link>
        <button aria-label="Close menu" onClick={() => setOpen(false)} className="mb-2.5 ml-auto cursor-pointer rounded-md p-1.5 text-faint hover:text-fg lg:hidden">
          <X size={16} />
        </button>
      </div>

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
        <Link to="/app/account" title="Account settings" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md hover:text-fg">
          <div className="grid size-[26px] flex-none place-items-center rounded-full bg-gradient-to-br from-[#3B4250] to-[#22262D] text-[11px] font-semibold text-fg-2">
            {initials(email ?? '')}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[12.5px]">{email}</div>
            <div className="flex items-center gap-1 text-[11px] text-faint"><UserRound size={10} />Account</div>
          </div>
        </Link>
        <button
          aria-label="Sign out"
          title="Sign out"
          onClick={async () => {
            await logout()
            navigate('/login')
          }}
          className="ml-auto cursor-pointer rounded-md p-1.5 text-faint hover:bg-hover hover:text-fg"
        >
          <LogOut size={14} />
        </button>
      </div>
      <CreateProjectModal open={creating} onClose={() => setCreating(false)} />
    </aside>
    </>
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
      <div className="flex h-8 w-[180px] items-center sm:w-[260px] gap-2 rounded-[7px] border border-line bg-surface px-2.5 text-faint focus-within:border-line-strong">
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
        <Kbd className="ml-auto hidden sm:inline">Ctrl K</Kbd>
      </div>
      {open && (
        <div className="absolute top-[calc(100%+4px)] right-0 z-40 w-[min(420px,calc(100vw-32px))] rounded-lg border border-line-strong bg-surface-2 p-1 shadow-[0_16px_40px_rgba(0,0,0,.5)]">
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
  const { open, setOpen } = useContext(DrawerContext)
  return (
    <div className="sticky top-0 z-30 flex h-[52px] flex-none items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-6">
      <button
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls="app-sidebar"
        onClick={() => setOpen(true)}
        className="-ml-1 cursor-pointer rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg lg:hidden"
      >
        <MenuIcon size={18} />
      </button>
      <div className="hidden min-w-0 items-center gap-2 truncate text-[13px] text-muted sm:flex [&_b]:font-medium [&_b]:text-fg">{crumbs}</div>
      <div className="ml-auto flex items-center gap-2.5">
        <SearchBox />
        {right}
      </div>
    </div>
  )
}
export const Sep = () => <span className="text-faint">/</span>

export function Content({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-5 p-4 sm:p-6', className)}>{children}</div>
}

export function AppShell() {
  const { project, isLoading, projects } = useProject()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])
  const drawer = useMemo(() => ({ open, setOpen }), [open])
  return (
    <DrawerContext.Provider value={drawer}>
    <div className="grid min-h-screen lg:grid-cols-[232px_minmax(0,1fr)]">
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
    </DrawerContext.Provider>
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

