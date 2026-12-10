import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getStoredSession, logout as cognitoLogout, type Session } from '../lib/cognito'
import { resolveAws } from '../lib/aws'
import type { DynamoDBClient } from '@aws-sdk/client-dynamodb'

interface AuthContextValue {
  session: Session | null
  ddb: DynamoDBClient | null
  identityId: string | null
  setSession: (session: Session) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(() => getStoredSession())
  const [ddb, setDdb] = useState<DynamoDBClient | null>(null)
  const [identityId, setIdentityId] = useState<string | null>(null)

  useEffect(() => {
    if (!session) {
      setDdb(null)
      setIdentityId(null)
      return
    }
    resolveAws(session.idToken).then((resolved) => {
      setDdb(resolved.ddb)
      setIdentityId(resolved.identityId)
    })
  }, [session])

  const setSession = (s: Session) => setSessionState(s)
  const logout = () => {
    cognitoLogout()
    setSessionState(null)
  }

  return (
    <AuthContext.Provider value={{ session, ddb, identityId, setSession, logout }}>{children}</AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
