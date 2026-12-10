// Author(s): Kaitlyn Clevidence
// Start date: 2026-11-07
// Last updated: 2026-11-28
// P5: MVP
// Purpose: tests the web app using a fake API and localStorage; 

import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppContent } from '../src/App'
import type { Session } from '../src/auth/api'
import { useThemePreference } from '../src/theme/useThemePreference'

const chart = {
  chart_id: 2,
  incident_number: 'RSC-20240220-ABC123',
  encounter_date: '2024-02-20T12:00:00.000Z',
  nature_of_call: 'Vehicle Accident',
  patient_name: 'Aidan Madonna',
}

// These tests are about the app once someone is signed in (the sign-in flow is in auth.test.tsx),
// so they render AppContent with an admin session, who may use every page
const adminSession: Session = {
  user: { user_id: 1, email: 'admin@example.test', name: 'Test Admin', role: 'admin', language_preferred: 'en' },
  permissions: ['chart.create', 'chart.view', 'chart.append', 'insights.view', 'user.invite', 'settings.manage'],
}
function App() {
  const [language, setLanguage] = useState<'en' | 'es'>('en')
  const { theme, setTheme } = useThemePreference()
  return (
    <AppContent
      session={adminSession}
      language={language}
      onLanguageChange={setLanguage}
      theme={theme}
      onThemeChange={setTheme}
      onLogout={() => {}}
    />
  )
}


function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const fetchMock = vi.fn()
function mockRoutes(routes: Record<string, () => Response>) {
  fetchMock.mockImplementation(async (url: string) =>
    routes[url] ? routes[url]() : json({ error: 'not found' }, 404),
  )
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  // Picking a page from the menu writes ?view=... into the URL; start each test clean
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function renderLookupPage() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }))
  fireEvent.click(screen.getByRole('button', { name: 'View Charts' }))
}

describe('initial page', () => {
  it('opens the new-chart page first', async () => {
    mockRoutes({})
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'New Chart' })).toBeInTheDocument()
    expect(await screen.findByText('The form could not load.')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Look up by' })).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/form/natures', expect.anything())
  })
})

describe('navigation menus', () => {
  it('links to existing sections', async () => {
    const user = userEvent.setup()
    render(<App />)

    const navigationTrigger = screen.getByRole('button', { name: 'Open navigation menu' })
    await user.click(navigationTrigger)

    const navigation = screen.getByRole('navigation', { name: 'Open navigation menu' })
    expect(navigation).toHaveAttribute('data-state', 'open')
    //expect(within(navigation).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
    expect(within(navigation).getByRole('button', { name: 'New Chart' })).toBeEnabled()
    expect(within(navigation).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
    expect(within(navigation).getByRole('button', { name: 'Insights' })).toBeEnabled()

    await user.click(within(navigation).getByRole('button', { name: 'New Chart' }))
    expect(screen.getByRole('heading', { level: 1, name: 'New Chart' })).toBeInTheDocument()

    await user.click(navigationTrigger)
    expect(navigation).toHaveAttribute('data-state', 'open')
    await user.click(within(navigation).getByRole('button', { name: 'View Charts' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Charts' })).toBeInTheDocument()
    expect(document.title).toBe('Charts')
    expect(navigationTrigger).toHaveAttribute('aria-expanded', 'false')
    expect(navigation).toHaveAttribute('data-state', 'closing')
    expect(navigation).toHaveAttribute('aria-hidden', 'true')

    await user.click(screen.getByRole('button', { name: 'Open account menu' }))
    expect(screen.getByText('Test Admin')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('button', { name: 'Logout' })).toBeEnabled()

    await user.click(navigationTrigger)
    await user.click(within(navigation).getByRole('button', { name: 'New Chart' }))
    expect(screen.getByRole('heading', { level: 1, name: 'New Chart' })).toBeInTheDocument()
  })
})

const detail = {
  chart_id: 2,
  call_type: 'clinic',
  nature_of_call: 'bp_check',
  encounter_date: '2024-02-20T12:00:00.000Z',
  narrative: 'Detailed narrative text',
  created_by_name: 'Demo Provider One',
  patient: { first_name: 'Aidan', birth_date: '1985-08-20' },
  clinic: { reason_for_visit: 'pressure check' },
  sections: { vitals: [{ heart_rate: 77 }] },
}
const natureList = [{ code: 'bp_check', label_en: 'B/P check', label_es: 'Control de presión', has_short_form: true, call_types: ['clinic'] }]

describe('language switch', () => {
  it('is one switch, off for English', () => {
    render(<App />)

    const toggle = screen.getByRole('switch', { name: 'English / Español' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryAllByRole('switch')).toHaveLength(1)
    const preferences = screen.getByRole('navigation', { name: 'Language and theme settings' })
    expect(preferences).toContainElement(toggle)
    expect(within(preferences).getByRole('group', { name: 'Theme' })).toBeInTheDocument()
    expect(preferences.closest('.topbar')).not.toBeNull()
  })

  it('switches the page to Spanish and back', async () => {
    const user = userEvent.setup()
    render(<App />)
    const toggle = screen.getByRole('switch')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('heading', { level: 1, name: 'Nuevo expediente' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('es')
    expect(document.title).toBe('Nuevo expediente')

    await user.click(toggle)

    expect(screen.getByRole('heading', { level: 1, name: 'New Chart' })).toBeInTheDocument()
    expect(document.title).toBe('New Chart')
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('theme toggle', () => {
  it('starts on Auto with no forced theme', () => {
    render(<App />)

    expect(screen.getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).not.toHaveAttribute('data-theme')
  })

  it('forces dark, then light, then back to auto, and remembers the choice', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('rescate:theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Light' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(localStorage.getItem('rescate:theme')).toBe('light')

    await user.click(screen.getByRole('button', { name: 'Auto' }))
    expect(document.documentElement).not.toHaveAttribute('data-theme')
    expect(localStorage.getItem('rescate:theme')).toBeNull()
  })

  it('restores a saved theme on load', () => {
    localStorage.setItem('rescate:theme', 'dark')

    render(<App />)

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('ignores a garbage saved theme', () => {
    localStorage.setItem('rescate:theme', 'purple')

    render(<App />)

    expect(document.documentElement).not.toHaveAttribute('data-theme')
  })

  it('labels the group in Spanish', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('switch'))

    expect(screen.getByRole('group', { name: 'Tema' })).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Tema' })).getByRole('button', { name: 'Oscuro' })).toBeInTheDocument()
  })
})

describe('opening a chart from the list', () => {
  it('shows every detail of a listed chart in a window, then closes it', async () => {
    mockRoutes({
      '/api/charts/search?sort=date-desc&limit=25&offset=0': () => json({ items: [chart], total: 1 }),
      '/api/charts/2/detail': () => json(detail),
      '/api/form/natures': () => json(natureList),
    })
    const user = userEvent.setup()
    renderLookupPage()

    await user.click(await screen.findByRole('button', { name: 'Open chart RSC-20240220-ABC123' }))

    const dialog = await screen.findByRole('dialog', { name: /Saved chart #2/ })
    expect(await within(dialog).findByText('Detailed narrative text')).toBeInTheDocument()
    expect(within(dialog).getByText('Vital signs')).toBeInTheDocument()
    expect(within(dialog).getByText('Demo Provider One')).toBeInTheDocument()
    await within(dialog).findByText('B/P check')

    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('button', { name: 'Open chart RSC-20240220-ABC123' })).toBeInTheDocument() // the list is still there
  })

  it('says so when the chart cannot be loaded, and works in Spanish', async () => {
    mockRoutes({
      '/api/charts/search?sort=date-desc&limit=25&offset=0': () => json({ items: [chart], total: 1 }),
      '/api/charts/2/detail': () => json({ error: 'demo_mode_disabled' }, 403),
    })
    const user = userEvent.setup()
    renderLookupPage()
    await user.click(screen.getByRole('switch'))

    expect(await screen.findByRole('heading', { level: 1, name: 'Expedientes' })).toBeInTheDocument()
    expect(await screen.findByText('Mostrando 1 de 1 expedientes')).toBeInTheDocument()
    expect(screen.getByText('20 feb 2024')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Abrir expediente RSC-20240220-ABC123' }))

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('No se pudo cargar el expediente guardado.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cerrar' })).toBeInTheDocument()
  })
})

describe('browsing the list of charts', () => {
  const row = (id: number, name: string, nature: string) =>
    ({ chart_id: id, incident_number: `INC-${id}`, encounter_date: '2026-11-20T10:00:00', nature_of_call: nature, patient_name: name, estimated_age: 8 })
  const searchCalls = () =>
    fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/charts/search'))

  function openList(handler: (params: URLSearchParams) => Response) {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/charts/search')) return handler(new URL(url, 'http://x').searchParams)
      return json({ error: 'not found' }, 404)
    })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'View Charts' }))
  }

  it('shows the first page, and sends the search to the server after a pause in typing', async () => {
    const user = userEvent.setup()
    openList((p) =>
      p.get('q') === 'trauma'
        ? json({ items: [row(2, 'Ana Lopez', 'Trauma')], total: 1 })
        : json({ items: [row(1, 'Jose Hernandez', 'Medical'), row(2, 'Ana Lopez', 'Trauma')], total: 2 }),
    )

    expect(await screen.findByText('Showing 2 of 2 charts')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'trauma')
    expect(await screen.findByText('Showing 1 of 1 charts')).toBeInTheDocument()
    // typed letter by letter, but only the pause produced a request
    expect(searchCalls().filter((url) => url.includes('q='))).toHaveLength(1)
  })

  it('sends the sort and the date range', async () => {
    const user = userEvent.setup()
    openList(() => json({ items: [row(1, 'Jose Hernandez', 'Medical')], total: 1 }))
    await screen.findByText('Showing 1 of 1 charts')

    await user.selectOptions(screen.getByLabelText('Sort by'), 'name-asc')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-01' } })

    await waitFor(() => expect(searchCalls().at(-1)).toContain('from=2026-11-01'))
    const last = new URL(searchCalls().at(-1)!, 'http://x').searchParams
    expect(last.get('sort')).toBe('name-asc')
    expect(last.get('from')).toBe('2026-11-01')
    expect(last.get('offset')).toBe('0')
  })

  it('loads more pages onto the list', async () => {
    const user = userEvent.setup()
    openList((p) =>
      p.get('offset') === '0'
        ? json({ items: [row(1, 'Jose Hernandez', 'Medical')], total: 2 })
        : json({ items: [row(2, 'Ana Lopez', 'Trauma')], total: 2 }),
    )
    expect(await screen.findByText('Showing 1 of 2 charts')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Load more' }))

    expect(await screen.findByText('Showing 2 of 2 charts')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open chart INC-1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open chart INC-2' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('shows the incident number, never the chart id', async () => {
    openList(() => json({ items: [row(7, 'Ana Lopez', 'Trauma'), { ...row(8, 'Beto Ramos', 'Medical'), incident_number: null }], total: 2 }))

    expect(await screen.findByText('INC-7')).toBeInTheDocument()
    expect(screen.queryByText(/#7\b/)).toBeNull()
    expect(screen.queryByText('7')).toBeNull()
    expect(screen.queryByText('8')).toBeNull()
  })

  it('opens a chart', async () => {
    const user = userEvent.setup()
    openList(() => json({ items: [row(2, 'Ana Lopez', 'Trauma')], total: 1 }))
    await user.click(await screen.findByRole('button', { name: 'Open chart INC-2' }))
    expect(fetchMock).toHaveBeenCalledWith('/api/charts/2/detail', expect.anything())
  })

  it('says when nothing matches, and when the dates are backwards without asking the server', async () => {
    const user = userEvent.setup()
    openList(() => json({ items: [], total: 0 }))
    expect(await screen.findByText('There are no charts yet.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } })
    expect(await screen.findByText('No charts match.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-01' } })
    expect(await screen.findByText('The start date is after the end date')).toBeInTheDocument()
    expect(searchCalls().some((url) => url.includes('from=2026-12-01') && url.includes('to=2026-11-01'))).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  })

  it('shows an error when the list cannot be loaded', async () => {
    openList(() => json({ error: 'boom' }, 500))
    expect(await screen.findByText('Unable to load the list of charts')).toBeInTheDocument()
  })
  it('shows the nav bar on the admin settings page', async () => {
    window.history.pushState(null, '', '/admin/settings')
    mockRoutes({ '/api/admin/users': () => json({ users: [] }) })
    const settingsSession: Session = { ...adminSession, permissions: [...adminSession.permissions, 'user.manage'] }
    try {
      render(<AppContent session={settingsSession} language="en" onLanguageChange={() => {}} theme="system" onThemeChange={() => {}} onLogout={() => {}} />)

      expect(await screen.findByRole('heading', { level: 1, name: 'Admin settings' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open account menu' })).toBeInTheDocument()
    } finally {
      window.history.pushState(null, '', '/')
    }
  })

  it('shows the nav bar on the user settings page, in the language picked', async () => {
    window.history.pushState(null, '', '/settings')
    mockRoutes({
      '/api/account/settings': () => json({ settings: { email: 'nina@x.org', name: 'Nina', role: 'provider', language: 'en' } }),
    })
    const providerSession: Session = { ...adminSession, permissions: ['chart.view', 'settings.view'] }
    try {
      const { rerender } = render(<AppContent session={providerSession} language="en" onLanguageChange={() => {}} theme="system" onThemeChange={() => {}} onLogout={() => {}} />)

      expect(await screen.findByRole('heading', { level: 1, name: 'My settings' })).toBeInTheDocument()
      expect(await screen.findByText('nina@x.org')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open account menu' })).toBeInTheDocument()

      rerender(<AppContent session={providerSession} language="es" onLanguageChange={() => {}} theme="system" onThemeChange={() => {}} onLogout={() => {}} />)
      expect(await screen.findByRole('heading', { level: 1, name: 'Mis Ajustes' })).toBeInTheDocument()
    } finally {
      window.history.pushState(null, '', '/')
    }
  })

  it('does not open user settings for someone without the settings permission', async () => {
    window.history.pushState(null, '', '/settings')
    try {
      render(<AppContent session={{ ...adminSession, permissions: [] }} language="en" onLanguageChange={() => {}} theme="system" onThemeChange={() => {}} onLogout={() => {}} />)
      expect(await screen.findByText('No Access')).toBeInTheDocument()
    } finally {
      window.history.pushState(null, '', '/')
    }
  })
})
