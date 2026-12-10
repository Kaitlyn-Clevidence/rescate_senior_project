import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PasswordResetPage } from '../src/account/PasswordResetPage'

const PASSWORD = 'a much stronger password'

let sent: { url: string; body: Record<string, unknown> }[]
let answer: () => Promise<Response>

beforeEach(() => {
  sent = []
  answer = async () => new Response(null, { status: 204 })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) })
    return answer()
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PasswordResetPage request form', () => {
  it('sends a reset request and shows a non-enumerating confirmation', async () => {
    render(<PasswordResetPage request token={null} />)
    await userEvent.setup().type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com')
    await userEvent.setup().click(screen.getByRole('button', { name: /send reset link/i }))

    expect(await screen.findByText(/if an account exists for person@example.com/i)).toBeInTheDocument()
    expect(sent).toEqual([{
      url: '/api/auth/password-reset/request',
      body: { email: 'person@example.com' },
    }])
  })

  it('validates the email before sending a request', async () => {
    render(<PasswordResetPage request token={null} />)
    await userEvent.setup().type(screen.getByRole('textbox', { name: /email/i }), 'not-an-email')
    await userEvent.setup().click(screen.getByRole('button', { name: /send reset link/i }))

    expect(screen.getByText(/valid email address/i)).toBeInTheDocument()
    expect(sent).toHaveLength(0)
  })

  it('links back to login below the reset request button', () => {
    render(<PasswordResetPage request token={null} />)

    const buttons = screen.getAllByRole('link')
    expect(buttons.map((button) => button.textContent)).toEqual(['Back to login'])
    expect(buttons[0]).toHaveAttribute('href', '/')
  })
})

describe('PasswordResetPage reset form', () => {
  it('requires a strong matching password before submitting', async () => {
    render(<PasswordResetPage request={false} token="abc123" />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/^new password/i), 'short')
    await user.type(screen.getByLabelText(/^confirm new password/i), 'different')
    await user.click(screen.getByRole('button', { name: /save new password/i }))

    expect(screen.getByText(/at least 12 characters/i)).toBeInTheDocument()
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument()
    expect(sent).toHaveLength(0)
  })

  it('submits the token and new password, then links back to sign in', async () => {
    render(<PasswordResetPage request={false} token="abc123" />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/^new password/i), PASSWORD)
    await user.type(screen.getByLabelText(/^confirm new password/i), PASSWORD)
    await user.click(screen.getByRole('button', { name: /save new password/i }))

    expect(await screen.findByText(/your password has been changed/i)).toBeInTheDocument()
    expect(sent).toEqual([{
      url: '/api/auth/password-reset/complete',
      body: { token: 'abc123', password: PASSWORD },
    }])
    expect(screen.getByRole('link', { name: /go to sign in/i })).toHaveAttribute('href', '/')
  })

  it('shows when the reset link is invalid or expired', async () => {
    answer = async () => new Response(JSON.stringify({ error: 'invalid_or_expired_link' }), { status: 400 })
    render(<PasswordResetPage request={false} token="abc123" />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/^new password/i), PASSWORD)
    await user.type(screen.getByLabelText(/^confirm new password/i), PASSWORD)
    await user.click(screen.getByRole('button', { name: /save new password/i }))

    expect(await screen.findByText(/expired or was already used/i)).toBeInTheDocument()
  })

  it('asks for a reset link when no token is present', () => {
    render(<PasswordResetPage request={false} token={null} />)

    expect(screen.getByText(/needs the link from your password reset email/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save new password/i })).not.toBeInTheDocument()
  })
})
