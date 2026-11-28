import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/format'
import { Dot } from './ui'

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  desc,
  children,
  footer,
  width = 620,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  desc?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.activeElement as HTMLElement | null
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus())
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus()
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,6,7,.72)] p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        className="max-h-[calc(100vh-32px)] w-full overflow-auto rounded-xl border border-line-strong bg-surface shadow-[0_30px_80px_rgba(0,0,0,.6)]"
        style={{ maxWidth: width }}
      >
        <div className="flex items-start px-5 pt-[18px] pb-3.5">
          <div>
            <h2 className="text-base font-semibold tracking-[-.01em]">{title}</h2>
            {desc && <p className="mt-[3px] text-muted">{desc}</p>}
          </div>
          <button data-close aria-label="Close" onClick={onClose} className="ml-auto cursor-pointer text-faint hover:text-fg">
            <X size={16} />
          </button>
        </div>
        <div className="px-5 pt-1 pb-5">{children}</div>
        {footer && <div className="flex items-center gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ---------- Dropdown menu ---------- */
export function Menu({ trigger, children, align = 'right' }: { trigger: (toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      {trigger(() => setOpen((o) => !o))}
      {open && (
        <div
          role="menu"
          className={cn(
            'absolute top-[calc(100%+4px)] z-40 min-w-[180px] rounded-lg border border-line-strong bg-surface-2 p-1 shadow-[0_16px_40px_rgba(0,0,0,.5)]',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
export function MenuItem({ children, onClick, danger, icon }: { children: ReactNode; onClick: () => void; danger?: boolean; icon?: ReactNode }) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={cn(
        'flex w-full cursor-pointer items-center gap-2.5 rounded-[5px] px-2.5 py-[7px] text-left text-[13px] hover:bg-hover [&_svg]:text-muted',
        danger ? 'text-down [&_svg]:text-down' : 'text-fg-2 hover:text-fg',
      )}
    >
      {icon}
      {children}
    </button>
  )
}

/* ---------- Toasts ---------- */
interface Toast {
  id: number
  text: string
  tone: 'up' | 'down' | 'info'
}
const ToastContext = createContext<(text: string, tone?: Toast['tone']) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((text: string, tone: Toast['tone'] = 'up') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-3), { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed right-5 bottom-5 z-[60] flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="flex items-center gap-2.5 rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2.5 text-[12.5px] shadow-[0_16px_40px_rgba(0,0,0,.5)]">
            <Dot tone={t.tone} />
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

/** Confirm dialog driven by a promise: `if (await confirm({...})) …` */
export function useConfirm() {
  const [state, setState] = useState<{ title: string; desc: string; action: string; resolve: (v: boolean) => void } | null>(null)
  const confirm = (o: { title: string; desc: string; action: string }) => new Promise<boolean>((resolve) => setState({ ...o, resolve }))
  const close = (v: boolean) => {
    state?.resolve(v)
    setState(null)
  }
  const dialog = (
    <Modal
      open={!!state}
      onClose={() => close(false)}
      title={state?.title}
      desc={state?.desc}
      width={440}
      footer={
        <>
          <span className="flex-1" />
          <button className="h-8 cursor-pointer rounded-md px-3 font-medium text-fg-2 hover:bg-hover" onClick={() => close(false)}>
            Cancel
          </button>
          <button className="h-8 cursor-pointer rounded-md border border-down/40 bg-down/12 px-3 font-medium text-down hover:bg-down/20" onClick={() => close(true)}>
            {state?.action}
          </button>
        </>
      }
    >
      {null}
    </Modal>
  )
  return { confirm, dialog }
}
