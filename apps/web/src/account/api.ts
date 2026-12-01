// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: the setup page's connection to the API (issue #12, FR3, FR4).
// Sends the form to POST /api/auth/setup 
// and turns the answer into ok, or an error code that copy.ts has a message for

export interface SetupForm {
    token: string
    name: string
    username: string
    phone: string
    password: string
}

export type SetupError = 'invalid_or_expired_link' | 'weak_password' | 'network_error' | 'unknown'
export type SetupResult = {ok: true} | {ok: false; error: SetupError}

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