import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getStoredSession, login as cognitoLogin, logout as cognitoLogout, type Session } from '../lib/cognito'
import { resolveIdentity } from '../lib/awsCredentials'
import type { DynamoDBClient } from '@aws-sdk/client-dynamodb'

interface AuthValue {
  session: Session | null
  ddb: DynamoDBClient | null
  identityId: string | null
  signIn: (username: string, password: string) => Promise<void>
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => getStoredSession())
  const [ddb, setDdb] = useState<DynamoDBClient | null>(null)
  const [identityId, setIdentityId] = useState<string | null>(null)

  // Resolve AWS credentials (and the Cognito Identity Pool IdentityId) only
  // once we have a real ID token. The DynamoDB row-isolation IAM policy
  // checks `dynamodb:LeadingKeys` against `cognito-identity.amazonaws.com:sub`
  // — the Identity Pool's IdentityId, NOT the User Pool JWT's `sub` claim.
  // Every DynamoDB call must partition on `identityId`, never `session.sub`.
  useEffect(() => {
    if (!session) {
      setDdb(null)
      setIdentityId(null)
      return
    }
    let active = true
    resolveIdentity(session.idToken).then((resolved) => {
      if (!active) return
      setDdb(resolved.ddb)
      setIdentityId(resolved.identityId)
    })
    return () => {
      active = false
    }
  }, [session])

  const value = useMemo<AuthValue>(
    () => ({
      session,
      ddb,
      identityId,
      signIn: async (username, password) => {
        const next = await cognitoLogin(username, password)
        setSession(next)
      },
      signOut: () => {
        cognitoLogout()
        setSession(null)
      },
    }),
    [session, ddb, identityId],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
