import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import './index.css'
import { AuthProvider } from '@/hooks/useAuth'
import { ToastProvider } from '@/components/ui/overlay'
import { router } from './router'
import { ApiError } from '@/lib/api'
import { captureError, initSentry } from '@/lib/sentry'

initSentry()

// Report unexpected API failures (5xx / network), not expected 4xx like validation errors.
const report = (error: unknown) => {
  if (error instanceof ApiError && error.status > 0 && error.status < 500) return
  captureError(error)
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: report }),
  mutationCache: new MutationCache({ onError: report }),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (count, err) => count < 2 && !(err instanceof Error && 'status' in err && [401, 403, 404].includes((err as { status: number }).status)),
      refetchOnWindowFocus: true,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
