// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: the web app's connection to the login routes. Sends the sign-in form
// to POST /api/auth/login, asks GET /api/auth/me who is logged in, and ends the
// session with POST /api/auth/logout.

export type Role = 'admin' | 'provider' | 'board' | 'trainee'

export type Permission =
  | 'chart.create'
  | 'chart.view'
  | 'chart.append'
  | 'insights.view'
  | 'lookup.view'
  | 'patient.search'
  | 'audit.view'
  | 'user.invite'
  | 'user.manage'
  | 'settings.manage'
  | 'settings.view'

export interface AuthUser {
  user_id: number
  email: string
  name: string | null
  role: Role
  language_preferred: 'en' | 'es'
}

export interface Session {
  user: AuthUser
  permissions: Permission[]
}

export type LoginError = 'invalid_credentials' | 'rate_limited' | 'network_error' | 'unknown'
export type LoginResult = { ok: true; session: Session } | { ok: false; error: LoginError }

function isSession(value: unknown): value is Session {
  if (!value || typeof value !== 'object') return false
  const { user, permissions } = value as { user?: unknown; permissions?: unknown }
  return (
    typeof user === 'object' && user !== null &&
    typeof (user as { user_id?: unknown }).user_id === 'number' &&
    typeof (user as { role?: unknown }).role === 'string' &&
    Array.isArray(permissions)
  )
}

export async function login(email: string, password: string): Promise<LoginResult> {
  let response: Response
  try {
    response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    return { ok: false, error: 'network_error' }
  }

  if (response.ok) {
    try {
      const body: unknown = await response.json()
      if (isSession(body)) return { ok: true, session: body }
    } catch {
      // fall through: a 200 that was not a session
    }
    return { ok: false, error: 'unknown' }
  }
  if (response.status === 401) return { ok: false, error: 'invalid_credentials' }
  if (response.status === 429) return { ok: false, error: 'rate_limited' }
  // 400 means the email was not shaped like an email
  if (response.status === 400) return { ok: false, error: 'invalid_credentials' }
  return { ok: false, error: 'unknown' }
}

export async function fetchSession(): Promise<Session | null> {
  try {
    const response = await fetch('/api/auth/me')
    if (!response.ok) return null
    const body: unknown = await response.json()
    return isSession(body) ? body : null
  } catch {
    return null
  }
}

export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST' })
  } catch {
    // the server could not be reached; the cookie is cleared by the next request that reaches it
  }
}
