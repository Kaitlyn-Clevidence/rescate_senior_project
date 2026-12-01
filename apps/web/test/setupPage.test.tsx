// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: tests the account setup page with a fake fetch
// what it checks before sending, what it sends, and each answer

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SetupPage } from '../src/account/SetupPage'

const PASSWORD = 'rescate is the best'

let sent: {url: string; body: Record<string, unknown>}[]
let answer: () => Promise<Response>

beforeEach(() => {
    sent = []
    answer = async () => new Response(null, {status: 204})
    vi.stubGlobal('fetch', async(url: string, init: RequestInit) => {
        sent.push({url, body: JSON.parse(String(init.body))})
        return answer()
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

function errorAnswer(code: string){
    return async () => new Response(JSON.stringify({error: code}), {status: 400})
}

async function fillForm(options: {name?: string, password?: string, confirm?: string; username?: string}={}) {
    const user = userEvent.setup()
    const name = options.name ?? 'Izzy Sullivan'
    if (name) {
        await user.type(screen.getByLabelText(/full name/i), name)
    }
    if (options.username) {
        await user.type(screen.getByLabelText(/username/i), options.username)
    }
    await user.type(screen.getByLabelText(/^password/i), options.password ?? PASSWORD)
    await user.type(screen.getByLabelText(/confirm password/i), options.confirm ?? options.password ?? PASSWORD)
    await user.click(screen.getByRole('button', { name: /finish setup/i }))
}

describe('SetupPage', () => {
  it('asks for the email link when there is no token', () => {
    render(<SetupPage token={null} />)

    expect(screen.getByText(/needs the link from your invite email/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /finish setup/i })).not.toBeInTheDocument()
  })

  it('shows what is wrong with each field and sends nothing', async () => {
    render(<SetupPage token="abc123" />)
    await fillForm({ name: '', password: 'short', confirm: 'different' })

    expect(screen.getByText(/please enter your full name/i)).toBeInTheDocument()
    expect(screen.getByText(/must be at least 12 characters/i)).toBeInTheDocument()
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument()
    expect(sent).toHaveLength(0)
  })

  it('explains an expired or used link', async () => {
    answer = errorAnswer('invalid_or_expired_link')
    render(<SetupPage token="abc123" />)
    await fillForm()

    expect(await screen.findByText(/expired or was already used/i)).toBeInTheDocument()
  })

it('shows a weak password from the server under the password field', async () => {
    answer = errorAnswer('weak_password')
    render(<SetupPage token="abc123" />)
    await fillForm()

    expect(await screen.findByText(/must be at least 12 characters/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows a general message for any other failure', async () => {
    answer = async () => new Response(null, { status: 500 })
    render(<SetupPage token="abc123" />)
    await fillForm()

    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument()
  })

  it('switches to Spanish', async () => {
    render(<SetupPage token="abc123" />)
    await userEvent.setup().click(screen.getByRole('switch'))

    expect(screen.getByRole('heading', { name: /configure su cuenta/i })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('es')
  })

  it('starts in Spanish when the browser is set to Spanish', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-MX')
    render(<SetupPage token="abc123" />)

    expect(screen.getByRole('heading', { name: /configure su cuenta/i })).toBeInTheDocument()
  })

  it('sends the form and shows that the account is ready', async () => {
    render(<SetupPage token="abc123" />)
    await fillForm({ username: 'izzy' })

    expect(await screen.findByText(/your account is ready/i)).toBeInTheDocument()
    expect(sent).toEqual([{
      url: '/api/auth/setup',
      body: { token: 'abc123', name: 'Izzy Sullivan', username: 'izzy', phone: null, password: PASSWORD },
    }])
  })

  it('says when the server cannot be reached', async () => {
    answer = async () => { throw new TypeError('Failed to fetch') }
    render(<SetupPage token="abc123" />)
    await fillForm()

    expect(await screen.findByText(/could not be reached/i)).toBeInTheDocument()
  })
})
