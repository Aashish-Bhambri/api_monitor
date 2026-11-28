import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, setUnauthorizedHandler, tokenStore } from '@/lib/api'

interface AuthState {
  token: string | null
  email: string | null
  login: (email: string, password: string) => Promise<void>
  signup: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

function decode(token: string | null): { email?: string; exp?: number } | null {
  if (!token) return null
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(part))
  } catch {
    return null
  }
}

function validToken() {
  const t = tokenStore.get()
  const p = decode(t)
  if (!t || !p || (p.exp && p.exp * 1000 < Date.now())) {
    tokenStore.clear()
    return null
  }
  return t
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(validToken)
  const qc = useQueryClient()

  const logout = useCallback(() => {
    tokenStore.clear()
    setToken(null)
    qc.clear()
  }, [qc])

  useEffect(() => setUnauthorizedHandler(logout), [logout])

  // JWTs from the server expire after 1h — sign out when that happens.
  useEffect(() => {
    const exp = decode(token)?.exp
    if (!exp) return
    const t = setTimeout(logout, Math.max(0, exp * 1000 - Date.now()))
    return () => clearTimeout(t)
  }, [token, logout])

  const login = useCallback(async (email: string, password: string) => {
    const { token } = await api.login(email, password)
    tokenStore.set(token)
    setToken(token)
  }, [])

  const signup = useCallback(
    async (email: string, password: string) => {
      await api.signup(email, password)
      await login(email, password) // signup doesn't return a token
    },
    [login],
  )

  const value = useMemo(
    () => ({ token, email: decode(token)?.email ?? null, login, signup, logout }),
    [token, login, signup, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
