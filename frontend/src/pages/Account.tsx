import { useState } from 'react'
import { useNavigate } from 'react-router'
import { LogOut, Trash2 } from 'lucide-react'
import { Content, Topbar } from '@/components/layout/AppShell'
import { Modal, useToast } from '@/components/ui/overlay'
import { Button, Card, CardHeader, Hint, Input, Label, PageHead } from '@/components/ui/ui'
import { useAuth } from '@/hooks/useAuth'
import { api, tokenStore } from '@/lib/api'
import { passwordProblem } from '@/lib/password'

export default function Account() {
  const { email, logout, clear } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwBusy, setPwBusy] = useState(false)

  const [deleting, setDeleting] = useState(false)
  const [delPassword, setDelPassword] = useState('')
  const [delConfirm, setDelConfirm] = useState('')
  const [delError, setDelError] = useState<string | null>(null)
  const [delBusy, setDelBusy] = useState(false)

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwError(null)
    const problem = passwordProblem(next)
    if (problem) return setPwError(problem)
    if (next !== confirm) return setPwError('The new passwords don’t match.')
    setPwBusy(true)
    try {
      const res = await api.changePassword(current, next)
      tokenStore.set(res.token)
      setCurrent('')
      setNext('')
      setConfirm('')
      toast('Password changed. Other devices were signed out.')
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not change password')
    } finally {
      setPwBusy(false)
    }
  }

  const deleteAccount = async () => {
    setDelError(null)
    setDelBusy(true)
    try {
      await api.deleteAccount(delPassword)
      clear()
      navigate('/', { replace: true })
    } catch (err) {
      setDelError(err instanceof Error ? err.message : 'Could not delete account')
      setDelBusy(false)
    }
  }

  return (
    <>
      <Topbar crumbs={<b>Account</b>} />
      <Content className="max-w-3xl">
        <PageHead title="Account" desc={<>Signed in as <span className="text-fg">{email}</span></>} />

        <Card>
          <CardHeader title="Change password" sub="Signs out your other devices" />
          <form onSubmit={changePassword} className="flex flex-col gap-4 p-4">
            <div>
              <Label htmlFor="cur">Current password</Label>
              <Input id="cur" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="new">New password</Label>
                <Input id="new" type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="new2">Confirm new password</Label>
                <Input id="new2" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </div>
            </div>
            {pwError ? <Hint tone="down">{pwError}</Hint> : <Hint>8+ characters with at least one letter and one number.</Hint>}
            <div>
              <Button type="submit" variant="primary" loading={pwBusy} disabled={!current || !next || !confirm}>
                Update password
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader title="Session" />
          <div className="flex flex-wrap items-center gap-4 p-4">
            <p className="text-muted">You stay signed in on this device for 30 days unless you sign out.</p>
            <Button
              icon={LogOut}
              className="ml-auto"
              onClick={async () => {
                await logout()
                navigate('/login')
              }}
            >
              Sign out
            </Button>
          </div>
        </Card>

        <Card className="border-down/25">
          <CardHeader title="Delete account" />
          <div className="flex flex-wrap items-center gap-4 p-4">
            <p className="text-muted">Permanently deletes your account, every project and monitor, and all of their history. This can’t be undone.</p>
            <Button variant="danger" icon={Trash2} className="ml-auto" onClick={() => setDeleting(true)}>
              Delete account
            </Button>
          </div>
        </Card>
      </Content>

      <Modal
        open={deleting}
        onClose={() => {
          setDeleting(false)
          setDelPassword('')
          setDelConfirm('')
          setDelError(null)
        }}
        title="Delete your account?"
        desc="Everything is deleted immediately and can’t be recovered."
        width={460}
        footer={
          <>
            <span className="flex-1" />
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={delBusy} disabled={!delPassword || delConfirm !== 'DELETE'} onClick={deleteAccount}>
              Delete account
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <Label htmlFor="delpw">Password</Label>
            <Input id="delpw" type="password" autoComplete="current-password" value={delPassword} onChange={(e) => setDelPassword(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="delconfirm">
              Type <span className="font-mono text-down">DELETE</span> to confirm
            </Label>
            <Input id="delconfirm" value={delConfirm} onChange={(e) => setDelConfirm(e.target.value)} autoComplete="off" />
          </div>
          {delError && <Hint tone="down">{delError}</Hint>}
        </div>
      </Modal>
    </>
  )
}
