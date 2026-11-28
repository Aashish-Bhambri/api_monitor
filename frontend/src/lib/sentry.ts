import * as Sentry from '@sentry/react'

/** Error tracking. No-op unless VITE_SENTRY_DSN is set at build time. */
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined
export const sentryEnabled = !!dsn

export function initSentry() {
  if (!dsn) return
  Sentry.init({
    dsn,
    environment: (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ?? import.meta.env.MODE,
    release: import.meta.env.VITE_SENTRY_RELEASE as string | undefined,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
    beforeSend(event) {
      // Strip tokens from URLs (e.g. /reset-password?token=…)
      if (event.request?.url) event.request.url = event.request.url.replace(/token=[^&]+/, 'token=[redacted]')
      return event
    },
  })
}

export function setUser(user: { id: string } | null) {
  if (dsn) Sentry.setUser(user)
}

export function captureError(error: unknown, context?: Record<string, unknown>) {
  if (dsn) Sentry.captureException(error, context ? { extra: context } : undefined)
  else console.error(error)
}
