import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button, Dot, Hint, Input, Label } from '@/components/ui/ui'
import { useToast } from '@/components/ui/overlay'
import { api } from '@/lib/api'
import { passwordProblem } from '@/lib/password'
import { AuthLayout } from './Auth'

function Alert({ tone, children }: { tone: 'up' | 'down'; children: React.ReactNode }) {
  return (
    <div
      role={tone === 'down' ? 'alert' : 'status'}
      className={`mt-4 flex items-start gap-2.5 rounded-md border px-3 py-2 text-[12.5px] text-fg-2 ${tone === 'down' ? 'border-down/25 bg-down/5' : 'border-up/25 bg-up/5'}`}
    >
      <Dot tone={tone} halo={false} className="mt-1.5" />
      <span>{children}</span>
    </div>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      setDone((await api.forgotPassword(email.trim())).message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="m-auto w-full max-w-[360px] py-10">
        <h1 className="text-2xl font-semibold tracking-[-.025em]">Reset your password</h1>
        <p className="mt-1.5 text-muted">Enter your account email and we’ll send you a link to choose a new password.</p>
        <div className="mt-[18px]">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" placeholder="you@company.com" disabled={!!done} />
        </div>
        {error && <Alert tone="down">{error}</Alert>}
        {done && <Alert tone="up">{done} The link is valid for one hour.</Alert>}
        <Button type="submit" variant="primary" size="lg" className="mt-[22px] w-full" loading={busy} disabled={!!done}>
          Send reset link
        </Button>
        <p className="mt-[22px] text-center text-[12.5px] text-muted">
          Remembered it?{' '}
          <Link to="/login" className="text-fg underline underline-offset-[3px]">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}

export function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const toast = useToast()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const problem = passwordProblem(password)
    if (problem) return setError(problem)
    if (password !== confirm) return setError('The two passwords don’t match.')
    setBusy(true)
    try {
      await api.resetPassword(token, password)
      toast('Password updated — sign in with your new password')
      navigate('/login', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="m-auto w-full max-w-[360px] py-10">
        <h1 className="text-2xl font-semibold tracking-[-.025em]">Choose a new password</h1>
        <p className="mt-1.5 text-muted">You’ll be signed out on every device once it’s changed.</p>
        {!token ? (
          <Alert tone="down">
            This link is missing its token. <Link to="/forgot-password" className="text-fg underline">Request a new one</Link>.
          </Alert>
        ) : (
          <>
            <div className="mt-[18px]">
              <Label htmlFor="pw">New password</Label>
              <Input id="pw" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" />
              <Hint>8+ characters with at least one letter and one number.</Hint>
            </div>
            <div className="mt-[18px]">
              <Label htmlFor="pw2">Confirm password</Label>
              <Input id="pw2" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-10" />
            </div>
            {error && <Alert tone="down">{error}</Alert>}
            <Button type="submit" variant="primary" size="lg" className="mt-[22px] w-full" loading={busy}>
              Update password
            </Button>
          </>
        )}
      </form>
    </AuthLayout>
  )
}
