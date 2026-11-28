import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, refreshSession, setSessionLostHandler, tokenStore } from '@/lib/api'
import { setUser as setSentryUser } from '@/lib/sentry'

interface AuthState {
  token: string | null
  email: string | null
  /** True while we try to restore a session from the refresh cookie on first load. */
  restoring: boolean
  login: (email: string, password: string) => Promise<void>
  signup: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  /** Clears local state after the server already ended the session (e.g. account deleted). */
  clear: () => void
}

const AuthContext = createContext<AuthState | null>(null)

function decode(token: string | null): { email?: string; exp?: number; userId?: number } | null {
  if (!token) return null
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(part))
  } catch {
    return null
  }
}
const isFresh = (t: string | null) => {
  const exp = decode(t)?.exp
  return !!t && !!exp && exp * 1000 > Date.now() + 5_000
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => (isFresh(tokenStore.get()) ? tokenStore.get() : null))
  const [restoring, setRestoring] = useState(() => !isFresh(tokenStore.get()))
  const qc = useQueryClient()

  // Keep React state in sync with the token store (refreshes happen inside the API client).
  useEffect(() => {
    const unsubscribe = tokenStore.subscribe(setToken)
    return () => {
      unsubscribe()
    }
  }, [])

  const clear = useCallback(() => {
    tokenStore.set(null)
    qc.clear()
  }, [qc])

  useEffect(() => setSessionLostHandler(() => qc.clear()), [qc])

  // On first load without a fresh access token, try the refresh cookie.
  useEffect(() => {
    if (!restoring) return
    refreshSession().finally(() => setRestoring(false))
  }, [restoring])

  // Refresh ~1 minute before the access token expires so requests never stall on a 401.
  useEffect(() => {
    const exp = decode(token)?.exp
    if (!exp) return
    const t = setTimeout(() => refreshSession(), Math.max(5_000, exp * 1000 - Date.now() - 60_000))
    return () => clearTimeout(t)
  }, [token])

  useEffect(() => {
    const d = decode(token)
    setSentryUser(d?.userId ? { id: String(d.userId) } : null)
  }, [token])

  const login = useCallback(async (email: string, password: string) => {
    const { token } = await api.login(email, password)
    tokenStore.set(token)
  }, [])

  const signup = useCallback(async (email: string, password: string) => {
    const { token } = await api.signup(email, password)
    tokenStore.set(token)
  }, [])

  const logout = useCallback(async () => {
    await api.logout().catch(() => {})
    clear()
  }, [clear])

  const value = useMemo(
    () => ({ token, email: decode(token)?.email ?? null, restoring, login, signup, logout, clear }),
    [token, restoring, login, signup, logout, clear],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
