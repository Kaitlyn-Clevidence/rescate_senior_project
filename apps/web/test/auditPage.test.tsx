// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: tests the Audit log page (FR11) with a fake API: the entries it
// shows, the filters it sends, paging, the message a non-admin would see, and
// that only an admin is offered the page in the menu.

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppContent } from '../src/App'
import AuditPage from '../src/audit/AuditPage'
import { AUDIT_PAGE_SIZE, auditUrl, describeDetails, isAuditEntries, NO_AUDIT_FILTERS, type AuditEntry } from '../src/audit/api'
import type { Session } from '../src/auth/api'

const entry = (id: number, overrides: Partial<AuditEntry> = {}): AuditEntry => ({
  audit_id: id,
  user_id: 2,
  user_name: 'Pat Provider',
  action: 'chart.submit',
  entity: 'chart',
  entity_id: '9',
  ip_address: '10.0.0.5',
  user_agent: 'TestBrowser/1.0',
  details: { call_type: 'clinic', notes: 1 },
  created_at: '2026-12-08T15:30:00.000Z',
  ...overrides,
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const fetchMock = vi.fn()
const signedIn = (response: Response) => response

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  window.history.replaceState({}, '', '/')
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('auditUrl', () => {
  it('asks for the first page with no filters', () => {
    expect(auditUrl(NO_AUDIT_FILTERS, 0)).toBe(`/api/audit?limit=${AUDIT_PAGE_SIZE}&offset=0`)
  })

  it('sends the action, and a chart number as an entity filter', () => {
    const url = new URL(auditUrl({ ...NO_AUDIT_FILTERS, action: 'chart.attachment_downloaded', chartId: '42' }, 100), 'http://x')

    expect(url.searchParams.get('action')).toBe('chart.attachment_downloaded')
    expect(url.searchParams.get('entity')).toBe('chart')
    expect(url.searchParams.get('entity_id')).toBe('42')
    expect(url.searchParams.get('offset')).toBe('100')
  })

  it('turns an inclusive end date into the start of the next day', () => {
    const url = new URL(auditUrl({ ...NO_AUDIT_FILTERS, from: '2026-12-01', to: '2026-12-08' }, 0), 'http://x')

    expect(new Date(url.searchParams.get('from')!).getTime()).toBe(new Date(2026, 11, 1).getTime())
    expect(new Date(url.searchParams.get('to')!).getTime()).toBe(new Date(2026, 11, 9).getTime())
  })
})

describe('reading an entry', () => {
  it('accepts a list of entries and rejects anything else', () => {
    expect(isAuditEntries([entry(1)])).toBe(true)
    expect(isAuditEntries([])).toBe(true)
    expect(isAuditEntries({ error: 'forbidden' })).toBe(false)
    expect(isAuditEntries([{ action: 'x' }])).toBe(false)
  })

  it('writes the details as one line', () => {
    expect(describeDetails({ call_type: 'clinic', note_id: 4 })).toBe('call type: clinic · note id: 4')
    expect(describeDetails(null)).toBe('')
  })
})

describe('Audit log page', () => {
  it('shows who did what, to which chart, from where', async () => {
    fetchMock.mockImplementation(async () => json([entry(2), entry(1, { user_id: null, user_name: null, action: 'auth.login_failed', entity: 'user', entity_id: null, details: { reason: 'bad_password' } })]))

    render(<AuditPage language="en" checkSignedIn={signedIn} />)

    const [submit, failedLogin] = await screen.findAllByRole('article')
    // The action names are also choices in the filter, so each check stays inside its own row
    expect(within(submit).getByText('Chart submitted')).toBeInTheDocument()
    expect(within(submit).getByText('Pat Provider')).toBeInTheDocument()
    expect(within(submit).getByText('Chart 9')).toBeInTheDocument()
    expect(within(submit).getByText('10.0.0.5')).toHaveAttribute('title', 'TestBrowser/1.0')
    expect(within(submit).getByText('call type: clinic · notes: 1')).toBeInTheDocument()
    expect(within(failedLogin).getByText('Sign-in failed')).toBeInTheDocument()
    expect(within(failedLogin).getByText('Not signed in')).toBeInTheDocument()
    expect(within(failedLogin).getByText('reason: bad_password')).toBeInTheDocument()
  })

  it('shows the same page in Spanish', async () => {
    fetchMock.mockImplementation(async () => json([entry(1)]))

    render(<AuditPage language="es" checkSignedIn={signedIn} />)

    expect(within(await screen.findByRole('article')).getByText('Expediente enviado')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Registro de auditoría' })).toBeInTheDocument()
  })

  it('says so when nothing has been recorded', async () => {
    fetchMock.mockImplementation(async () => json([]))

    render(<AuditPage language="en" checkSignedIn={signedIn} />)

    expect(await screen.findByText('Nothing has been recorded yet.')).toBeInTheDocument()
  })

  it('asks the API again when an action is chosen', async () => {
    fetchMock.mockImplementation(async () => json([entry(1)]))
    render(<AuditPage language="en" checkSignedIn={signedIn} />)
    await screen.findByRole('article')

    await userEvent.selectOptions(screen.getByLabelText('Action'), 'chart.attachment_downloaded')

    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('action=chart.attachment_downloaded'), expect.anything()))
  })

  it('keeps only digits in the chart number', async () => {
    fetchMock.mockImplementation(async () => json([]))
    render(<AuditPage language="en" checkSignedIn={signedIn} />)
    await screen.findByText('Nothing has been recorded yet.')

    fireEvent.change(screen.getByLabelText('Chart number'), { target: { value: '4a2' } })

    expect(screen.getByLabelText('Chart number')).toHaveValue('42')
  })

  it('offers more only after a full page, and adds the next page to the list', async () => {
    const firstPage = Array.from({ length: AUDIT_PAGE_SIZE }, (_, i) => entry(1000 - i))
    fetchMock.mockImplementationOnce(async () => json(firstPage)).mockImplementationOnce(async () => json([entry(1, { action: 'chart.note_added' })]))
    render(<AuditPage language="en" checkSignedIn={signedIn} />)

    const more = await screen.findByRole('button', { name: 'Load more' })
    fireEvent.click(more)

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(AUDIT_PAGE_SIZE + 1))
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining(`offset=${AUDIT_PAGE_SIZE}`), expect.anything())
    expect(screen.getAllByRole('article')).toHaveLength(AUDIT_PAGE_SIZE + 1)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('does not offer more after a short page', async () => {
    fetchMock.mockImplementation(async () => json([entry(1)]))

    render(<AuditPage language="en" checkSignedIn={signedIn} />)
    await screen.findByRole('article')

    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('tells a non-admin that only an admin can read the log', async () => {
    fetchMock.mockImplementation(async () => json({ error: 'forbidden' }, 403))

    render(<AuditPage language="en" checkSignedIn={signedIn} />)

    expect(await screen.findByText('Only an admin can read the audit log.')).toBeInTheDocument()
  })

  it('shows an error when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed to fetch'))

    render(<AuditPage language="en" checkSignedIn={signedIn} />)

    expect(await screen.findByText(/could not be reached/)).toBeInTheDocument()
  })

  it('reports a 401 so the app can return to sign-in', async () => {
    const checkSignedIn = vi.fn((response: Response) => response)
    fetchMock.mockImplementation(async () => json({ error: 'unauthenticated' }, 401))

    render(<AuditPage language="en" checkSignedIn={checkSignedIn} />)

    await waitFor(() => expect(checkSignedIn).toHaveBeenCalled())
  })

  it('does not ask the API when the start date is after the end date', async () => {
    fetchMock.mockImplementation(async () => json([]))
    render(<AuditPage language="en" checkSignedIn={signedIn} />)
    await screen.findByText('Nothing has been recorded yet.')
    fetchMock.mockClear()

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-09' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } })

    expect(await screen.findByText('The start date is after the end date')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('from='), expect.anything())
  })
})

describe('the Audit log menu entry', () => {
  const sessionFor = (role: Session['user']['role'], permissions: Session['permissions']): Session => ({
    user: { user_id: 1, email: 'x@example.test', name: 'Someone', role, language_preferred: 'en' },
    permissions,
  })
  const open = (session: Session) => {
    render(<AppContent session={session} language="en" onLanguageChange={() => {}} theme="system" onThemeChange={() => {}} onLogout={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }))
  }

  it('is offered to an admin, and opens the page', async () => {
    fetchMock.mockImplementation(async () => json([entry(1)]))
    open(sessionFor('admin', ['chart.create', 'chart.view', 'chart.append', 'insights.view', 'audit.view', 'user.invite', 'settings.manage']))

    fireEvent.click(screen.getByRole('button', { name: 'Audit log' }))

    // the page is loaded on demand, so the first open can take a moment
    expect(await screen.findByRole('article', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/audit'), expect.anything())
  })

  it('is not offered to a provider', () => {
    fetchMock.mockImplementation(async () => json([]))
    open(sessionFor('provider', ['chart.create', 'chart.view', 'chart.append', 'insights.view']))

    expect(screen.queryByRole('button', { name: 'Audit log' })).not.toBeInTheDocument()
  })

  it('cannot be reached by typing ?view=audit without the permission', () => {
    fetchMock.mockImplementation(async () => json([]))
    window.history.replaceState({}, '', '/?view=audit')
    open(sessionFor('provider', ['chart.create', 'chart.view', 'chart.append', 'insights.view']))

    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('/api/audit'), expect.anything())
  })
})
