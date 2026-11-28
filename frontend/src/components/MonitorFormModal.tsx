import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronDown, Hash, Mail, Zap } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, intervalLabel, ms, num } from '@/lib/format'
import { HTTP_METHODS, type HttpMethod, type Monitor, type TestUrlResult } from '@/lib/types'
import { useAlertChannels, useMonitorActions } from '@/hooks/queries'
import { useProject } from '@/hooks/useProject'
import { Button, Hint, Label, Pill, Tag } from '@/components/ui/ui'
import { Modal, useToast } from '@/components/ui/overlay'

const INTERVALS = [30, 60, 120, 300, 600, 1800]

function normalizeUrl(raw: string) {
  const v = raw.trim()
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

export function MonitorFormModal({
  open,
  onClose,
  monitor,
  initial,
}: {
  open: boolean
  onClose: () => void
  monitor?: Monitor // edit mode when set
  initial?: { url?: string; method?: HttpMethod }
}) {
  const { projects, project } = useProject()
  const [method, setMethod] = useState<HttpMethod>('GET')
  const [url, setUrl] = useState('')
  const [interval, setInterval] = useState(60)
  const [projectId, setProjectId] = useState('')
  const [test, setTest] = useState<TestUrlResult | null>(null)
  const [testing, setTesting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { create, update } = useMonitorActions()
  const { data: channels = [] } = useAlertChannels(projectId || undefined)
  const toast = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    setMethod(monitor?.method ?? initial?.method ?? 'GET')
    setUrl((monitor?.url ?? initial?.url ?? '').replace(/^https:\/\//, ''))
    setInterval(monitor?.interval ?? 60)
    setProjectId(monitor?.projectId ?? project?.id ?? '')
    setTest(null)
    setError(null)
  }, [open, monitor, initial, project])

  const fullUrl = normalizeUrl(url)
  const validUrl = (() => {
    try {
      const u = new URL(fullUrl)
      return u.hostname.includes('.') || u.hostname === 'localhost'
    } catch {
      return false
    }
  })()

  const runTest = async () => {
    if (!validUrl) return setError('Enter a valid URL, e.g. api.example.com/health')
    setError(null)
    setTesting(true)
    try {
      setTest(await api.testUrl({ url: fullUrl, method }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Test failed')
    } finally {
      setTesting(false)
    }
  }

  const submit = async () => {
    if (!validUrl) return setError('Enter a valid URL, e.g. api.example.com/health')
    if (!projectId) return setError('Choose a project')
    setError(null)
    try {
      if (monitor) {
        await update.mutateAsync({ id: monitor.id, url: fullUrl, method, interval })
        toast('Monitor updated')
        onClose()
      } else {
        const res = await create.mutateAsync({ projectId, url: fullUrl, method, interval })
        toast('Monitor created — first check is on its way')
        onClose()
        navigate(`/app/monitors/${res.monitor.id}`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save monitor')
    }
  }

  const perDay = Math.round(86400 / interval)
  const saving = create.isPending || update.isPending

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={monitor ? 'Edit monitor' : 'New monitor'}
      desc={monitor ? 'Changes apply from the next scheduled check.' : "We'll send a request on every interval and open an incident when it fails."}
      footer={
        <>
          <Button icon={Zap} onClick={runTest} loading={testing} disabled={!url.trim()}>
            Send test request
          </Button>
          <span className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={saving}>
            {monitor ? 'Save changes' : 'Create monitor'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-[18px]"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div>
          <Label htmlFor="mon-url">Endpoint</Label>
          <div className="grid h-10 grid-cols-[104px_1fr] overflow-hidden rounded-lg border border-line-strong bg-canvas focus-within:border-fg">
            <div className="relative border-r border-line-strong">
              <select
                aria-label="HTTP method"
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value as HttpMethod)
                  setTest(null)
                }}
                className={cn('h-full w-full cursor-pointer appearance-none bg-transparent pl-3 font-mono text-xs font-semibold outline-none', `text-${method.toLowerCase()}`)}
              >
                {HTTP_METHODS.map((m) => (
                  <option key={m} value={m} className="bg-surface-2 text-fg">
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-faint" />
            </div>
            <div className="flex items-center px-3 font-mono text-[13px]">
              <span className="text-muted">https://</span>
              <input
                id="mon-url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value.replace(/^https?:\/\//i, ''))
                  setTest(null)
                }}
                placeholder="api.example.com/health"
                className="w-full bg-transparent text-fg outline-none placeholder:text-faint"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>
          <Hint>GET · POST · PUT · PATCH · DELETE · HEAD are supported. Query strings are kept as-is.</Hint>
        </div>

        {test && (
          <div
            className={cn(
              'grid grid-cols-[auto_1fr] items-center gap-3 rounded-lg border px-3.5 py-3',
              test.ok ? 'border-up/25 bg-up/5' : 'border-down/25 bg-down/5',
            )}
          >
            <Pill tone={test.ok ? 'up' : 'down'}>{test.statusCode ? `${test.statusCode} ${test.statusText}`.trim() : 'FAILED'}</Pill>
            <div className="truncate font-mono text-xs text-fg-2">
              {test.error ? (
                test.error
              ) : (
                <>
                  Test request {test.ok ? 'succeeded' : 'returned an error'} · <span className="text-fg">{ms(test.responseTime)}</span> ·{' '}
                  {test.size >= 1024 ? `${(test.size / 1024).toFixed(1)} KB` : `${test.size} B`} {String(test.headers['content-type'] ?? '').split(';')[0]}
                </>
              )}
            </div>
          </div>
        )}

        <div>
          <Label>Check interval</Label>
          <div className="grid grid-cols-6 gap-1.5">
            {INTERVALS.map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setInterval(s)}
                className={cn(
                  'grid h-[34px] cursor-pointer place-items-center rounded-[7px] border font-mono text-xs transition-colors',
                  interval === s ? 'border-fg bg-hover text-fg ring-[3px] ring-fg/6' : 'border-line-strong text-fg-2 hover:border-muted',
                )}
              >
                {intervalLabel(s)}
              </button>
            ))}
          </div>
          <Hint>~{num(perDay)} checks per day</Hint>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <Label htmlFor="mon-project">Project</Label>
            <div className="relative">
              <select
                id="mon-project"
                value={projectId}
                disabled={!!monitor}
                onChange={(e) => setProjectId(e.target.value)}
                className="h-[34px] w-full cursor-pointer appearance-none rounded-md border border-line-strong bg-canvas px-[11px] text-[13px] outline-none focus:border-fg disabled:cursor-default disabled:text-muted"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-surface-2">
                    {p.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-faint" />
            </div>
          </div>
          <div>
            <Label>Timeout</Label>
            <div className="flex h-[34px] items-center justify-between rounded-md border border-line-strong bg-canvas px-[11px] text-muted" title="Set by the server for every check">
              <span className="font-mono">10,000</span>
              <span className="font-mono text-[11.5px] text-faint">ms</span>
            </div>
          </div>
        </div>

        <div>
          <Label right={<Link to="/app/alerts" onClick={onClose} className="text-muted hover:text-fg">Manage</Link>}>Notify</Label>
          {channels.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-[12.5px] text-muted">
              No alert channels on this project yet.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {channels.map((c) => (
                <div key={c.id} className={cn('flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5', !c.enabled && 'opacity-55')}>
                  {c.type === 'SLACK' ? <Hash size={15} className="text-muted" /> : <Mail size={15} className="text-muted" />}
                  <span className="truncate">{c.type === 'SLACK' ? 'Slack webhook' : c.destination}</span>
                  <Tag>{c.type === 'SLACK' ? 'Slack' : 'Email'}</Tag>
                  <span className="ml-auto font-mono text-[11px] text-faint">{c.enabled ? 'on' : 'off'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {error && <Hint tone="down">{error}</Hint>}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
