// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: tests the invite page with a fake fetch
// what it sends, each answer, and the email check before sending

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InvitePage } from '../src/account/InvitePage'

let sent: { url: string; body: Record<string, unknown> }[]
let answer: () => Promise<Response>

beforeEach(() => {
    sent = []
    answer = async () => new Response(JSON.stringify({user_id: 7, resent: false}), {status: 201})
    vi.stubGlobal('fetch', async(url: string, init: RequestInit) => {
        sent.push({url, body: JSON.parse(String(init.body))})
        return answer()
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

async function invite(email: string, options: {role?: string; emailLanguage?: string}={}){
    const user = userEvent.setup()
    if(options.role){
        await user.click(screen.getByRole('combobox', {name: /role/i}))
        await user.click(within(screen.getByRole('listbox')).getByText(options.role))
    }
    if(options.emailLanguage){
        await user.click(screen.getByRole('combobox', {name: /email language/i}))
        await user.click(within(screen.getByRole('listbox')).getByText(options.emailLanguage))
    }
    if(email) {
        await user.type(screen.getByRole('textbox', {name: /email/i}), email)
    }
    await user.click(screen.getByRole('button', {name: /send invite/i}))
}

describe('InvitePage', {timeout: 15000}, () => {
    it('sends the invite and clears the email for the next one', async () => {
        render(<InvitePage language="en" />)
        await invite('new@example.com', {role: 'Trainee', emailLanguage: 'English'})

        expect(await screen.findByText(/invite sent to new@example.com/i)).toBeInTheDocument()
        expect(sent).toEqual([{url: '/api/users/invite', body: {email: 'new@example.com', role: 'trainee', language: 'en'}}])
        expect(screen.getByRole('textbox', {name: /email/i})).toHaveValue('')
    })

    it('defaults to a provider getting a Spanish email', async () => {
        render(<InvitePage language="en" />)
        await invite('new@example.com')

        expect(sent[0].body).toMatchObject({ role: 'provider', language: 'es' })
    })

    it('says when an unfinished invite got a new link', async () => {
        answer = async () => new Response(JSON.stringify({ user_id: 7, resent: true }), { status: 200 })
        render(<InvitePage language="en" />)
        await invite('again@example.com')

        expect(await screen.findByText(/already invited but never finished setup/i)).toBeInTheDocument()
    })

    it('says when the email already has an account', async () => {
        answer = async () => new Response(JSON.stringify({ error: 'email_taken' }), { status: 409 })
        render(<InvitePage language="en" />)
        await invite('taken@example.com')

        expect(await screen.findByText(/already has an account/i)).toBeInTheDocument()
    })

    it.each([['an empty email', ''], ['an email with no domain', 'nobody@']])(
    'checks %s before sending', async (_label, email) => {
      render(<InvitePage language="en" />)
      await invite(email)

      expect(screen.getByText(/valid email address/i)).toBeInTheDocument()
      expect(sent).toHaveLength(0)
    })

    it('switches to Spanish', async () => {
    const { rerender } = render(<InvitePage language="en" />)
    rerender(<InvitePage language="es" />)

    expect(screen.getByRole('heading', { name: /invitar a un usuario/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /enviar invitación/i })).toBeInTheDocument()
    })

    it('says when the server cannot be reached', async () => {
    answer = async () => { throw new TypeError('Failed to fetch') }
    render(<InvitePage language="en" />)
    await invite('new@example.com')

    expect(await screen.findByText(/could not be reached/i)).toBeInTheDocument()
  })

  it('asks for an admin sign-in when nobody is signed in (401)', async () => {
    answer = async () => new Response(JSON.stringify({ error: 'unauthenticated' }), { status: 401 })
    render(<InvitePage language="en" />)
    await invite('new@example.com')

    expect(await screen.findByText(/sign in as an admin first/i)).toBeInTheDocument()
  })

  it('says only an admin can invite when someone else is signed in (403)', async () => {
    answer = async () => new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 })
    render(<InvitePage language="en" />)
    await invite('new@example.com')

    expect(await screen.findByText(/only an admin can invite/i)).toBeInTheDocument()
  })
})