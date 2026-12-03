// Author(s): Isabel Sullivan
// Start date: 2026-12-02
// Last updated: 2026-12-02
// P5: MVP
// Purpose: the addenda panel's connection to the API
// Notes and attachments on a submitted chart: list them, add a note, upload a
// file, and build the link to view a file. Every call goes to /api/

export type AddNoteError = 'chart_not_submitted' | "chart_not_found" | 'network_error' | 'unknown'
export type AddNoteResult = {ok: true, note_id: number}  | {ok: false; error: AddNoteError}
export type UploadError = | AddNoteError | 'file_too_large' | 'empty_file' | 'missing_file' | 'unsupported_file_type'
export type UploadResult = | {ok: true; attachment: {attachment_uuid: string; file_type: string; size_bytes: number}} | {ok: false; error: UploadError}

export interface Note {
    note_id: number
    chart_id: number
    user_id: number | null
    note: string
    reason: string
    date_added: string
}

export interface Attachment {
    attachment_uuid: string
    chart_id: number
    file_type: string | null
    original_name: string | null
    size_bytes: number | null
    uploaded_by: number | null
    uploaded_at: string
    time_captured: string | null
}

//Get helpers that throw on failure, the panel catches this and shows message
async function getJson<T>(path: string): Promise<T> {
    const response=  await fetch(`/apt${path}`)
    if(!response.ok){
        throw new Error(`Request failed (${response.status})`)
    }
    return (await response.json()) as T
}

// Reads error code from a failed response body
async function errorCode(response: Response): Promise<string> {
    try {
        const body = (await response.json()) as {error?: string}
        return body.error ?? 'unknown'
    } catch {
        return 'unknown'
    }
}

export function listNotes(chartId: number): Promise<Note[]> {
    return getJson<Note[]>(`/charts/${chartId}/notes`)
}

export function listAttachments(chartId: number): Promise<Attachment[]>{
    return getJson<Attachment[]>(`/charts/${chartId}/attachments`)
}

export function attachmentUrl(uuid: string): string {
    return `/api/attachments/${uuid}`
}

export async function addNote(chartId: number, note: string, reason: string): Promise<AddNoteResult> {
    let response: Response
    try {
        response = await fetch(`/api/charts/${chartId}/notes`, {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({note: note.trim(), reason: reason.trim()})
        })
    } catch {
        return {ok: false, error: 'network_error'}
    }
    if(response.ok) {
        const body = (await response.json()) as {note_id: number}
        return {ok: true, note_id: body.note_id}
    }
    const code = await errorCode(response)
    if(code === 'chart_not_submitted' || code === 'chart_not_found') {
        return {ok: false, error: code}
    }
    return {ok: false, error: 'unknown'}
}

export async function uploadAttachment(chartId: number, file: File): Promise<UploadResult> {
    const form = new FormData()
    form.append('file', file)
    let response: Response

    try {
        response = await fetch(`/api/charts/${chartId}/attachments`, {method: 'POST', body: form})
    } catch {
        return {ok: false, error: 'network_error'}
    }
    if(response.ok) {
        const body = (await response.json()) as {attachment_uuid: string, file_type: string; size_bytes: number}
        return {ok: true, attachment: body}
    }
    const code = await errorCode(response)
    const known: UploadError[] = ['chart_not_submitted', 'chart_not_found', 'file_too_large', 'unsupported_file_type', 'empty_file', 'missing_file']
    return {ok: false, error: (known as string[]).includes(code) ? (code as UploadError): 'unknown'}
}




