import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { getStoredSession, login as cognitoLogin, logout as cognitoLogout, type Session } from '../lib/cognito'

interface AuthValue {
  session: Session | null
  signIn: (username: string, password: string) => Promise<void>
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => getStoredSession())

  const value = useMemo<AuthValue>(
    () => ({
      session,
      signIn: async (username, password) => {
        const next = await cognitoLogin(username, password)
        setSession(next)
      },
      signOut: () => {
        cognitoLogout()
        setSession(null)
      },
    }),
    [session],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
