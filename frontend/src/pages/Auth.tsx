import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { BrandMark } from '@/components/Brand'
import { UptimeBars } from '@/components/ui/charts'
import { Button, Dot, Hint, Input, Label, MethodBadge, Url } from '@/components/ui/ui'
import { useAuth } from '@/hooks/useAuth'
import type { BarKind } from '@/lib/stats'
import type { HttpMethod } from '@/lib/types'
import { passwordProblem } from '@/lib/password'

const DEMO: [tone: 'up' | 'down', HttpMethod, string, string, BarKind[]][] = [
  ['up', 'GET', 'api.acme.dev/v1/health', '112ms', Array(30).fill('up')],
  ['up', 'POST', 'api.acme.dev/v1/checkout', '284ms', Array.from({ length: 30 }, (_, i) => (i === 12 ? 'warn' : 'up'))],
  ['down', 'GET', 'api.acme.dev/v1/orders', '503', Array.from({ length: 30 }, (_, i) => (i >= 25 ? 'down' : i === 24 ? 'warn' : 'up'))],
  ['up', 'HEAD', 'status.acme.dev', '47ms', Array(30).fill('up')],
  ['up', 'GET', 'cdn.acme.dev/manifest.json', '38ms', Array(30).fill('up')],
]

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { token, login, signup } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const from = (location.state as { from?: string } | null)?.from ?? '/app'

  if (token) return <Navigate to={from} replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (mode === 'signup') {
      const problem = passwordProblem(password)
      if (problem) return setError(problem)
    }
    setBusy(true)
    try {
      await (mode === 'login' ? login(email.trim(), password) : signup(email.trim(), password))
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const isLogin = mode === 'login'
  return (
    <AuthLayout>
        <form onSubmit={submit} className="m-auto w-full max-w-[360px] py-10">
          <h1 className="text-2xl font-semibold tracking-[-.025em]">{isLogin ? 'Sign in' : 'Create your account'}</h1>
          <p className="mt-1.5 text-muted">
            {isLogin ? 'Welcome back. Your monitors kept running while you were away.' : 'Start monitoring your first endpoint in under a minute.'}
          </p>
          <div className="mt-[18px]">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" placeholder="you@company.com" />
          </div>
          <div className="mt-[18px]">
            <Label
              htmlFor="password"
              right={
                isLogin && (
                  <Link to="/forgot-password" className="text-muted hover:text-fg">
                    Forgot?
                  </Link>
                )
              }
            >
              Password
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10"
              placeholder={isLogin ? '' : '8+ characters, letters and numbers'}
            />
          </div>
          {error && (
            <div className="mt-4 flex items-center gap-2.5 rounded-md border border-down/25 bg-down/5 px-3 py-2 text-[12.5px] text-fg-2" role="alert">
              <Dot tone="down" halo={false} />
              {error}
            </div>
          )}
          <Button type="submit" variant="primary" size="lg" className="mt-[22px] w-full" loading={busy}>
            {isLogin ? 'Sign in' : 'Create account'}
          </Button>
          <p className="mt-[22px] text-center text-[12.5px] text-muted">
            {isLogin ? (
              <>
                No account?{' '}
                <Link to="/signup" className="text-fg underline underline-offset-[3px]">
                  Create one
                </Link>{' '}
                — it takes 20 seconds.
              </>
            ) : (
              <>
                Already have an account?{' '}
                <Link to="/login" className="text-fg underline underline-offset-[3px]">
                  Sign in
                </Link>
              </>
            )}
          </p>
          {!isLogin && <Hint>Passwords are hashed with bcrypt. You stay signed in on this device for 30 days.</Hint>}
        </form>
    </AuthLayout>
  )
}

/** Two-column auth layout: form on the left, live-checks illustration on the right. */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-6 py-9 sm:px-12">
        <Link to="/" className="flex items-center gap-[9px] text-sm font-semibold tracking-[-.01em]">
          <BrandMark />
          API Monitor
        </Link>
        {children}
        <div className="flex gap-4 font-mono text-[11px] text-faint">
          <span>© {new Date().getFullYear()} API Monitor</span>
          <Link to="/" className="ml-auto hover:text-muted">
            Home
          </Link>
        </div>
      </div>

      <div className="relative hidden flex-col justify-center overflow-hidden border-l border-line bg-surface px-16 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{
            backgroundImage: 'linear-gradient(var(--color-line) 1px, transparent 1px), linear-gradient(90deg, var(--color-line) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            maskImage: 'radial-gradient(ellipse at 60% 40%, #000 10%, transparent 70%)',
          }}
        />
        <div className="relative rounded-xl border border-line-strong bg-canvas shadow-[0_40px_80px_rgba(0,0,0,.5)]" aria-label="Example monitors">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-xs">
            <Dot tone="up" />
            Live checks
            <span className="ml-auto font-mono text-[11px] text-faint">example</span>
          </div>
          {DEMO.map(([tone, m, u, v, b]) => (
            <div key={u} className="grid grid-cols-[10px_1fr_130px_64px] items-center gap-3.5 border-b border-line px-4 py-[13px] last:border-b-0">
              <Dot tone={tone} />
              <span className="flex items-center gap-2 truncate">
                <MethodBadge method={m} small />
                <Url url={u} />
              </span>
              <UptimeBars bars={b} height={16} />
              <span className={`text-right font-mono text-xs ${tone === 'down' ? 'text-down' : 'text-fg-2'}`}>{v}</span>
            </div>
          ))}
        </div>
        <p className="relative mt-10 max-w-[460px] text-[17px] leading-[1.5] tracking-[-.01em] text-fg-2">
          <b className="font-medium text-fg">Know before your users do.</b> Every endpoint checked on its own schedule, with incidents opened and closed
          for you — and a Slack ping the moment something breaks.
        </p>
      </div>
    </div>
  )
}
