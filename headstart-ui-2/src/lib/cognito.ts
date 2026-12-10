import { REGION, USER_POOL_CLIENT_ID } from '../config'

export interface Session {
  idToken: string
  accessToken: string
  expiresAt: number
  sub: string
  email: string
}

const STORAGE_KEY = 'headstart2.session'

function decodeJwt(token: string): Record<string, unknown> {
  const payload = token.split('.')[1]
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
  const json = decodeURIComponent(
    atob(base64)
      .split('')
      .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
      .join(''),
  )
  return JSON.parse(json) as Record<string, unknown>
}

export async function login(username: string, password: string): Promise<Session> {
  const resp = await fetch(`https://cognito-idp.${REGION}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
    },
    body: JSON.stringify({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: USER_POOL_CLIENT_ID,
      AuthParameters: { USERNAME: username, PASSWORD: password },
    }),
  })
  if (!resp.ok) {
    const text = await resp.text()
    throw new Error(`Sign-in failed: ${text}`)
  }
  const data = await resp.json()
  const result = data.AuthenticationResult
  const claims = decodeJwt(result.IdToken as string)
  const session: Session = {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    expiresAt: Date.now() + result.ExpiresIn * 1000,
    sub: claims.sub as string,
    email: (claims.email as string) ?? username,
  }
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  return session
}

export function getStoredSession(): Session | null {
  const raw = sessionStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    const session = JSON.parse(raw) as Session
    if (session.expiresAt < Date.now()) {
      sessionStorage.removeItem(STORAGE_KEY)
      return null
    }
    return session
  } catch {
    return null
  }
}

export function logout(): void {
  sessionStorage.removeItem(STORAGE_KEY)
}
