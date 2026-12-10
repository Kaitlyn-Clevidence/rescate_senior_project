// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: account pages' connection to invite, setup, and password reset API routes

export interface SetupForm {
    token: string
    name: string
    username: string
    phone: string
    password: string
}

export interface InviteForm {
    email: string
    role: 'admin' | 'provider' | 'board' | 'trainee'
    language: 'en' | 'es'
}

export type SetupError = 'invalid_or_expired_link' | 'weak_password' | 'network_error' | 'unknown'
export type SetupResult = {ok: true} | {ok: false; error: SetupError}
export type InviteError = 'email_taken' | 'invalid_email' | 'not_logged_in' | 'not_allowed' | 'network_error' | 'unknown'
export type InviteResult = {ok: true; resent: boolean} | {ok: false; error: InviteError}
export type PasswordResetRequestError = 'network_error' | 'rate_limited' | 'unknown'
export type PasswordResetError = 'invalid_or_expired_link' | 'weak_password' | 'network_error' | 'rate_limited' | 'unknown'
export type PasswordResetRequestResult = {ok: true} | {ok: false; error: PasswordResetRequestError}
export type PasswordResetResult = {ok: true} | {ok: false; error: PasswordResetError}

export async function requestPasswordReset(email: string): Promise<PasswordResetRequestResult> {
    let response: Response
    try {
        response = await fetch('/api/auth/password-reset/request', {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({email: email.trim()}),
        })
    } catch {
        return {ok: false, error: 'network_error'}
    }

    if (response.ok) return {ok: true}
    if (response.status === 429) return {ok: false, error: 'rate_limited'}
    return {ok: false, error: 'unknown'}
}

export async function completePasswordReset(token: string, password: string): Promise<PasswordResetResult> {
    let response: Response
    try {
        response = await fetch('/api/auth/password-reset/complete', {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({token, password}),
        })
    } catch {
        return {ok: false, error: 'network_error'}
    }

    if (response.ok) return {ok: true}
    if (response.status === 429) return {ok: false, error: 'rate_limited'}

    let code: unknown
    try {
        code = ((await response.json()) as {error?: unknown}).error
    } catch {
        return {ok: false, error: 'unknown'}
    }
    if (code === 'invalid_or_expired_link' || code === 'weak_password') {
        return {ok: false, error: code}
    }
    return {ok: false, error: 'unknown'}
}

export async function completeSetup(form: SetupForm): Promise<SetupResult> {
    let response: Response
    try {
        response = await fetch('/api/auth/setup', {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({
                token: form.token,
                name: form.name.trim(),
                username: form.username.trim() || null,
                phone: form.phone.trim() || null,
                password: form.password
            }),
        })
    } catch {
        return {ok: false, error: 'network_error'}
    }

    if(response.ok){
        return {ok: true}
    }

    let code: unknown
    try {
        code = ((await response.json()) as {error?: unknown}).error
    } catch {

    }
    if (code === 'invalid_or_expired_link' || code === 'weak_password'){
        return {ok: false, error: code}
    }
    return {ok: false, error: 'unknown'  }
}

// Sends POST /api/users/invite. 201 = new invite, 200 = invited before but never finished setup, so a new link was sent
export async function sendInvite(form: InviteForm): Promise<InviteResult> {
    let response: Response
    try {
        response = await fetch('/api/users/invite', {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({ email: form.email.trim(), role: form.role, language: form.language }),
        })
    } catch {
        return {ok: false, error: 'network_error'}
    }

    if (response.ok) {
        return {ok: true, resent: response.status === 200}
    }
    if (response.status === 409) {
        return {ok: false, error: 'email_taken'}
    }
    // 401: nobody is signed in. 403: signed in, but not as an admin
    if (response.status === 401) {
        return {ok: false, error: 'not_logged_in'}
    }
    if (response.status === 403) {
        return {ok: false, error: 'not_allowed'}
    }
    // 400 means the request didn't pass the routes checks
    if (response.status === 400) {
        return {ok: false, error: 'invalid_email'}
    }
    return {ok: false, error: 'unknown'}
}