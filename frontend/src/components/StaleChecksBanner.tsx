import { useState } from 'react'
import { Clock, X } from 'lucide-react'
import { duration, intervalLabel } from '@/lib/format'

/**
 * Shown when monitors that should be running haven't been checked for a while —
 * almost always because the queue worker isn't running (e.g. the API is on Vercel).
 */
export function StaleChecksBanner({ count, staleSeconds, interval }: { count: number; staleSeconds: number; interval?: number }) {
  const [hidden, setHidden] = useState(false)
  if (hidden || count === 0) return null
  return (
    <div role="status" className="flex items-start gap-3.5 rounded-lg border border-warn/28 bg-warn/6 py-3 pr-3 pl-4">
      <div className="mt-0.5 grid size-7 flex-none place-items-center rounded-[7px] bg-warn/12 text-warn">
        <Clock size={16} strokeWidth={1.7} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-medium">
          {count === 1 ? 'Scheduled checks have stopped' : `Scheduled checks have stopped for ${count} monitors`}
          <span className="font-normal text-muted">
            {' '}
            — no check for {duration(staleSeconds)}
            {interval ? ` (expected every ${intervalLabel(interval)})` : ''}
          </span>
        </div>
        <p className="mt-1 text-[12.5px] text-muted">
          The check scheduler (BullMQ worker) isn’t running. It can’t run on serverless hosts like Vercel. Start it on a long-running host with{' '}
          <code className="rounded-[4px] bg-hover px-1 font-mono text-[11.5px] text-fg-2">npm run start:worker</code>. “Run check now” still works meanwhile.
        </p>
      </div>
      <button aria-label="Dismiss" onClick={() => setHidden(true)} className="cursor-pointer rounded-md p-1 text-faint hover:bg-hover hover:text-fg">
        <X size={14} />
      </button>
    </div>
  )
}
