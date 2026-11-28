import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Bell, Hash, Mail, Plus, Trash2 } from 'lucide-react'
import { Content, Sep, Topbar } from '@/components/layout/AppShell'
import { Modal, useConfirm, useToast } from '@/components/ui/overlay'
import { Button, Card, CardHeader, Empty, ErrorNote, Hint, Input, Label, PageHead, Pill, Skeleton, Tag, Toggle } from '@/components/ui/ui'
import { useAlertChannels, useChannelActions } from '@/hooks/queries'
import { useProject } from '@/hooks/useProject'
import { cn, dateShort } from '@/lib/format'
import type { AlertChannel, AlertChannelType, AlertPreferences } from '@/lib/types'

const prefs = (c: AlertChannel): Required<AlertPreferences> => ({
  onDown: c.preferences?.onDown ?? true,
  onRecovery: c.preferences?.onRecovery ?? true,
  onSlow: c.preferences?.onSlow ?? false,
  alertAfter: c.preferences?.alertAfter ?? 1,
})

const maskWebhook = (url: string) => {
  const m = url.match(/^https:\/\/hooks\.slack\.com\/services\/([^/]+)\/([^/]+)\//)
  return m ? `hooks.slack.com/services/${m[1].slice(0, 3)}…/${m[2].slice(0, 3)}…/••••••••` : url.replace(/^https:\/\//, '').slice(0, 40)
}

export default function AlertChannelsPage() {
  const { project } = useProject()
  const pid = project?.id ?? ''
  const { data: channels = [], isLoading, error, refetch } = useAlertChannels(pid)
  const actions = useChannelActions(pid)
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState<AlertChannelType | null>(null)
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const selected = channels.find((c) => c.id === params.get('id')) ?? channels[0]

  const patch = async (c: AlertChannel, d: { enabled?: boolean; preferences?: AlertPreferences }) => {
    try {
      await actions.update.mutateAsync({ id: c.id, ...d })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Update failed', 'down')
    }
  }

  return (
    <>
      <Topbar crumbs={<><span>{project?.name}</span><Sep /><b>Alert channels</b></>} />
      <Content>
        <PageHead
          title="Alert channels"
          desc={<>Where incidents for <span className="text-fg">{project?.name}</span> are sent. Applies to every monitor in this project.</>}
          actions={
            <>
              <Button icon={Mail} onClick={() => setAdding('EMAIL')}>Add email</Button>
              <Button variant="primary" icon={Hash} onClick={() => setAdding('SLACK')}>Connect Slack</Button>
            </>
          }
        />
        {error && <ErrorNote error={error} onRetry={refetch} />}
        {isLoading ? (
          <Skeleton className="h-64" />
        ) : channels.length === 0 ? (
          <Card>
            <Empty
              icon={Bell}
              title="No alert channels yet"
              desc="Add an email address or a Slack incoming webhook to get notified when a monitor goes down."
              action={<div className="flex gap-2"><Button icon={Mail} onClick={() => setAdding('EMAIL')}>Add email</Button><Button variant="primary" icon={Hash} onClick={() => setAdding('SLACK')}>Connect Slack</Button></div>}
            />
          </Card>
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
            <Card>
              {channels.map((c) => {
                const p = prefs(c)
                const Icon = c.type === 'SLACK' ? Hash : Mail
                return (
                  <div
                    key={c.id}
                    onClick={() => setParams({ id: c.id })}
                    className={cn(
                      'grid cursor-pointer grid-cols-[36px_1fr_auto] items-center gap-3.5 border-b border-line p-4 hover:bg-hover/40 sm:grid-cols-[36px_1fr_auto_auto]',
                      selected?.id === c.id && 'bg-hover/60',
                      !c.enabled && 'opacity-60',
                    )}
                  >
                    <div className="grid size-9 place-items-center rounded-lg border border-line-strong bg-surface-2 text-fg-2"><Icon size={16} strokeWidth={1.7} /></div>
                    <div className="min-w-0">
                      <div className="truncate font-medium">{c.type === 'SLACK' ? 'Slack webhook' : c.destination}</div>
                      <div className="mt-[3px] truncate font-mono text-[11.5px] text-muted">
                        {c.type === 'SLACK' ? maskWebhook(c.destination) : `Email · added ${dateShort(c.createdAt)}`}
                        {!c.enabled && ' · disabled'}
                      </div>
                    </div>
                    <div className="hidden gap-1.5 sm:flex">
                      {p.onDown && <Pill tone="down">DOWN</Pill>}
                      {p.onRecovery && <Pill tone="up">RECOVERY</Pill>}
                      {p.onSlow && <Pill tone="warn">SLOW</Pill>}
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Toggle checked={c.enabled} label={`Enable ${c.destination}`} onChange={(v) => patch(c, { enabled: v })} />
                    </div>
                  </div>
                )
              })}
              <button onClick={() => setAdding('EMAIL')} className="grid w-full cursor-pointer grid-cols-[36px_1fr] items-center gap-3.5 border-t border-dashed border-line-strong p-4 text-left hover:bg-hover/40">
                <div className="grid size-9 place-items-center rounded-lg border border-dashed border-line-strong text-faint"><Plus size={16} /></div>
                <div>
                  <div className="font-medium text-muted">Add a channel</div>
                  <div className="mt-[3px] font-mono text-[11.5px] text-muted">Email address or Slack incoming webhook</div>
                </div>
              </button>
            </Card>

            {selected && (
              <Card>
                <CardHeader
                  title={<span className="truncate">{selected.type === 'SLACK' ? 'Slack webhook' : selected.destination}</span>}
                  right={
                    <>
                      <Tag>{selected.type === 'SLACK' ? 'Slack' : 'Email'}</Tag>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Delete channel"
                        onClick={async () => {
                          if (await confirm({ title: 'Remove alert channel?', desc: `${selected.destination} will stop receiving alerts for this project.`, action: 'Remove' })) {
                            await actions.remove.mutateAsync(selected.id)
                            setParams({})
                            toast('Channel removed')
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </>
                  }
                />
                <div className="px-4 pt-1 pb-4">
                  {(
                    [
                      ['onDown', 'Monitor goes down', 'First failed check opens an incident'],
                      ['onRecovery', 'Monitor recovers', 'Includes total downtime'],
                      ['onSlow', 'Slow responses', 'Response time above 1,000ms'],
                    ] as const
                  ).map(([k, t, s]) => (
                    <div key={k} className="flex items-center gap-3 border-b border-line py-3">
                      <div className="flex-1">
                        <div className="text-[13px]">{t}</div>
                        <div className="mt-0.5 text-xs text-muted">{s}</div>
                      </div>
                      <Toggle checked={prefs(selected)[k]} label={t} onChange={(v) => patch(selected, { preferences: { ...prefs(selected), [k]: v } })} />
                    </div>
                  ))}
                  <div className="py-3">
                    <div className="mb-2 text-[13px]">Alert after</div>
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 5].map((n) => (
                        <button
                          key={n}
                          onClick={() => patch(selected, { preferences: { ...prefs(selected), alertAfter: n } })}
                          className={cn(
                            'grid h-7 cursor-pointer place-items-center rounded-md border px-2.5 font-mono text-xs',
                            prefs(selected).alertAfter === n ? 'border-fg text-fg' : 'border-line-strong text-muted hover:text-fg-2',
                          )}
                        >
                          {n === 1 ? '1 failure' : n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2 mb-1.5 text-xs font-medium text-fg-2">Preview</div>
                  <div className="grid grid-cols-[4px_1fr] gap-3 rounded-lg border border-line bg-canvas p-3">
                    <div className="rounded-[2px] bg-down" />
                    <div className="text-[12.5px]">
                      <b className="font-semibold">🔴 GET /v1/orders is DOWN</b>
                      <div className="mt-1 font-mono text-[11.5px] text-muted">api.example.com · HTTP 503 · 14:41 UTC</div>
                      <div className="mt-2 text-xs text-info">View incident →</div>
                    </div>
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}
      </Content>
      <AddChannelModal type={adding} onClose={() => setAdding(null)} onSubmit={async (type, destination) => {
        const c = await actions.create.mutateAsync({ type, destination })
        setParams({ id: c.id })
        toast('Channel added')
      }} onType={setAdding} />
      {dialog}
    </>
  )
}

function AddChannelModal({ type, onClose, onSubmit, onType }: { type: AlertChannelType | null; onClose: () => void; onSubmit: (t: AlertChannelType, d: string) => Promise<void>; onType: (t: AlertChannelType) => void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setError(null)
    setBusy(true)
    try {
      await onSubmit(type!, value.trim())
      setValue('')
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add channel')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={!!type}
      onClose={onClose}
      width={480}
      title={type === 'SLACK' ? 'Connect Slack' : 'Add email'}
      desc={type === 'SLACK' ? 'Paste an incoming webhook URL from your Slack app settings.' : 'Alerts for this project will be sent to this address.'}
      footer={
        <>
          <span className="flex-1" />
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!value.trim()} onClick={submit}>Add channel</Button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); submit() }} className="flex flex-col gap-4">
        <div className="flex gap-1.5">
          {(['EMAIL', 'SLACK'] as const).map((t) => (
            <button type="button" key={t} onClick={() => { onType(t); setError(null) }} className={cn('flex h-8 cursor-pointer items-center gap-2 rounded-md border px-3 text-[13px]', type === t ? 'border-fg bg-hover' : 'border-line-strong text-muted')}>
              {t === 'SLACK' ? <Hash size={14} /> : <Mail size={14} />}
              {t === 'SLACK' ? 'Slack' : 'Email'}
            </button>
          ))}
        </div>
        <div>
          <Label htmlFor="dest">{type === 'SLACK' ? 'Webhook URL' : 'Email address'}</Label>
          <Input id="dest" value={value} onChange={(e) => setValue(e.target.value)} type={type === 'SLACK' ? 'url' : 'email'} placeholder={type === 'SLACK' ? 'https://hooks.slack.com/services/T…/B…/…' : 'oncall@company.com'} className="font-mono text-xs" />
          {error && <Hint tone="down">{error}</Hint>}
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
