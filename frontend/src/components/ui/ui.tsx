import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { LoaderCircle, type LucideIcon } from 'lucide-react'
import { cn, splitUrl } from '@/lib/format'
import type { HttpMethod, MonitorStatus } from '@/lib/types'

/* ---------- Button ---------- */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type BtnSize = 'sm' | 'md' | 'lg'
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant
  size?: BtnSize
  icon?: LucideIcon
  loading?: boolean
}
const btnVariant: Record<BtnVariant, string> = {
  primary: 'bg-fg text-canvas border-fg hover:bg-white [&_svg]:text-canvas',
  secondary: 'bg-surface-2 text-fg border-line-strong hover:bg-hover [&_svg]:text-muted',
  ghost: 'bg-transparent border-transparent text-fg-2 hover:bg-hover hover:text-fg [&_svg]:text-muted',
  danger: 'bg-surface-2 text-down border-line-strong hover:bg-down/10 [&_svg]:text-down',
}
const btnSize: Record<BtnSize, string> = {
  sm: 'h-[26px] px-[9px] text-xs rounded-[6px] gap-1.5',
  md: 'h-8 px-3 text-[13px] rounded-md gap-[7px]',
  lg: 'h-10 px-4 text-sm rounded-md gap-2',
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, loading, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center border font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-[3px] focus-visible:ring-fg/15 disabled:cursor-not-allowed disabled:opacity-50',
        btnVariant[variant],
        btnSize[size],
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <LoaderCircle size={size === 'sm' ? 13 : 15} className="animate-spin" /> : Icon && <Icon size={size === 'sm' ? 13 : 15} strokeWidth={1.8} />}
      {children}
    </button>
  )
})

/* ---------- Inputs ---------- */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-[34px] w-full rounded-md border border-line-strong bg-canvas px-[11px] text-[13px] text-fg outline-none placeholder:text-faint focus:border-fg focus:ring-[3px] focus:ring-fg/7 disabled:text-muted',
        className,
      )}
      {...rest}
    />
  )
})
export function Label({ children, right, htmlFor }: { children: ReactNode; right?: ReactNode; htmlFor?: string }) {
  return (
    <div className="mb-1.5 flex text-xs font-medium text-fg-2">
      <label htmlFor={htmlFor}>{children}</label>
      {right && <span className="ml-auto font-normal">{right}</span>}
    </div>
  )
}
export const Hint = ({ children, tone }: { children: ReactNode; tone?: 'down' }) => (
  <div className={cn('mt-1.5 text-[11.5px]', tone === 'down' ? 'text-down' : 'text-faint')}>{children}</div>
)

/* ---------- Status ---------- */
export type Tone = 'up' | 'down' | 'warn' | 'idle' | 'info'
const pillTone: Record<Tone, string> = {
  up: 'text-up bg-up/12',
  down: 'text-down bg-down/12',
  warn: 'text-warn bg-warn/12',
  idle: 'text-muted bg-idle/16',
  info: 'text-info bg-info/12',
}
const dotBg: Record<Tone, string> = { up: 'bg-up', down: 'bg-down', warn: 'bg-warn', idle: 'bg-idle', info: 'bg-info' }
const dotRing: Record<Tone, string> = {
  up: 'ring-up/12',
  down: 'ring-down/12',
  warn: 'ring-warn/12',
  idle: 'ring-idle/16',
  info: 'ring-info/12',
}

export function Dot({ tone, halo = true, className }: { tone: Tone; halo?: boolean; className?: string }) {
  return <span className={cn('inline-block size-[7px] flex-none rounded-full', dotBg[tone], halo && `ring-[3px] ${dotRing[tone]}`, className)} />
}

export function Pill({ tone, children, dot, className }: { tone: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-1.5 rounded-sm px-2 font-mono text-[11.5px] font-medium tracking-[.02em] whitespace-nowrap',
        pillTone[tone],
        className,
      )}
    >
      {dot && <span className={cn('size-1.5 rounded-full', dotBg[tone])} />}
      {children}
    </span>
  )
}

export const statusTone: Record<MonitorStatus, Tone> = { UP: 'up', DOWN: 'down', PENDING: 'idle', PAUSED: 'idle' }
export function StatusPill({ status, extra }: { status: MonitorStatus; extra?: string }) {
  return (
    <Pill tone={statusTone[status]} dot>
      {status}
      {extra && ` · ${extra}`}
    </Pill>
  )
}

const methodColor: Record<HttpMethod, string> = {
  GET: 'text-get',
  POST: 'text-post',
  PUT: 'text-put',
  PATCH: 'text-patch',
  DELETE: 'text-delete',
  HEAD: 'text-head',
}
export function MethodBadge({ method, small }: { method: HttpMethod; small?: boolean }) {
  return (
    <span
      className={cn(
        'inline-block rounded-[4px] border border-line-strong text-center font-mono font-semibold tracking-[.04em]',
        small ? 'min-w-[46px] px-1 py-px text-[10px]' : 'min-w-[50px] px-1.5 py-0.5 text-[10.5px]',
        methodColor[method],
      )}
    >
      {method}
    </span>
  )
}

export function Url({ url, className }: { url: string; className?: string }) {
  const { host, path } = splitUrl(url)
  return (
    <span className={cn('font-mono text-[12.5px] text-fg', className)}>
      <span className="text-muted">{host}</span>
      {path}
    </span>
  )
}

/* ---------- Controls ---------- */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  mono = true,
}: {
  options: readonly T[] | { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  mono?: boolean
}) {
  const opts = (options as (T | { value: T; label: string })[]).map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
  return (
    <div className={cn('inline-flex rounded-md border border-line bg-surface p-0.5', size === 'sm' ? 'h-7' : 'h-8')} role="tablist">
      {opts.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'grid cursor-pointer place-items-center rounded-[5px] px-2.5 text-xs transition-colors',
            mono && 'font-mono',
            o.value === value ? 'bg-line-strong text-fg' : 'text-muted hover:text-fg-2',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-[18px] w-[30px] flex-none cursor-pointer rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-fg' : 'bg-line-strong',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 size-3.5 rounded-full transition-all',
          checked ? 'left-[14px] bg-canvas' : 'left-0.5 bg-muted',
        )}
      />
    </button>
  )
}

export const Kbd = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn('rounded-[4px] border border-line-strong px-[5px] font-mono text-[10.5px] whitespace-nowrap text-muted', className)}>{children}</span>
)

export const Tag = ({ children }: { children: ReactNode }) => (
  <span className="rounded-[4px] border border-line px-1.5 py-px font-mono text-[11px] text-muted">{children}</span>
)

/* ---------- Surfaces ---------- */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-lg border border-line bg-surface', className)}>{children}</div>
}
export function CardHeader({ title, sub, right, className }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-h-[52px] items-center gap-2.5 border-b border-line px-4 py-3', className)}>
      <h3 className="text-[13px] font-medium">{title}</h3>
      {sub && <span className="text-xs text-muted">{sub}</span>}
      {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
    </div>
  )
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-surface lg:grid-cols-4">{children}</div>
}
export function Stat({
  label,
  value,
  unit,
  sub,
  subTone,
  valueTone,
}: {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  sub?: ReactNode
  subTone?: 'good' | 'bad' | 'flat'
  valueTone?: 'down'
}) {
  return (
    <div className="min-w-0 border-line px-4 py-4 not-last:border-b odd:border-r sm:px-[18px] lg:border-r lg:not-last:border-b-0 lg:last:border-r-0 [&:nth-child(3)]:border-b-0">
      <div className="flex items-center gap-[7px] text-xs text-muted">{label}</div>
      <div className={cn('tabular mt-2 flex items-baseline gap-1.5 text-[26px] font-medium tracking-[-.03em]', valueTone === 'down' && 'text-down')}>
        {value}
        {unit && <small className="text-[13px] font-normal tracking-normal text-muted">{unit}</small>}
      </div>
      {sub && (
        <div className={cn('mt-1 truncate font-mono text-[11.5px]', subTone === 'good' ? 'text-up' : subTone === 'bad' ? 'text-down' : 'text-muted')}>
          {sub}
        </div>
      )}
    </div>
  )
}

export function PageHead({ title, desc, actions }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-[-.02em]">{title}</h1>
        {desc && <p className="mt-[3px] text-muted">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 sm:ml-auto">{actions}</div>}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle size={16} className={cn('animate-spin text-muted', className)} />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-line/70', className)} />
}

export function Empty({ icon: Icon, title, desc, action }: { icon?: LucideIcon; title: string; desc?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {Icon && (
        <div className="mb-3 grid size-9 place-items-center rounded-lg border border-line-strong bg-surface-2 text-muted">
          <Icon size={16} strokeWidth={1.7} />
        </div>
      )}
      <div className="font-medium">{title}</div>
      {desc && <div className="mt-1 max-w-sm text-muted">{desc}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-down/25 bg-down/5 px-4 py-3 text-[12.5px]">
      <Dot tone="down" />
      <span className="text-fg-2">{error instanceof Error ? error.message : 'Something went wrong'}</span>
      {onRetry && (
        <Button size="sm" className="ml-auto" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}
