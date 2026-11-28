import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronDown, ChevronRight, Hash, Mail, Plus, Trash2, Zap } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, intervalLabel, ms, num } from '@/lib/format'
import { HTTP_METHODS, type HttpMethod, type Monitor, type TestUrlResult } from '@/lib/types'
import { useAlertChannels, useMonitorActions } from '@/hooks/queries'
import { useProject } from '@/hooks/useProject'
import { Button, Hint, Input, Label, Pill, Tag } from '@/components/ui/ui'
import { Modal, useToast } from '@/components/ui/overlay'

const INTERVALS = [30, 60, 120, 300, 600, 1800]
const EXPECTED_RE = /^\s*(([1-5]xx|\d{3}(\s*-\s*\d{3})?)\s*,?\s*)+$/i

function normalizeUrl(raw: string) {
  const v = raw.trim()
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

type HeaderRow = { k: string; v: string }
const toRows = (h: Record<string, string> | null | undefined): HeaderRow[] => Object.entries(h ?? {}).map(([k, v]) => ({ k, v }))
const toHeaders = (rows: HeaderRow[]) => {
  const out: Record<string, string> = {}
  rows.forEach((r) => r.k.trim() && (out[r.k.trim()] = r.v))
  return out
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
  initial?: { url?: string; method?: HttpMethod; headers?: Record<string, string>; body?: string }
}) {
  const { projects, project } = useProject()
  const [method, setMethod] = useState<HttpMethod>('GET')
  const [url, setUrl] = useState('')
  const [interval, setInterval] = useState(60)
  const [projectId, setProjectId] = useState('')
  const [timeout, setTimeoutMs] = useState('10000')
  const [expected, setExpected] = useState('')
  const [headers, setHeaders] = useState<HeaderRow[]>([])
  const [body, setBody] = useState('')
  const [advanced, setAdvanced] = useState(false)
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
    setTimeoutMs(String(monitor?.timeout ?? 10000))
    setExpected(monitor?.expectedStatus ?? '')
    setHeaders(toRows(monitor?.headers ?? initial?.headers))
    setBody(monitor?.body ?? initial?.body ?? '')
    setAdvanced(!!(monitor?.expectedStatus || monitor?.headers || monitor?.body || (monitor && monitor.timeout !== 10000) || initial?.headers || initial?.body))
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
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const timeoutNum = Number(timeout)

  /** Client-side checks that mirror the server's validation. */
  const problem = (): string | null => {
    if (!validUrl) return 'Enter a valid URL, e.g. api.example.com/health'
    if (!Number.isInteger(timeoutNum) || timeoutNum < 1000 || timeoutNum > 30000) return 'Timeout must be between 1,000 and 30,000 ms'
    if (expected.trim() && !EXPECTED_RE.test(expected)) return 'Expected status must look like 200, 200-299, 2xx or 200,204'
    if (headers.some((h) => h.k.trim() && !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(h.k.trim()))) return 'Header names can only contain letters, numbers and - _ .'
    return null
  }

  const settings = () => ({
    url: fullUrl,
    method,
    interval,
    timeout: timeoutNum,
    expectedStatus: expected.trim() ? expected.replace(/\s+/g, '') : null,
    headers: Object.keys(toHeaders(headers)).length ? toHeaders(headers) : null,
    body: hasBody && body ? body : null,
  })

  const runTest = async () => {
    const p = problem()
    if (p) return setError(p)
    setError(null)
    setTesting(true)
    try {
      const s = settings()
      setTest(
        await api.testUrl({
          url: s.url,
          method,
          timeout: s.timeout,
          ...(s.headers && { headers: s.headers }),
          ...(s.body && { body: s.body }),
          ...(s.expectedStatus && { expectedStatus: s.expectedStatus }),
        }),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Test failed')
    } finally {
      setTesting(false)
    }
  }

  const submit = async () => {
    const p = problem()
    if (p) return setError(p)
    if (!projectId) return setError('Choose a project')
    setError(null)
    try {
      if (monitor) {
        await update.mutateAsync({ id: monitor.id, ...settings() })
        toast('Monitor updated')
        onClose()
      } else {
        const res = await create.mutateAsync({ projectId, ...settings() })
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
            <span className="hidden sm:inline">Send test request</span>
            <span className="sm:hidden">Test</span>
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
          <div className="grid h-10 grid-cols-[96px_1fr] overflow-hidden rounded-lg border border-line-strong bg-canvas focus-within:border-fg sm:grid-cols-[104px_1fr]">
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
            <div className="flex min-w-0 items-center px-3 font-mono text-[13px]">
              <span className="text-muted">https://</span>
              <input
                id="mon-url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value.replace(/^https?:\/\//i, ''))
                  setTest(null)
                }}
                placeholder="api.example.com/health"
                className="w-full min-w-0 bg-transparent text-fg outline-none placeholder:text-faint"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>
          <Hint>Public http(s) endpoints only — private and internal addresses are blocked.</Hint>
        </div>

        {test && (
          <div className={cn('grid grid-cols-[auto_1fr] items-center gap-3 rounded-lg border px-3.5 py-3', test.ok ? 'border-up/25 bg-up/5' : 'border-down/25 bg-down/5')}>
            <Pill tone={test.ok ? 'up' : 'down'}>{test.statusCode ? `${test.statusCode} ${test.statusText}`.trim() : 'FAILED'}</Pill>
            <div className="truncate font-mono text-xs text-fg-2">
              {test.error ? (
                test.error
              ) : (
                <>
                  Test request {test.ok ? 'succeeded' : 'did not match the expected status'} · <span className="text-fg">{ms(test.responseTime)}</span> ·{' '}
                  {test.size >= 1024 ? `${(test.size / 1024).toFixed(1)} KB` : `${test.size} B`} {String(test.headers['content-type'] ?? '').split(';')[0]}
                </>
              )}
            </div>
          </div>
        )}

        <div>
          <Label>Check interval</Label>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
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

        <div className="grid gap-3.5 sm:grid-cols-2">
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
            <Label htmlFor="mon-timeout">Timeout</Label>
            <div className="relative">
              <Input id="mon-timeout" inputMode="numeric" value={timeout} onChange={(e) => setTimeoutMs(e.target.value.replace(/[^\d]/g, ''))} className="pr-10 font-mono" />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-[11.5px] text-faint">ms</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-line">
          <button type="button" onClick={() => setAdvanced((a) => !a)} className="flex w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-left text-xs font-medium text-fg-2 hover:text-fg" aria-expanded={advanced}>
            {advanced ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            Advanced: expected status, headers{hasBody ? ', body' : ''}
            {(expected || headers.length > 0 || (hasBody && body)) && !advanced && <span className="ml-auto font-mono text-[11px] text-muted">configured</span>}
          </button>
          {advanced && (
            <div className="flex flex-col gap-4 border-t border-line p-3">
              <div>
                <Label htmlFor="mon-expected">Expected status</Label>
                <Input id="mon-expected" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="200–399 (default)" className="font-mono" />
                <Hint>Examples: 200 · 200,204 · 200-299 · 2xx,301</Hint>
              </div>
              <div>
                <Label
                  right={
                    <button type="button" onClick={() => setHeaders((h) => [...h, { k: '', v: '' }])} className="flex cursor-pointer items-center gap-1 text-muted hover:text-fg">
                      <Plus size={12} /> Add header
                    </button>
                  }
                >
                  Headers
                </Label>
                {headers.length === 0 ? (
                  <div className="rounded-md border border-dashed border-line-strong px-3 py-2 text-xs text-faint">No custom headers. Values are stored with the monitor but never written to logs.</div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {headers.map((h, i) => (
                      <div key={i} className="grid grid-cols-[1fr_1.4fr_28px] gap-1.5">
                        <Input aria-label="Header name" value={h.k} onChange={(e) => setHeaders((rows) => rows.map((r, j) => (j === i ? { ...r, k: e.target.value } : r)))} placeholder="Authorization" className="font-mono text-xs" />
                        <Input aria-label="Header value" value={h.v} onChange={(e) => setHeaders((rows) => rows.map((r, j) => (j === i ? { ...r, v: e.target.value } : r)))} placeholder="Bearer …" className="font-mono text-xs" />
                        <button type="button" aria-label="Remove header" onClick={() => setHeaders((rows) => rows.filter((_, j) => j !== i))} className="grid cursor-pointer place-items-center rounded-md text-faint hover:bg-hover hover:text-down">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {hasBody && (
                <div>
                  <Label htmlFor="mon-body">Request body</Label>
                  <textarea
                    id="mon-body"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    spellCheck={false}
                    placeholder={'{"ping": true}'}
                    className="h-24 w-full resize-y rounded-md border border-line-strong bg-canvas p-2.5 font-mono text-xs text-fg-2 outline-none placeholder:text-faint focus:border-fg"
                  />
                  <Hint>Add a Content-Type header for JSON bodies.</Hint>
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <Label right={<Link to="/app/alerts" onClick={onClose} className="text-muted hover:text-fg">Manage</Link>}>Notify</Label>
          {channels.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-[12.5px] text-muted">No alert channels on this project yet.</div>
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
