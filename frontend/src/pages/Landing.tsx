import { Link } from 'react-router'
import { BrandMark } from '@/components/Brand'
import { UptimeBars } from '@/components/ui/charts'
import { Dot, Pill } from '@/components/ui/ui'
import { useAuth } from '@/hooks/useAuth'
import type { BarKind } from '@/lib/stats'

const bars = (n: number, warn: number[] = [], down: number[] = []): BarKind[] =>
  Array.from({ length: n }, (_, i) => (down.includes(i) ? 'down' : warn.includes(i) ? 'warn' : 'up'))

export default function Landing() {
  const { token } = useAuth()
  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto w-full max-w-[1180px] px-6 xl:px-0">
        <nav className="flex h-16 items-center gap-7 border-b border-line">
          <Link to="/" className="flex items-center gap-[9px] text-sm font-semibold tracking-[-.01em]">
            <BrandMark />
            API Monitor
          </Link>
          <div className="hidden items-center gap-7 text-[13px] text-muted md:flex">
            <a href="#features" className="hover:text-fg">Product</a>
            <a href="https://github.com/Aashish-Bhambri/api_monitor" className="hover:text-fg">Docs</a>
            <a href="#features" className="hover:text-fg">Pricing</a>
            <a href="#features" className="hover:text-fg">Changelog</a>
          </div>
          <span className="ml-auto" />
          {token ? (
            <Link to="/app" className="inline-flex h-8 items-center rounded-md bg-fg px-3 text-[13px] font-medium text-canvas">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="text-[13px] text-muted hover:text-fg">
                Sign in
              </Link>
              <Link to="/signup" className="inline-flex h-8 items-center rounded-md border border-fg bg-fg px-3 text-[13px] font-medium text-canvas">
                Start monitoring
              </Link>
            </>
          )}
        </nav>

        <section className="pt-24 pb-14">
          <span className="inline-flex items-center gap-2 rounded-full border border-line-strong py-1 pr-3 pl-2 font-mono text-[11.5px] text-muted">
            <Dot tone="up" />
            Checks running on 30s – 30m schedules
          </span>
          <h1 className="mt-[22px] max-w-[820px] text-[40px] leading-[1.02] font-semibold tracking-[-.035em] md:text-[64px] md:tracking-[-.045em]">
            Your APIs, checked every 30 seconds. <span className="text-muted">Incidents handled before anyone files a ticket.</span>
          </h1>
          <p className="mt-5 max-w-[540px] text-[17px] leading-[1.55] text-fg-2">
            Point API Monitor at any endpoint. It runs the request on a schedule, records latency and status, opens an incident on failure
            and closes it on recovery — with Slack and email alerts in between.
          </p>
          <div className="mt-[30px] flex flex-wrap items-center gap-2.5">
            <Link to={token ? '/app' : '/signup'} className="inline-flex h-10 items-center rounded-md border border-fg bg-fg px-4 text-sm font-medium text-canvas">
              {token ? 'Open dashboard' : 'Create free account'}
            </Link>
            <a href="https://github.com/Aashish-Bhambri/api_monitor" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-surface-2 px-4 text-sm font-medium">
              Read the docs
            </a>
            <span className="ml-3 hidden font-mono text-[12.5px] text-muted lg:inline">$ curl -X POST /api/monitors -d '{'{'}"url":"…","interval":60{'}'}'</span>
          </div>
        </section>

        <div className="relative h-[320px] overflow-hidden rounded-[14px] border border-line-strong bg-canvas shadow-[0_50px_120px_rgba(0,0,0,.6),0_0_0_6px_rgba(255,255,255,.02)] md:h-[560px]">
          <img src="/overview.png" alt="API Monitor overview dashboard" className="w-full select-none" draggable={false} />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-canvas" />
        </div>

        <section id="features" className="mt-[72px] grid border-t border-line md:grid-cols-3">
          <Feature n="01 / SCHEDULE" title="Any method, any interval" body="GET through DELETE, from 30 seconds to 30 minutes. Pause and resume without losing history.">
            <UptimeBars bars={bars(48, [30])} height={28} className="w-full" />
          </Feature>
          <Feature n="02 / DETECT" title="Incidents open and close themselves" body="The first failed check starts an incident; the first success resolves it and records the downtime.">
            <div className="w-full">
              <UptimeBars bars={bars(48, [27], [28, 29, 30, 31, 32, 33])} height={28} />
              <div className="mt-2 flex justify-between font-mono text-[10.5px]">
                <span className="text-faint">14:41 opened</span>
                <span className="text-up">14:47 resolved · 6m 12s</span>
              </div>
            </div>
          </Feature>
          <Feature n="03 / NOTIFY" title="Alerts where your team already is" body="Route each project to Slack channels and email, with per-channel rules for down and recovery." last>
            <div className="flex gap-2">
              <Pill tone="info">#oncall-payments</Pill>
              <Pill tone="idle">ops@acme.dev</Pill>
              <Pill tone="idle">+2</Pill>
            </div>
          </Feature>
        </section>
        <footer className="flex gap-4 border-t border-line py-8 font-mono text-[11px] text-faint">
          <span>© {new Date().getFullYear()} API Monitor</span>
          <span className="ml-auto">Built with Express, Prisma &amp; BullMQ</span>
        </footer>
      </div>
    </div>
  )
}

function Feature({ n, title, body, children, last }: { n: string; title: string; body: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div className={`border-line pt-8 pb-9 md:pr-7 md:[&:not(:first-child)]:pl-7 ${last ? '' : 'border-b md:border-r md:border-b-0'}`}>
      <span className="font-mono text-[11.5px] text-faint">{n}</span>
      <h3 className="mt-3.5 text-base font-medium tracking-[-.01em]">{title}</h3>
      <p className="mt-2 text-[13.5px] leading-[1.55] text-muted">{body}</p>
      <div className="mt-[22px] flex h-16 items-end">{children}</div>
    </div>
  )
}
