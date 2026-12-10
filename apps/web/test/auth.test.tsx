// Author(s): Kaitlyn Clevidence, Sophia Koshy 
// Start date: 2026-12-01
// P5: MVP
// Purpose: tests signing in and out against a fake server: the sign-in page when
// nobody is logged in, what a wrong password shows, what each role can reach,
// and that signing out (or a session that ends) wipes the patient data kept on the device.
// add in a test for the dashboard page specifically bar chart & line chart
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { emptyDraft } from '../src/chartForm/chartState'
import { DRAFT_KEY, saveDraft } from '../src/chartForm/draft'
import formFields from './fixtures/formFields.json'
import { fetchSession, login, logout, type Permission, type Role, type Session } from '../src/auth/api'

vi.mock("@mui/x-charts/BarChart", () => ({ BarChart: () => <div /> }));
vi.mock("@mui/x-charts/LineChart", () => ({ LineChart: () => <div /> }));

const ALL: Permission[] = ['chart.create', 'chart.view', 'chart.append', 'insights.view', 'lookup.view', 'patient.search', 'user.invite', 'settings.manage']
const PERMISSIONS: Record<Role, Permission[]> = {
  admin: ALL,
  provider: ['chart.create', 'chart.view', 'chart.append', 'insights.view', 'lookup.view', 'patient.search'],
  board: ['insights.view', 'lookup.view'],
  trainee: ['chart.create', 'lookup.view', 'patient.search'],
}
const sessionFor = (role: Role, name: string | null = `Test ${role}`): Session => ({
  user: { user_id: 1, email: `${role}@example.test`, name, role, language_preferred: 'en' },
  permissions: PERMISSIONS[role],
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

type Handler = (init?: RequestInit) => Response | Promise<Response>
const calls: { method: string; path: string; body: unknown }[] = []

// Answers by "METHOD /path". Anything not listed is a 404, like the real server.
function server(handlers: Record<string, Handler>) {
  calls.length = 0
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ method, path: input, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const handler = handlers[`${method} ${input}`]
    return handler ? handler(init) : json({ error: 'not found' }, 404)
  }))
}

// What the chart form asks for when it opens, so its Resume / Discard banner can show
const formHandlers: Record<string, Handler> = {
  'GET /api/form/natures': () => json([]),
  'GET /api/form/fields': () => json(formFields),
  'GET /api/form/trauma-causes': () => json([]),
  'GET /api/form/staff': () => json([]),
  'GET /api/form/incident-number': () => json({ incident_number: 'RSC-20261201-ABC123' }),
}

const signedInAs = (role: Role, name?: string | null): Record<string, Handler> => ({
  'GET /api/auth/me': () => json(sessionFor(role, name)),
})

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

async function signIn(u: ReturnType<typeof userEvent.setup>, email = 'a@example.test', password = 'a long password') {
  await u.type(await screen.findByRole('textbox', { name: 'Email' }), email)
  await u.type(screen.getByLabelText('Password'), password)
  await u.click(screen.getByRole('button', { name: 'Sign In' }))
}

describe('when nobody is signed in', () => {
  it('shows the sign-in page, and nothing from the app', async () => {
    server({})
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open navigation menu' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open account menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Language and theme settings' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Theme' })).toBeInTheDocument()
    expect(calls.map((c) => c.path)).toEqual(['/api/auth/me'])
  })

  it('asks for an email, not a username', async () => {
    server({})
    render(<App />)

    expect(await screen.findByRole('textbox', { name: 'Email' })).toHaveAttribute('type', 'email')
    expect(screen.queryByRole('textbox', { name: 'Username' })).not.toBeInTheDocument()
  })

  it('switches the page to Spanish', async () => {
    const u = userEvent.setup()
    server({})
    render(<App />)

    await u.click(await screen.findByRole('switch', { name: 'English / Español' }))

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Correo electrónico' })).toBeInTheDocument()
  })

  it('lets the user change and persist the theme before signing in', async () => {
    const u = userEvent.setup()
    server({})
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Light' }))
    const loginCard = document.querySelector('.login-card')
    expect(loginCard).not.toBeNull()
    const lightBackground = getComputedStyle(loginCard!).backgroundColor

    await u.click(await screen.findByRole('button', { name: 'Dark' }))
    await waitFor(() => {
      expect(getComputedStyle(loginCard!).backgroundColor).not.toBe(lightBackground)
    })

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('rescate:theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says registration is by invitation and password reset is not available yet', async () => {
    const u = userEvent.setup()
    server({})
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Register' }))
    expect(screen.getByRole('status')).toHaveTextContent(/by invitation/i)
    await u.click(screen.getByRole('button', { name: 'Forgot Password?' }))
    expect(screen.getByRole('status')).toHaveTextContent(/not available yet/i)
  })
})

describe('signing in', () => {
  it('sends the email and password to the API, then shows the app', async () => {
    const u = userEvent.setup()
    server({ 'POST /api/auth/login': () => json(sessionFor('provider', 'Pat Provider')) })
    render(<App />)

    await signIn(u, '  Pat@Example.test ', 'a long password')

    expect(await screen.findByRole('heading', { level: 1, name: 'New Chart' })).toBeInTheDocument()
    const post = calls.find((c) => c.method === 'POST')
    expect(post).toEqual({ method: 'POST', path: '/api/auth/login', body: { email: 'Pat@Example.test', password: 'a long password' } })
    await u.click(screen.getByRole('button', { name: 'Open account menu' }))
    expect(screen.getByText('Pat Provider')).toBeInTheDocument()
  })

  it('switches to the language saved on the account after signing in', async () => {
    const u = userEvent.setup()
    const spanish = sessionFor('provider')
    spanish.user.language_preferred = 'es'
    server({ 'POST /api/auth/login': () => json(spanish) })
    render(<App />)

    await signIn(u)

    await screen.findByRole('button', { name: /cuenta/i })
    expect(document.documentElement.lang).toBe('es')
  })

  it('stores nothing about the session on the device', async () => {
    const u = userEvent.setup()
    server({ 'POST /api/auth/login': () => json(sessionFor('provider')) })
    render(<App />)

    await signIn(u)
    await screen.findByRole('heading', { level: 1, name: 'New Chart' })

    expect(JSON.stringify({ ...localStorage })).not.toContain('a long password')
    expect(Object.keys(localStorage).filter((k) => /session|token|auth/i.test(k))).toEqual([])
  })

  it('shows one message for a wrong email or password, and clears the password', async () => {
    const u = userEvent.setup()
    server({ 'POST /api/auth/login': () => json({ error: 'invalid_credentials' }, 401) })
    render(<App />)

    await signIn(u)

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled()
  })

  it.each([
    [429, { statusCode: 429 }, /Too many attempts/],
    [500, {}, /Something went wrong/],
  ])('explains a %i answer', async (status, body, message) => {
    const u = userEvent.setup()
    server({ 'POST /api/auth/login': () => json(body, status) })
    render(<App />)

    await signIn(u)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  it('says so when the server cannot be reached', async () => {
    const u = userEvent.setup()
    server({ 'POST /api/auth/login': () => { throw new TypeError('offline') } })
    render(<App />)

    await signIn(u)

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be reached/i)
  })

  it('disables the button while the request is out', async () => {
    const u = userEvent.setup()
    let finish: (r: Response) => void = () => {}
    server({ 'POST /api/auth/login': () => new Promise<Response>((resolve) => { finish = resolve }) })
    render(<App />)

    await signIn(u)

    expect(await screen.findByRole('button', { name: 'Signing in...' })).toBeDisabled()
    finish(json({ error: 'invalid_credentials' }, 401))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled())
  })
})

describe('when someone is already signed in', () => {
  it('skips the sign-in page and shows the app with their name', async () => {
    const u = userEvent.setup()
    server(signedInAs('admin', 'Ada Admin'))
    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: 'New Chart' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Open account menu' }))
    expect(screen.getByText('Ada Admin')).toBeInTheDocument()
  })

  it("opens in the language saved on the account, not English", async () => {
    const spanish = sessionFor('admin')
    spanish.user.language_preferred = 'es'
    server({ 'GET /api/auth/me': () => json(spanish) })
    render(<App />)

    await screen.findByRole('button', { name: /cuenta/i })
    expect(document.documentElement.lang).toBe('es')
  })

  it('falls back to the email when there is no name', async () => {
    const u = userEvent.setup()
    server(signedInAs('admin', null))
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Open account menu' }))
    expect(screen.getByText('admin@example.test')).toBeInTheDocument()
  })

  it('renders the invite page inside the authenticated app shell', async () => {
    const u = userEvent.setup()
    window.history.pushState({}, '', '/invite')
    server(signedInAs('admin', 'Ada Admin'))
    const { unmount } = render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Invite a user' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Open account menu' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Open navigation menu' }))
    expect(screen.getByRole('link', { name: 'Invite people' })).toHaveAttribute('href', '/invite')
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
    //expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()

    await u.click(screen.getByRole('button', { name: 'View Charts' }))
    expect(window.location.pathname).toBe('/')
    expect(window.location.search).toBe('?view=lookup')
    expect(await screen.findByRole('heading', { level: 1, name: 'Charts' })).toBeInTheDocument()

    unmount()
    server(signedInAs('admin', 'Ada Admin'))
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Charts' })).toBeInTheDocument()
  })

  it('does not expose the invite form to a signed-in user without invite permission', async () => {
    window.history.pushState({}, '', '/invite')
    server(signedInAs('provider'))
    render(<App />)

    expect(await screen.findByText('No Access')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Email' })).not.toBeInTheDocument()
  })
})

describe('what each role can reach', () => {
  async function openNav(role: Role) {
    const u = userEvent.setup()
    server(signedInAs(role))
    render(<App />)
    await u.click(await screen.findByRole('button', { name: 'Open navigation menu' }))
    return within(screen.getByRole('navigation', { name: 'Open navigation menu' }))
  }

  it('gives an admin every page, including inviting people', async () => {
    const nav = await openNav('admin')

    expect(nav.getByRole('button', { name: 'New Chart' })).toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'View Charts' })).toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'Insights' })).toBeInTheDocument()
    expect(nav.getByRole('link', { name: 'Invite people' })).toHaveAttribute('href', '/invite')
  })

  it('gives a provider charts and insights, but no invite link', async () => {
    const nav = await openNav('provider')

    expect(nav.getByRole('button', { name: 'New Chart' })).toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'View Charts' })).toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'Insights' })).toBeInTheDocument()
    expect(nav.queryByRole('link', { name: 'Invite people' })).not.toBeInTheDocument()
  })

  it('gives a trainee only the chart form', async () => {
    const nav = await openNav('trainee')

    expect(nav.getByRole('button', { name: 'New Chart' })).toBeInTheDocument()
    expect(nav.queryByRole('button', { name: 'View Charts' })).not.toBeInTheDocument()
    expect(nav.queryByRole('button', { name: 'Insights' })).not.toBeInTheDocument()
    expect(nav.queryByRole('link', { name: 'Invite people' })).not.toBeInTheDocument()
  })

  it('gives a board member no chart pages and opens them on insights', async () => {
    const nav = await openNav('board')

    expect(nav.queryByRole('button', { name: 'New Chart' })).not.toBeInTheDocument()
    expect(nav.queryByRole('button', { name: 'View Charts' })).not.toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'Insights' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Statistics Dashboard' })).toBeInTheDocument()
    expect(screen.queryByText(/no pages for your role/i)).not.toBeInTheDocument()
  })

  it('opens insights from the menu inside the signed-in app', async () => {
    const u = userEvent.setup()
    server(signedInAs('provider'))
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Open navigation menu' }))
    await u.click(screen.getByRole('button', { name: 'Insights' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Statistics Dashboard' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open account menu' })).toBeInTheDocument()
    expect(window.location.search).toBe('?view=insights')
    // The app's own language switch drives the page, so its separate picker is hidden
    expect(screen.queryByRole('combobox', { name: 'Language' })).not.toBeInTheDocument()
  })

  it('opens a trainee on the chart form', async () => {
    server(signedInAs('trainee'))
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: 'New Chart' })).toBeInTheDocument()
  })
})

describe('signing out', () => {
  it('ends the session on the server, shows the sign-in page, and wipes the last search from the device', async () => {
    const u = userEvent.setup()
    server({ ...signedInAs('admin'), 'POST /api/auth/logout': () => new Response(null, { status: 204 }) })
    localStorage.setItem('rescate:last-record', '{"patient":{}}')
    localStorage.setItem('rescate:theme', 'dark')
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Open account menu' }))
    await u.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/auth/logout')).toBe(true)
    expect(localStorage.getItem('rescate:last-record')).toBeNull()
    expect(localStorage.getItem('rescate:theme')).toBe('dark') // not patient data
    expect(screen.queryByText(/session ended/i)).not.toBeInTheDocument()
  })

  it('still signs out when the server cannot be reached', async () => {
    const u = userEvent.setup()
    server({ ...signedInAs('admin'), 'POST /api/auth/logout': () => { throw new TypeError('offline') } })
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Open account menu' }))
    await u.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument()
  })
})

describe('when the session ends while the app is open', () => {
  it('shows the sign-in page with a notice, and wipes the last search from the device', async () => {
    const u = userEvent.setup()
    server({ ...signedInAs('admin'), 'GET /api/charts/search?sort=date-desc&limit=25&offset=0': () => json({ error: 'unauthenticated' }, 401) })
    localStorage.setItem('rescate:last-record', '{"patient":{}}')
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Open navigation menu' }))
    await u.click(screen.getByRole('button', { name: 'View Charts' }))

    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/session ended/i)
    expect(localStorage.getItem('rescate:last-record')).toBeNull()
  })
})

describe('an unfinished chart', () => {
  const answerNothingElse = { ...formHandlers, 'POST /api/auth/login': () => json(sessionFor('admin')) }

  it('is offered again after signing out and back in as the same user', async () => {
    const u = userEvent.setup()
    server({ ...signedInAs('admin'), ...answerNothingElse, 'POST /api/auth/logout': () => new Response(null, { status: 204 }) })
    saveDraft(emptyDraft(), Date.now(), 1)
    render(<App />)
    expect(await screen.findByText(/unfinished chart/)).toBeInTheDocument()

    await u.click(screen.getByRole('button', { name: 'Open account menu' }))
    await u.click(screen.getByRole('button', { name: 'Logout' }))
    await signIn(u)

    expect(await screen.findByText(/unfinished chart/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Discard' })).toBeInTheDocument()
  })

  it('survives a session that ended, and is offered again after signing in', async () => {
    const u = userEvent.setup()
    server({ 'GET /api/auth/me': () => json({ error: 'unauthenticated' }, 401), ...answerNothingElse })
    saveDraft(emptyDraft(), Date.now(), 1)
    render(<App />)

    await signIn(u)

    expect(await screen.findByText(/unfinished chart/)).toBeInTheDocument()
  })

  it("is never offered to a different user, and is removed from the device", async () => {
    const u = userEvent.setup()
    server({ 'GET /api/auth/me': () => json({ error: 'unauthenticated' }, 401), ...answerNothingElse })
    saveDraft(emptyDraft(), Date.now(), 99)
    render(<App />)

    await signIn(u)

    await screen.findByRole('heading', { level: 1, name: 'New Chart' })
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toBeNull())
    expect(screen.queryByText(/unfinished chart/)).not.toBeInTheDocument()
  })

  it('can be discarded', async () => {
    const u = userEvent.setup()
    server({ ...signedInAs('admin'), ...formHandlers })
    saveDraft(emptyDraft(), Date.now(), 1)
    render(<App />)

    await u.click(await screen.findByRole('button', { name: 'Discard' }))

    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
    expect(screen.queryByText(/unfinished chart/)).not.toBeInTheDocument()
  })
})

describe('the login calls', () => {
  it('login: treats a 200 that is not a session as an error', async () => {
    server({ 'POST /api/auth/login': () => json({ nonsense: true }) })

    expect(await login('a@example.test', 'x')).toEqual({ ok: false, error: 'unknown' })
  })

  it('login: a 400 (an email that is not shaped like one) is a wrong sign-in', async () => {
    server({ 'POST /api/auth/login': () => json({ error: 'Bad Request' }, 400) })

    expect(await login('nope', 'x')).toEqual({ ok: false, error: 'invalid_credentials' })
  })

  it('fetchSession: returns nobody for a 401, a broken answer, or a server that is down', async () => {
    server({ 'GET /api/auth/me': () => json({ error: 'unauthenticated' }, 401) })
    expect(await fetchSession()).toBeNull()

    server({ 'GET /api/auth/me': () => json({ user: 'x' }) })
    expect(await fetchSession()).toBeNull()

    server({ 'GET /api/auth/me': () => { throw new TypeError('offline') } })
    expect(await fetchSession()).toBeNull()
  })

  it('logout: never throws', async () => {
    server({ 'POST /api/auth/logout': () => { throw new TypeError('offline') } })

    await expect(logout()).resolves.toBeUndefined()
  })
})
