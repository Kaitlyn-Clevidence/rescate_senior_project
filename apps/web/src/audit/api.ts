// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: what the Audit log page sends to the API and shows back (FR11).
// GET /api/audit does the filtering and paging in the database. This file only
// builds the address, checks the answer has the shape the page expects, and
// turns the details of an entry into a line of text. Admins only: the API
// refuses everyone else.

export const AUDIT_PAGE_SIZE = 50

export interface AuditEntry {
  audit_id: number
  user_id: number | null
  user_name: string | null
  action: string
  entity: string | null
  entity_id: string | null
  ip_address: string | null
  user_agent: string | null
  details: Record<string, unknown> | null
  created_at: string
}

// What the filter boxes hold. Dates are yyyy-mm-dd (or empty) and inclusive.
export interface AuditFilters {
  action: string // an action code, or empty for every action
  chartId: string // digits only, or empty
  from: string
  to: string
}

export const NO_AUDIT_FILTERS: AuditFilters = { action: '', chartId: '', from: '', to: '' }

// Local midnight at the start of a yyyy-mm-dd day, in the form the API wants.
// `daysLater` 1 gives the start of the next day, which is how an inclusive
// "to" date becomes the API's exclusive upper bound.
function startOfDay(day: string, daysLater = 0): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date + daysLater).toISOString()
}

export function auditUrl(filters: AuditFilters, offset: number): string {
  const params = new URLSearchParams({ limit: String(AUDIT_PAGE_SIZE), offset: String(offset) })
  if (filters.action) params.set('action', filters.action)
  if (filters.chartId) {
    params.set('entity', 'chart')
    params.set('entity_id', filters.chartId)
  }
  if (filters.from) params.set('from', startOfDay(filters.from))
  if (filters.to) params.set('to', startOfDay(filters.to, 1))
  return `/api/audit?${params}`
}

export function isAuditEntries(data: unknown): data is AuditEntry[] {
  return (
    Array.isArray(data) &&
    data.every(
      (row) =>
        !!row && typeof row === 'object' &&
        typeof (row as AuditEntry).audit_id === 'number' &&
        typeof (row as AuditEntry).action === 'string' &&
        typeof (row as AuditEntry).created_at === 'string',
    )
  )
}

export type AuditLoadResult =
  | { ok: true; entries: AuditEntry[] }
  | { ok: false; error: 'forbidden' | 'network' | 'server' }

// One page of the log. `checkSignedIn` reports a 401 so the whole app can
// return to the sign-in page.
export async function loadAuditPage(
  filters: AuditFilters,
  offset: number,
  checkSignedIn: (response: Response) => Response,
  signal?: AbortSignal,
): Promise<AuditLoadResult> {
  let response: Response
  try {
    response = checkSignedIn(await fetch(auditUrl(filters, offset), { signal }))
  } catch (error) {
    if ((error as { name?: string }).name === 'AbortError') throw error
    return { ok: false, error: 'network' }
  }
  if (response.status === 403) return { ok: false, error: 'forbidden' }
  if (!response.ok) return { ok: false, error: 'server' }
  try {
    const data: unknown = await response.json()
    return isAuditEntries(data) ? { ok: true, entries: data } : { ok: false, error: 'server' }
  } catch {
    return { ok: false, error: 'server' }
  }
}

// "reason: bad_password · attempts: 3". The API never puts patient
// information in an entry's details, so this is safe to show as it is.
export function describeDetails(details: AuditEntry['details']): string {
  if (!details || typeof details !== 'object') return ''
  return Object.entries(details)
    .map(([key, value]) => `${key.replaceAll('_', ' ')}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`)
    .join(' · ')
}
