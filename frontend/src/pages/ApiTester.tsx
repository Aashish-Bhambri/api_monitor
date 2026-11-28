import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, Clock, Play, Plus, Trash2 } from 'lucide-react'
import { Content, Topbar } from '@/components/layout/AppShell'
import { MonitorFormModal } from '@/components/MonitorFormModal'
import { Menu, MenuItem } from '@/components/ui/overlay'
import { Button, Card, Empty, Kbd, MethodBadge, PageHead, Pill, Spinner } from '@/components/ui/ui'
import { api } from '@/lib/api'
import { cn, ms } from '@/lib/format'
import { HTTP_METHODS, type HttpMethod, type TestUrlResult } from '@/lib/types'
import { Json } from './Logs'

interface Row {
  on: boolean
  k: string
  v: string
}
interface HistoryItem {
  method: HttpMethod
  url: string
  status: number | null
  t: number
}
const HISTORY_KEY = 'apimon.tester.history'

function RowsEditor({ rows, onChange, keyPh, valPh }: { rows: Row[]; onChange: (r: Row[]) => void; keyPh: string; valPh: string }) {
  const all = [...rows, { on: true, k: '', v: '' }]
  const update = (i: number, p: Partial<Row>) => {
    const next = all.map((r, j) => (j === i ? { ...r, ...p } : r)).filter((r, j) => j < all.length - 1 || r.k || r.v)
    onChange(next.filter((r) => r.k || r.v))
  }
  return (
    <div>
      {all.map((r, i) => {
        const blank = i === all.length - 1
        return (
          <div key={i} className="group grid grid-cols-[18px_1fr_1.4fr_20px] items-center gap-2.5 border-b border-line px-4 py-[7px] font-mono text-xs">
            {blank ? (
              <span />
            ) : (
              <button aria-label="Toggle row" onClick={() => update(i, { on: !r.on })} className={cn('grid size-3.5 cursor-pointer place-items-center rounded-[4px]', r.on ? 'bg-fg' : 'border border-line-strong')}>
                {r.on && <Check size={10} strokeWidth={3} className="text-canvas" />}
              </button>
            )}
            <input value={r.k} onChange={(e) => update(i, { k: e.target.value })} placeholder={keyPh} className={cn('bg-transparent outline-none placeholder:text-faint', !r.on && 'text-faint')} />
            <input value={r.v} onChange={(e) => update(i, { v: e.target.value })} placeholder={valPh} className={cn('bg-transparent text-muted outline-none placeholder:text-faint', !r.on && 'text-faint')} />
            {!blank && (
              <button aria-label="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="cursor-pointer text-faint opacity-0 group-hover:opacity-100 hover:text-down">
                <Trash2 size={13} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

function CodeLines({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <div className="overflow-auto py-3.5 font-mono text-xs leading-[1.7]">
      {lines.map((l, i) => (
        <div key={i} className="flex whitespace-pre">
          <span className="w-[38px] flex-none pr-4 text-right text-faint select-none">{i + 1}</span>
          <span className="pr-4 text-fg-2">{l}</span>
        </div>
      ))}
    </div>
  )
}

export default function ApiTester() {
  const [method, setMethod] = useState<HttpMethod>('GET')
  const [url, setUrl] = useState('')
  const [reqTab, setReqTab] = useState<'params' | 'headers' | 'body'>('headers')
  const [resTab, setResTab] = useState<'body' | 'headers'>('body')
  const [headers, setHeaders] = useState<Row[]>([{ on: true, k: 'Accept', v: 'application/json' }])
  const [body, setBody] = useState('')
  const [res, setRes] = useState<TestUrlResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    } catch {
      return []
    }
  })

  const fullUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : url.trim() ? `https://${url.trim()}` : ''
  const params: Row[] = useMemo(() => {
    try {
      return [...new URL(fullUrl).searchParams.entries()].map(([k, v]) => ({ on: true, k, v }))
    } catch {
      return []
    }
  }, [fullUrl])
  const setParams = (rows: Row[]) => {
    try {
      const u = new URL(fullUrl)
      u.search = ''
      rows.filter((r) => r.on && r.k).forEach((r) => u.searchParams.append(r.k, r.v))
      setUrl(u.toString())
    } catch {
      /* ignore until URL is valid */
    }
  }

  const send = async () => {
    if (!fullUrl) return
    setBusy(true)
    setErr(null)
    try {
      const r = await api.testUrl({
        url: fullUrl,
        method,
        headers: Object.fromEntries(headers.filter((h) => h.on && h.k).map((h) => [h.k, h.v])),
        body: method === 'GET' || method === 'HEAD' ? undefined : body || undefined,
      })
      setRes(r)
      const next = [{ method, url: fullUrl, status: r.statusCode, t: Date.now() }, ...history.filter((h) => !(h.url === fullUrl && h.method === method))].slice(0, 10)
      setHistory(next)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') send()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const pretty = useMemo(() => {
    if (!res?.body) return ''
    try {
      return JSON.stringify(JSON.parse(res.body), null, 2)
    } catch {
      return res.body
    }
  }, [res])
  const isJson = pretty !== res?.body || /^\s*[[{]/.test(res?.body ?? '')

  return (
    <>
      <Topbar crumbs={<b>API tester</b>} />
      <Content>
        <PageHead
          title="API tester"
          desc="Send a one-off request from the monitoring server. Nothing is saved until you turn it into a monitor."
          actions={
            <Menu
              trigger={(t) => (
                <Button icon={Clock} onClick={t}>
                  History
                </Button>
              )}
            >
              {(close) =>
                history.length === 0 ? (
                  <div className="px-3 py-3 text-muted">No requests yet</div>
                ) : (
                  history.map((h) => (
                    <MenuItem
                      key={h.t}
                      onClick={() => {
                        setMethod(h.method)
                        setUrl(h.url)
                        close()
                      }}
                    >
                      <MethodBadge method={h.method} small />
                      <span className="max-w-[260px] truncate font-mono text-xs">{h.url.replace(/^https?:\/\//, '')}</span>
                      <span className={cn('ml-auto font-mono text-[11px]', h.status && h.status < 400 ? 'text-up' : 'text-down')}>{h.status ?? 'ERR'}</span>
                    </MenuItem>
                  ))
                )
              }
            </Menu>
          }
        />
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
          className="grid h-11 grid-cols-[92px_minmax(0,1fr)_auto] overflow-hidden sm:grid-cols-[110px_minmax(0,1fr)_auto] rounded-[9px] border border-line-strong bg-canvas focus-within:border-fg"
        >
          <div className="relative border-r border-line-strong">
            <select aria-label="HTTP method" value={method} onChange={(e) => setMethod(e.target.value as HttpMethod)} className={cn('h-full w-full cursor-pointer appearance-none bg-transparent pl-3 font-mono text-[12.5px] font-semibold outline-none', `text-${method.toLowerCase()}`)}>
              {HTTP_METHODS.map((m) => (
                <option key={m} value={m} className="bg-surface-2 text-fg">
                  {m}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-faint" />
          </div>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.example.com/v1/health" className="px-3.5 font-mono text-[13.5px] text-fg outline-none placeholder:text-faint" spellCheck={false} />
          <Button type="submit" variant="primary" icon={Play} loading={busy} disabled={!url.trim()} className="m-[5px] h-auto">
            Send <Kbd className="hidden border-black/20 text-[#444] sm:inline">Ctrl ↵</Kbd>
          </Button>
        </form>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="flex gap-[18px] border-b border-line px-4">
              {(
                [
                  ['params', 'Params', params.length],
                  ['headers', 'Headers', headers.filter((h) => h.on).length],
                  ['body', 'Body', method === 'GET' || method === 'HEAD' ? 'n/a' : 'json'],
                ] as const
              ).map(([k, l, n]) => (
                <button key={k} onClick={() => setReqTab(k)} className={cn('cursor-pointer py-[11px] text-[12.5px]', reqTab === k ? 'text-fg shadow-[inset_0_-1.5px_0_var(--color-fg)]' : 'text-muted hover:text-fg-2')}>
                  {l}
                  <b className="ml-[3px] font-mono text-[11px] font-normal text-faint">{n}</b>
                </button>
              ))}
            </div>
            {reqTab === 'params' && <RowsEditor rows={params} onChange={setParams} keyPh="Parameter" valPh="Value" />}
            {reqTab === 'headers' && <RowsEditor rows={headers} onChange={setHeaders} keyPh="Header" valPh="Value" />}
            {reqTab === 'body' &&
              (method === 'GET' || method === 'HEAD' ? (
                <Empty title={`${method} requests have no body`} desc="Switch to POST, PUT, PATCH or DELETE to send one." />
              ) : (
                <div className="p-4">
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    spellCheck={false}
                    placeholder={'{\n  "key": "value"\n}'}
                    className="h-[220px] w-full resize-y rounded-[7px] border border-line bg-canvas p-3 font-mono text-xs leading-[1.7] text-fg-2 outline-none placeholder:text-faint focus:border-line-strong"
                  />
                  <div className="mt-1.5 text-[11.5px] text-faint">Remember to add a Content-Type header for JSON bodies.</div>
                </div>
              ))}
          </Card>

          <Card className="overflow-hidden">
            {busy ? (
              <div className="grid h-60 place-items-center">
                <Spinner />
              </div>
            ) : err ? (
              <div className="p-4 text-down">{err}</div>
            ) : !res ? (
              <Empty icon={Play} title="Send a request" desc="The response status, timing, headers and body will appear here." />
            ) : (
              <>
                <div className="flex min-h-[52px] items-center gap-2.5 border-b border-line px-4">
                  <Pill tone={res.ok ? 'up' : 'down'}>{res.statusCode ? `${res.statusCode} ${res.statusText}`.trim() : 'FAILED'}</Pill>
                  <span className="font-mono text-xs">{ms(res.responseTime)}</span>
                  <span className="font-mono text-xs text-muted">· {res.size >= 1024 ? `${(res.size / 1024).toFixed(1)} KB` : `${res.size} B`}</span>
                  <Button size="sm" icon={Plus} className="ml-auto" onClick={() => setSaving(true)}>
                    Save as monitor
                  </Button>
                </div>
                {res.error ? (
                  <div className="p-4 font-mono text-xs text-down">{res.error}</div>
                ) : (
                  <>
                    <div className="flex gap-[18px] border-b border-line px-4">
                      {(
                        [
                          ['body', 'Body'],
                          ['headers', `Headers`],
                        ] as const
                      ).map(([k, l]) => (
                        <button key={k} onClick={() => setResTab(k)} className={cn('cursor-pointer py-[11px] text-[12.5px]', resTab === k ? 'text-fg shadow-[inset_0_-1.5px_0_var(--color-fg)]' : 'text-muted hover:text-fg-2')}>
                          {l}
                          {k === 'headers' && <b className="ml-[3px] font-mono text-[11px] font-normal text-faint">{Object.keys(res.headers).length}</b>}
                        </button>
                      ))}
                    </div>
                    <div className="max-h-[520px] overflow-auto">
                      {resTab === 'body' ? (
                        !res.body ? (
                          <div className="p-4 text-muted">Empty body</div>
                        ) : isJson ? (
                          <div className="p-3">
                            <Json value={pretty} />
                          </div>
                        ) : (
                          <CodeLines text={res.body} />
                        )
                      ) : (
                        <table className="tbl compact">
                          <tbody>
                            {Object.entries(res.headers).map(([k, v]) => (
                              <tr key={k}>
                                <td className="font-mono text-xs">{k}</td>
                                <td className="max-w-0 w-full truncate font-mono text-xs text-muted">{String(v)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {res.truncated && <div className="px-4 py-2 text-[11.5px] text-faint">Body truncated to 100,000 characters.</div>}
                    </div>
                  </>
                )}
              </>
            )}
          </Card>
        </div>
      </Content>
      <MonitorFormModal open={saving} onClose={() => setSaving(false)} initial={{ url: fullUrl, method }} />
    </>
  )
}
