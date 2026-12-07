// Author(s): Isabel Sullivan
// Start date: 2026-12-02
// Last updated: 2026-12-02
// P5: MVP
// Purpose: tests the addenda panel with a fake fetch
// loading notes/attachments, adding a note, uploading a file, and each error

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChartAddenda } from '../src/addenda/ChartAddenda'

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status })
}

let notes: unknown[]
let attachments: unknown[]
let addAnswer: () => Promise<Response>
let uploadAnswer: () => Promise<Response>
let posted: {url: string; body: unknown}[]

beforeEach(() => {
    notes = []
    attachments = []
    posted = []
    addAnswer = async () => json({note_id: 1}, 201)
    uploadAnswer = async()=> json({attachment_uuid: 'u1', file_type: 'image/jpeg', size_bytes: 5}, 201)

    vi.stubGlobal('fetch', async(url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        if(url.endsWith('/notes') && method === 'GET'){
            return json(notes)
        }
        if(url.endsWith('/attachments') && method === 'POST'){
            posted.push({url, body: init?.body})
            return uploadAnswer()
        }
        if(url.endsWith('/notes') && method === 'POST'){
            posted.push({url, body: JSON.parse(String(init?.body))})
            return addAnswer()
        }
        if(url.endsWith('/attachments') && method === 'GET'){
            return json(attachments)
        }
        throw new Error(`unexpected ${method} ${url}`)
    })
})

afterEach(()=> {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('ChartAddenda',{timeout: 15000}, ()=>{
    it('shows existing notes and attachments', async()=>{
        notes = [{note_id: 1, chart_id: 2, user_id: null, note: 'Patient wound infected', reason: 'image needed', date_added: '2026-11-15T19:00:00Z'}]
        attachments = [{attachment_uuid: 'abc', chart_id: 2, file_type: 'image/jpeg', original_name: 'wound.jpg', size_bytes: 2048, uploaded_by: null, time_captured: null, uploaded_at: '2026-11-15T19:00:00Z'}]
        render(<ChartAddenda chartId = {2} language = "en"/>)

        expect (await screen.findByText(/patient wound infected/i)).toBeInTheDocument()
        const link = await screen.findByRole('link', {name: /view/i})
        expect(link).toHaveAttribute('href', '/api/attachments/abc')
        expect(screen.getByText(/wound\.jpg/i)).toBeInTheDocument()
    })

    it('adds a note, sends it, and refreshes the list', async()=>{
        const user = userEvent.setup()
        render(<ChartAddenda chartId={3} language = "en"/>)
        await user.type(screen.getByLabelText(/^note/i), 'Reviewed x-ray')
        await user.type(screen.getByLabelText(/^reason/i), 'New result')
        notes = [{note_id: 2, chart_id: 3, user_id: null, note: 'Reviewed x-ray', reason: 'New result', date_added: '2026-12-02T18:00:00Z'}]
        await user.click(screen.getByRole('button', {name: /add note/i}))
        
        expect(await screen.findByText(/reviewed x-ray/i)).toBeInTheDocument()
        expect(posted[0]).toEqual({url: `/api/charts/3/notes`, body: {note: 'Reviewed x-ray', reason: 'New result'}})
    })

    it('uploads a file and refreshes the list of attachments', async()=>{
        const user = userEvent.setup()
        const {container} = render(<ChartAddenda chartId = {3} language="en"/>)
        await screen.findByText(/no attachments yet/i)
        const file = new File(['hi'], 'wound.jpg', {type: 'image/jpeg'})
        const input = container.querySelector('input[type="file"]') as HTMLInputElement
        await user.upload(input, file)

        attachments = [{attachment_uuid: 'a1', chart_id: 3, file_type: 'image/jpeg', original_name: 'wound.jpg', size_bytes: 5, uploaded_by: null, time_captured: null, uploaded_at: '2026-12-02T18:00:00Z'}]
        await user.click(screen.getByRole('button', {name: /^upload/i}))
        
        expect (await screen.findByRole('link', {name: /view/i})).toBeInTheDocument()
        expect(posted[0].url).toBe('/api/charts/3/attachments')
        expect(posted[0].body).toBeInstanceOf(FormData)
    })

    it('explains when the chart has not been submitted and hides the forms', async()=> {
        const user = userEvent.setup()
        addAnswer = async()=> json({error: 'chart_not_submitted'}, 409)
        render(<ChartAddenda chartId={3} language = "en"/>)
        await screen.findByText(/no notes yet/i)
        await user.type(screen.getByLabelText(/^note/i), 'note')
        await user.type(screen.getByLabelText(/^reason/i), 'review')
        await user.click(screen.getByRole('button', {name: /add note/i}))

        expect (await screen.findByText(/once the chart has been submitted/i)).toBeInTheDocument()
        expect (screen.queryByRole('button', {name: /add note/i})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: /^upload/i})).not.toBeInTheDocument()

    })

    it('shows a load error if the lists fail to load', async()=>{
        vi.stubGlobal('fetch', async()=> new Response(null, {status: 500}))
        render(<ChartAddenda chartId={3} language="en"/>)

        expect (await screen.findByText(/unable to load notes and attachments/i)).toBeInTheDocument()
    })
})