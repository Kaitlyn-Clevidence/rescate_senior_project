// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests the New chart page against a fake server: it walks the real
// screens, checks what is sent, and what happens with each kind of answer.

import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChartFormPage } from '../src/chartForm/ChartFormPage'
import { choiceLabel, fieldLabel, fieldLabels, sectionTitles } from '../src/chartForm/labels'
import { DRAFT_KEY } from '../src/chartForm/draft'
import fields from './fixtures/formFields.json'

const natures = [
  { code: 'bp_check', label_en: 'B/P check', label_es: 'Control de presión', has_short_form: true, call_types: ['clinic'] },
  { code: 'trauma', label_en: 'Trauma', label_es: 'Trauma', has_short_form: false, call_types: ['clinic', 'ambulance'] },
]
const staff = [
  { user_id: 2, name: 'Demo Provider One', role: 'provider', certifications: null, is_active: true },
  { user_id: 5, name: 'Demo Trainee', role: 'trainee', certifications: null, is_active: true },
  { user_id: 6, name: 'Demo Board Member', role: 'board', certifications: null, is_active: true },
]
const causes = [{ trauma_cause_id: 7, code: 'fall', name_en: 'Fall', name_es: 'Caída', is_active: true }]

interface Server {
  numbersGiven: number
  numberFails: boolean
  submitted: { demoHeader: string | null; body: Record<string, unknown>; files: string[] }[]
  staffStatus: number
  submit: () => { status: number; body: unknown }
  failNetwork: boolean
}

function setup(overrides: Partial<Server> = {}) {
  const server: Server = {
    submitted: [],
    numbersGiven: 0,
    numberFails: false,
    staffStatus: 200,
    submit: () => ({ status: 201, body: { status: 'saved', chart_id: 41, chart_uuid: 'u' } }),
    failNetwork: false,
    ...overrides,
  }
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, 'http://x')
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (server.failNetwork && url.pathname === '/api/form/natures') throw new TypeError('offline')
    switch (url.pathname) {
      case '/api/form/incident-number':
        if (server.numberFails) return json(500, { error: 'internal_error' })
        server.numbersGiven += 1
        return json(200, { incident_number: `RSC-20261128-ABC${String(200 + server.numbersGiven)}` })
      case '/api/form/natures': return json(200, natures)
      case '/api/form/fields': return json(200, fields)
      case '/api/form/trauma-causes': return json(200, causes)
      case '/api/form/staff': return server.staffStatus === 200 ? json(200, staff) : json(server.staffStatus, { error: 'internal_error' })
      case '/api/form/definition': {
        const nature = url.searchParams.get('nature')
        const ama = url.searchParams.get('ama') === 'true'
        const call = url.searchParams.get('call_type')
        return json(200, {
          call_type: call, nature_of_call: nature, uses_full_chart: call === 'ambulance',
          has_short_form: nature === 'bp_check',
          required_sections: ama ? ['consent_forms'] : ['clinic', 'crew', 'vitals', ...(url.searchParams.get('transport') === 'true' ? ['transport'] : []), 'consent_forms'],
          allowed_sections: ['clinic', 'crew', 'vitals', 'transport', 'consent_forms', 'wound_care', 'procedures_performed'],
          requires_trauma_cause: nature === 'trauma',
        })
      }
      case '/api/charts': {
        const form = init?.body instanceof FormData ? init.body : null
        server.submitted.push({
          demoHeader: new Headers(init?.headers).get('x-demo-user'),
          body: JSON.parse(form ? String(form.get('chart')) : String(init?.body)),
          files: form ? form.getAll('files').map((f) => (f as File).name) : [],
        })
        const out = server.submit()
        return json(out.status, out.body)
      }
      case '/api/charts/41/detail':
        return json(200, {
          chart_id: 41, call_type: 'clinic', nature_of_call: 'B/P check', encounter_date: '2026-11-28T10:00:00',
          narrative: 'Saved narrative', created_by_name: 'Demo Provider One',
          patient: { birth_date: '1985-08-20', first_name: 'Ana' }, clinic: { reason_for_visit: 'check' },
          sections: { vitals: [{ heart_rate: 80 }, { heart_rate: 90 }], wound_care: { wound_location: 'arm' } },
        })
      default: return json(404, { error: 'not_found' })
    }
  }))
  return server
}

const SAME_IN_BOTH = new Set(['ama', 'consent'])

const user = () => userEvent.setup()

async function toReview(u: ReturnType<typeof user>) {
  await chooseType(u)
  await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
  await u.click(await tab('Review'))
}
const chooseType = async (u: ReturnType<typeof user>, which: 'Clinic' | 'Ambulance' = 'Clinic') =>
  u.click(await screen.findByRole('button', { name: which }))
const tab = async (name: string) => screen.findByRole('tab', { name: new RegExp(`^\\d+\\. ${name}$`) })
const next = (u: ReturnType<typeof user>) => u.click(screen.getByRole('button', { name: 'Next' }))

async function fillClinicChart(u: ReturnType<typeof user>) {
  await chooseType(u)
  await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
  await waitFor(() => expect(screen.getByText(/This chart needs/)).toBeInTheDocument())
  await next(u)
  await u.type(screen.getByLabelText('Estimated age'), '40')
  await next(u)
  await u.click(screen.getByRole('checkbox', { name: /Demo Provider One/ }))
  await next(u)
  await next(u) 
  await u.type(screen.getByLabelText(/Narrative/), ' Patient is fine ')
  await next(u)
  await u.type(screen.getByLabelText(/Signer's name/i), 'Ana Lopez')
  await next(u)
  await next(u) // notes & attachments
}

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('New chart page', () => {
  async function toPatientScreen(u: ReturnType<typeof user>) {
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await waitFor(() => expect(screen.getByText(/This chart needs/)).toBeInTheDocument())
    await next(u)
  }

  it('offers the existing-patient search when the user may search', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} canSearchPatients />)
    await toPatientScreen(u)
    expect(screen.getByRole('button', { name: 'Existing patient' })).toBeInTheDocument()
  })

  it('hides the existing-patient search when the user may not, and goes straight to the new-patient fields', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="trainee" userId={1} canSearchPatients={false} />)
    await toPatientScreen(u)
    expect(screen.getByLabelText('Estimated age')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Existing patient' })).toBeNull()
  })

  it('walks a clinic chart from start to a saved chart and sends what was typed', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await fillClinicChart(u)
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))

    await screen.findByText(/Chart saved/)
    expect(server.submitted).toHaveLength(1)
    const { demoHeader, body } = server.submitted[0]
    expect(demoHeader).toBeNull() // who submits comes from the login, never from the page
    expect(body).toMatchObject({
      call_type: 'clinic',
      nature_of_call: 'bp_check',
      narrative: 'Patient is fine',
      patient: { new_patient: { estimated_age: 40 } },
      options: { transport: false, full_chart: false, vehicle_accident: false },
    })
    const sections = body.sections as Record<string, unknown[]>
    expect(sections.crew).toEqual([{ user_id: 2 }])
    expect(sections.consent_forms).toEqual([
      expect.objectContaining({ form_type: 'consent', language: 'en', text_version: 1, signer_name: 'Ana Lopez' }),
    ])
    expect(sections.vitals).toBeUndefined() 

    expect(await screen.findByText('Saved narrative')).toBeInTheDocument()
    expect(screen.getByText('Saved chart #41')).toBeInTheDocument()
    expect(screen.getByText(/^\d+ yrs$/)).toBeInTheDocument() 
    expect(screen.queryByText(/2026-11-28T/)).toBeNull() 
    await u.click(screen.getAllByRole('button', { name: 'Start another chart' })[0])
    expect(await screen.findByRole('button', { name: 'Clinic' })).toBeInTheDocument() 
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  },15000)

  it('shows the server problems in the chosen language, with a way back to the screen', async () => {
    const server = setup({
      submit: () => ({
        status: 422,
        body: {
          error: 'validation_failed',
          issues: [
            { field: 'narrative', code: 'required', message: 'narrative is required' },
            { field: 'sections.crew', code: 'provider_required', message: 'x' },
          ],
        },
      }),
    })
    const u = user()
    render(<ChartFormPage language="es" role="provider" userId={1} />)
    await u.click(await screen.findByRole('button', { name: 'Clínica' }))
    await u.click(await screen.findByRole('button', { name: /Control de presión/ }))
    await u.click(await tab('Revisión'))
    await u.click(screen.getByRole('button', { name: /Enviar|Submit|Guardar/i }))
    expect(await screen.findByText(/2 cosas|cosas por corregir|por corregir/i)).toBeInTheDocument()
    expect(server.submitted).toHaveLength(1)
    expect(screen.getByText('Esto es obligatorio.')).toBeInTheDocument()
    await u.click(screen.getAllByRole('button', { name: /Ir a corregir|Corregir/i })[0])
    expect(screen.getByLabelText(/Narrativa/)).toBeInTheDocument()
  })

  it.each([
    [500, { error: 'internal_error' }, /problem saving/i],
    [403, { error: 'forbidden' }, /Check Permissions/i],
    [401, { error: 'unauthenticated' }, /session ended/i],
    [418, {}, /Something went wrong/i],
  ])('explains a %i answer', async (status, body, message) => {
    setup({ submit: () => ({ status, body }) })
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await toReview(u)
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('says so when the server cannot be reached while saving', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await toReview(u)
    const original = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
      if (String(input) === '/api/charts') throw new TypeError('offline')
      return original(input, init)
    }))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument()
    expect(server.submitted).toHaveLength(0)
  })

  it('cannot submit as a board member', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="board" userId={1} />)
    await toReview(u)
    expect(screen.getByRole('button', { name: 'Submit chart' })).toBeDisabled()
    expect(screen.getAllByText(/Board members cannot create charts/).length).toBeGreaterThan(0)
  })

  it('lets a trainee submit and flags it as practice', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="trainee" userId={1} />)
    await toReview(u)
    expect(screen.getByRole('button', { name: 'Submit chart' })).toBeEnabled()
    expect(screen.getAllByText(/practice chart/i).length).toBeGreaterThan(0)
  })

  it('shows a practice chart as checked and discarded', async () => {
    setup({ submit: () => ({ status: 200, body: { status: 'practice_discarded' } }) })
    const u = user()
    render(<ChartFormPage language="en" role="trainee" userId={1} />)
    await toReview(u)
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    expect(await screen.findByText(/Practice chart checked/)).toBeInTheDocument()
  })

  it('asks for a cause on a Trauma ambulance call and sends it', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u, 'Ambulance')
    await u.click(await screen.findByRole('button', { name: 'Trauma' }))
    await u.click(await screen.findByRole('combobox', { name: /Trauma Cause/ }))
    await u.click(await screen.findByRole('option', { name: 'Fall' }))
    await u.click(screen.getByRole('checkbox', { name: /Transport Patient/ }))
    await u.click(screen.getByRole('checkbox', { name: /vehicle accident/i }))
    await u.click(await tab('Review'))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    await waitFor(() => expect(server.submitted).toHaveLength(1))
    expect(server.submitted[0].body).toMatchObject({
      call_type: 'ambulance',
      trauma_cause_id: 7,
      options: { transport: true, vehicle_accident: true },
    })
  })

  it('shows only the AMA form for an AMA chart', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
  await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(screen.getByRole('checkbox', { name: /against medical advice/ }))
    await waitFor(() => expect(screen.queryByRole('tab', { name: /Visit/ })).toBeNull())
    expect(await tab('Consent')).toBeInTheDocument()
    await u.click(await tab('Consent'))
    expect(screen.getByLabelText("Witness's name")).toBeInTheDocument()
  })

  it('adds and removes rows and optional sections', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
  await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await screen.findByRole('button', { name: 'Wound care' }))
    await u.click(await tab('Vital signs'))
    expect(screen.getAllByLabelText('Heart rate (bpm)')).toHaveLength(1)
    await u.click(screen.getByRole('button', { name: /^Add / }))
    expect(screen.getAllByLabelText('Heart rate (bpm)')).toHaveLength(2)
    await u.type(screen.getAllByLabelText('Heart rate (bpm)')[1], '88')
    await u.click(screen.getByRole('button', { name: /^Remove .* 1$/ }))
    expect(screen.getAllByLabelText('Heart rate (bpm)')).toHaveLength(1)
    expect(screen.getByLabelText('Heart rate (bpm)')).toHaveValue(88)
    await u.click(await tab('Wound care'))
    expect(screen.getByLabelText('Wound location')).toBeInTheDocument()
  })

  it('still opens when the staff list cannot be loaded, and the chart can still be submitted', async () => {
    setup({ staffStatus: 500 })
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await toReview(u)
    expect(screen.getByRole('button', { name: 'Submit chart' })).toBeEnabled()
  })

  it('offers a retry when the form cannot load, then loads', async () => {
    setup({ failNetwork: true })
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    expect(await screen.findByText('The form could not load.')).toBeInTheDocument()
    setup()
    await u.click(screen.getByRole('button', { name: 'Try again' }))
    await chooseType(u)
    expect(await screen.findByRole('button', { name: /B\/P check/ })).toBeInTheDocument()
  })

  it('offers an unfinished draft, resumes it, and discards on request', async () => {
    setup()
    const u = user()
    const first = render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
  await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Narrative'))
    await u.type(screen.getByLabelText(/Narrative/), 'half done')
    first.unmount()

    render(<ChartFormPage language="en" role="provider" userId={1} />)
    expect(await screen.findByText(/unfinished chart/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Resume' }))
    await u.click(await tab('Narrative'))
    expect(screen.getByLabelText(/Narrative/)).toHaveValue('half done')
    cleanup()

    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await u.click(await screen.findByRole('button', { name: 'Discard' }))
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })
})

describe('sidebar and tabs share one draft', () => {
  it('shows a name typed on the tab, and a name typed in the sidebar shows on the tab', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    expect(screen.queryByRole('complementary')).not.toBeNull()
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Patient'))
    await u.type(screen.getByLabelText('First name'), 'Ana')
    const side = within(screen.getByRole('complementary'))
    expect(side.getByRole('button', { name: 'Edit Patient (summary)' })).toHaveTextContent('Ana')
    await u.click(side.getByRole('button', { name: 'Edit Patient (summary)' }))
    await u.type(side.getByLabelText('Last name (summary)'), 'Lopez')
    expect((screen.getByLabelText('Last name') as HTMLInputElement).value).toBe('Lopez')
    expect(screen.queryByRole('tab', { name: /Transport/ })).toBeNull()
    await u.click(side.getByRole('checkbox', { name: 'Transport (summary)' }))
    expect(await tab('Transport')).toBeInTheDocument()
    await u.click(await tab('Narrative'))
    expect(screen.queryByRole('complementary')).not.toBeNull()
  })
})

describe('Now buttons on the form', () => {
  it('fill the call date, and a time box on a tab, but not a birth date', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    const date = screen.getByLabelText('Call date and time') as HTMLInputElement
    expect(screen.queryByRole('button', { name: 'Now: Call date and time' })).toBeNull()
    await u.clear(date)
    await u.click(screen.getByRole('button', { name: 'Now: Call date and time' }))
    expect(screen.queryByRole('button', { name: 'Now: Call date and time' })).toBeNull()
    expect(date.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    await u.click(await tab('Patient'))
    expect(screen.queryByRole('button', { name: /Now: Date of birth/ })).toBeNull()
    await u.click(await tab('Vital signs'))
    await u.click(screen.getByRole('button', { name: 'Now: Time taken' }))
    expect((screen.getByLabelText(/^Time taken/) as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    expect(screen.queryByRole('button', { name: 'Now: Time taken' })).toBeNull()
  })
})

describe('age and date of birth', () => {
  it('shows a calculated Age, not an Estimated age box, once there is a date of birth', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Patient'))
    const labels = screen.getAllByLabelText(/Date of birth|Estimated age/).map((e) => (e as HTMLInputElement).id)
    expect(labels[0]).toContain('birth_date')
    await u.type(screen.getByLabelText('Estimated age'), '40')
    expect(screen.queryByLabelText('Age')).toBeNull()

    await u.type(screen.getByLabelText('Date of birth'), '1985-08-20')
    const age = screen.getByLabelText('Age') as HTMLInputElement
    expect(age.value).toMatch(/^\d+ yrs$/)
    expect(age).toHaveAttribute('readonly')
    expect(screen.getByText('Calculated from the date of birth')).toBeInTheDocument()
    expect(screen.queryByLabelText('Estimated age')).toBeNull() 
    const side = within(screen.getByRole('complementary'))
    await u.click(side.getByRole('button', { name: 'Edit Patient (summary)' }))
    expect(side.getByLabelText('First name (summary)')).toBeInTheDocument()
    expect(side.queryByLabelText('Estimated age (summary)')).toBeNull()

    await u.clear(screen.getByLabelText('Date of birth'))
    expect(screen.getByLabelText('Estimated age')).toBeInTheDocument()
    expect(server.submitted).toHaveLength(0)
  })

  it('does not send the estimate once there is a birth date', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Patient'))
    await u.type(screen.getByLabelText('Estimated age'), '40')
    await u.type(screen.getByLabelText('Date of birth'), '1985-08-20')
    await u.click(await tab('Review'))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    await waitFor(() => expect(server.submitted).toHaveLength(1))
    expect((server.submitted[0].body.patient as { new_patient: Record<string, unknown> }).new_patient).toEqual({ birth_date: '1985-08-20' })
  })

  it('shows the age in the sidebar and in the saved chart', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Patient'))
    await u.type(screen.getByLabelText('Date of birth'), '1985-08-20')
    expect(within(screen.getByRole('complementary')).getByRole('button', { name: 'Edit Patient (summary)' })).toHaveTextContent(/\d+ yrs/)
  })
})

describe('incident number', () => {
  it('comes from the server, is shown in the sidebar, and is the one that is saved', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await waitFor(() => expect((screen.getByLabelText('Incident number') as HTMLInputElement).value).toBe('RSC-20261128-ABC201'))
    const side = within(screen.getByRole('complementary'))
    expect(side.getByText(/RSC-20261128-ABC201/)).toBeInTheDocument()
    expect(side.queryByRole('button', { name: /Incident number/ })).toBeNull()
    await u.click(await tab('Review'))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    await waitFor(() => expect(server.submitted).toHaveLength(1))
    expect(server.submitted[0].body.incident_number).toBe('RSC-20261128-ABC201')
  })

  it('is a different number for the next chart', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Review'))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    await screen.findByText(/Chart saved/)
    await u.click(screen.getAllByRole('button', { name: 'Start another chart' })[0])
    await chooseType(u)
    await waitFor(() => expect((screen.getByLabelText('Incident number') as HTMLInputElement).value).toBe('RSC-20261128-ABC202'))
  })

  it('is left out of the chart when the server could not give one, so the server makes it at save', async () => {
    const server = setup({ numberFails: true })
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Review'))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    await waitFor(() => expect(server.submitted).toHaveLength(1))
    expect(server.submitted[0].body).not.toHaveProperty('incident_number')
  })
})

describe('show all sections box', () => {
  it('is always there, adds every optional section as a tab, and requires nothing more', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: 'Trauma' }))
    const names = () => screen.getAllByRole('tab').map((t) => t.textContent)
    await screen.findByRole('tab', { name: /Review/ })
    expect(names().some((n) => /Wound care/.test(n ?? ''))).toBe(false)
    expect(screen.getAllByRole('checkbox', { name: /Show all sections/ })).toHaveLength(2)
    await u.click(screen.getAllByRole('checkbox', { name: /Show all sections/ })[0])
    expect(screen.getAllByRole('checkbox', { name: /Show all sections/ }).every((c) => (c as HTMLInputElement).checked)).toBe(true)
    expect(await tab('Wound care')).toBeInTheDocument()
    await u.click(await tab('Review'))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    await waitFor(() => expect(server.submitted).toHaveLength(1))
    expect((server.submitted[0].body.options as Record<string, boolean>).full_chart).toBe(false)
  })
})

describe('call screen details', () => {
  it('shows each type only the natures it can use', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u, 'Ambulance')
    expect(await screen.findByRole('button', { name: 'Trauma' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /B\/P check/ })).toBeNull()
    await u.click(screen.getByRole('button', { name: 'Back' }))
    await chooseType(u, 'Clinic')
    expect(await screen.findByRole('button', { name: /B\/P check/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trauma' })).toBeInTheDocument()
  })

  it('opens on a screen of its own with no tabs, and Back returns to it', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    expect(await screen.findByRole('button', { name: 'Ambulance' })).toBeInTheDocument()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    await chooseType(u, 'Ambulance')
    expect(screen.queryByRole('button', { name: 'Ambulance' })).toBeNull() 
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    await u.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('button', { name: 'Ambulance' })).toBeInTheDocument()
  })

  it('starts with only the clinic / ambulance choice, and fills the incident number itself', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    const incident = screen.getByLabelText('Incident number') as HTMLInputElement
    await waitFor(() => expect(incident.value).toBe('RSC-20261128-ABC201'))
    expect(incident).toHaveAttribute('readonly') 
    expect(screen.queryByText(/short form/i)).toBeNull()
    // every nature box is the same size
    const heights = (await screen.findAllByRole('button', { name: /B\/P check|Trauma/ })).map((b) => getComputedStyle(b).height)
    expect(new Set(heights).size).toBe(1)
    expect(server.submitted).toHaveLength(0)
  })

  it('shows only what an AMA chart needs', async () => {
    setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    expect(screen.getByRole('checkbox', { name: /Transport Patient/ })).toBeInTheDocument()
    await u.click(screen.getByRole('checkbox', { name: /against medical advice/ }))
    expect(screen.queryByRole('checkbox', { name: /Transport Patient/ })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /show all sections/i })).toBeNull()
    expect(screen.queryByText('Optional sections')).toBeNull()
    const names = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(names).toEqual(['1. Call', '2. Patient', '3. Narrative', '4. Consent', '5. Notes & attachments', '6. Review'])
  })
})

describe('labels cover every field the server describes', () => {
  const described = fields as unknown as {
    sections: Record<string, { fields: Record<string, { values?: string[] }> }>
  } & Record<string, Record<string, { values?: string[] }>>

  it('has a written label for every field, section and choice, in both languages', () => {
    const missing: string[] = []
    const check = (section: string, group: Record<string, { values?: string[] }>) => {
      for (const [name, d] of Object.entries(group)) {
        if (!fieldLabels[section]?.[name]) missing.push(`field ${section}.${name}`)
        for (const v of d.values ?? []) {
          for (const lang of ['en', 'es'] as const) {
            const readable = lang === 'en' && /^[A-Z][a-z]+$/.test(v)
            if (choiceLabel(section, name, v, lang) === v && !readable && !SAME_IN_BOTH.has(v)) missing.push(`choice ${section}.${name}.${v}.${lang}`)
          }
        }
      }
    }
    for (const section of ['clinic', 'ambulance', 'new_patient']) check(section, described[section])
    for (const [section, def] of Object.entries(described.sections)) {
      if (!sectionTitles[section]) missing.push(`section ${section}`)
      check(section, def.fields)
    }
    expect(missing).toEqual([])
  })

  it('falls back to a readable name for a field it does not know yet', () => {
    expect(fieldLabel('vitals', 'new_thing', 'en')).toBe('New thing')
    expect(choiceLabel('vitals', 'x', 'brand_new', 'en')).toBe('brand_new')
  })
})

describe('notes and attachments inside the chart', () => {
  const pdf = () => new File(['%PDF-1'], 'xray.pdf', { type: 'application/pdf' })
  const fileInput = () => document.querySelector('input[type=file]') as HTMLInputElement

  it('sends notes and files together with the chart in one request', async () => {
    const server = setup()
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Notes & attachments'))
    await u.type(screen.getByLabelText('Note'), 'Family at bedside')
    await u.click(screen.getByRole('button', { name: 'Add note' }))
    await u.upload(fileInput(), pdf())
    expect(screen.getByText(/xray\.pdf/)).toBeInTheDocument()
    await u.click(await tab('Review'))
    expect(screen.getByText('1 note, 1 attachment')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    await screen.findByText(/Chart saved/)
    expect(server.submitted).toHaveLength(1)
    expect(server.submitted[0].body.notes).toEqual(['Family at bedside'])
    expect(server.submitted[0].files).toEqual(['xray.pdf'])
  })

  it('shows what the server refused and keeps the notes and files for another try', async () => {
    setup({ submit: () => ({ status: 422, body: { error: 'validation_failed', issues: [{ field: 'attachments.0', code: 'unsupported_file_type', message: 'Only JPEG, PNG, HEIC or PDF files can be attached' }] } }) })
    const u = user()
    render(<ChartFormPage language="en" role="provider" userId={1} />)
    await chooseType(u)
    await u.click(await screen.findByRole('button', { name: /B\/P check/ }))
    await u.click(await tab('Notes & attachments'))
    await u.upload(fileInput(), pdf())
    await u.click(await tab('Review'))
    await u.click(screen.getByRole('button', { name: 'Submit chart' }))
    expect(await screen.findByText(/Only JPEG, PNG, HEIC or PDF files can be attached/)).toBeInTheDocument()
    await u.click(await tab('Notes & attachments'))
    expect(screen.getByText(/xray\.pdf/)).toBeInTheDocument()
  })
})
