// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests the side panel: it shows what was entered on the tabs, and
// what is typed into it goes into the same draft.

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { emptyDraft, type DraftState } from '../src/chartForm/chartState'
import { SummarySidebar } from '../src/chartForm/SummarySidebar'
import type { Language, Nature } from '../src/chartForm/types'

const natures: Nature[] = [
  { code: 'bp_check', label_en: 'B/P check', label_es: 'Control', has_short_form: true, call_types: ['clinic'] },
  { code: 'trauma', label_en: 'Trauma', label_es: 'Trauma', has_short_form: false, call_types: ['clinic', 'ambulance'] },
]

let latest: DraftState
function Host({ initial, language = 'en' }: { initial: DraftState; language?: Language }) {
  const [state, setState] = useState(initial)
  useEffect(() => { latest = state })
  return (
    <SummarySidebar
      state={state}
      natures={natures}
      language={language}
      update={(patch) => setState((s) => ({ ...s, ...patch }))}
      setSection={(key, value) => setState((s) => ({ ...s, sections: { ...s.sections, [key]: value } }))}
    />
  )
}
const panel = () => within(screen.getByRole('complementary'))
const line = (label: string) => panel().getByRole('button', { name: `Edit ${label} (summary)` })
const box = (label: string) => panel().getByLabelText(`${label} (summary)`) as HTMLInputElement
async function open(u: ReturnType<typeof userEvent.setup>, label: string) {
  await u.click(line(label))
}

describe('SummarySidebar shows the draft as plain text', () => {
  it('starts with dashes and no edit boxes, and shows the incident number as plain text that cannot be edited', () => {
    render(<Host initial={{ ...emptyDraft(), incidentNumber: 'RSC-20261128-ABC234' }} />)
    expect(line('Patient')).toHaveTextContent('—')
    expect(panel().getByText(/RSC-20261128-ABC234/)).toBeInTheDocument()
    expect(panel().queryByRole('button', { name: /Incident number/ })).toBeNull()
    expect(panel().queryAllByRole('textbox')).toHaveLength(0)
    expect(panel().getByRole('checkbox', { name: 'Transport (summary)' })).not.toBeChecked()
    expect(panel().getByText('Transport?')).toBeInTheDocument()
    expect(panel().queryByRole('button', { name: /Destination/ })).toBeNull() 
  })

  it('shows the patient, nature, times and transport from the tabs', () => {
    const state = {
      ...emptyDraft(new Date(2026, 10, 28, 10, 0)),
      callType: 'ambulance' as const,
      nature: 'trauma',
      transport: true,
      patient: { mode: 'new' as const, patientId: '', values: { first_name: 'Jane', last_name: 'Doe', estimated_age: 34 } },
      ambulance: { dispatch_at: '2026-11-28T10:21' },
      sections: { transport: { destination: 'Carson Hospital' } },
    }
    render(<Host initial={state} />)
    expect(line('Patient')).toHaveTextContent('Jane Doe, 34 yrs')
    expect(line('Nature of call')).toHaveTextContent('Trauma')
    expect(line('Dispatch')).toHaveTextContent(/10:21/)
    expect(line('En route')).toHaveTextContent('—')
    expect(line('Destination')).toHaveTextContent('Carson Hospital')
    expect(panel().getByRole('checkbox', { name: 'Transport (summary)' })).toBeChecked()
    expect(panel().getByText('Ambulance')).toBeInTheDocument()
  })

  it('shows an existing patient number, clinic times, the AMA tag and no transport when AMA, in Spanish', () => {
    const state = {
      ...emptyDraft(),
      ama: true,
      patient: { mode: 'existing' as const, patientId: '12', values: {} },
      clinic: { intake_time: '2026-11-28T09:05' },
    }
    render(<Host initial={state} language="es" />)
    expect(line('Paciente')).toHaveTextContent('#12')
    expect(panel().getByText('Se retira contra consejo médico')).toBeInTheDocument()
    expect(panel().queryByText('¿Transporte?')).toBeNull()
  })
})

describe('Now buttons beside the sidebar times', () => {
  it('sit beside every empty time, fill it in one click, and are gone once there is a time', async () => {
    const u = userEvent.setup()
    render(<Host initial={{ ...emptyDraft(), clinic: { discharge_time: '2026-11-28T11:00' } }} />)
    expect(panel().getByRole('button', { name: 'Now: Intake time' })).toBeInTheDocument()
    expect(panel().queryByRole('button', { name: 'Now: Discharge time' })).toBeNull()
    await u.click(panel().getByRole('button', { name: 'Now: Intake time' }))
    expect(latest.clinic.intake_time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    expect(panel().queryByRole('button', { name: 'Now: Intake time' })).toBeNull()
    expect(panel().queryAllByRole('textbox')).toHaveLength(0) 
  })

  it('come back when a time is cleared, and are not on the call date', async () => {
    const u = userEvent.setup()
    render(<Host initial={{ ...emptyDraft(), clinic: { intake_time: '2026-11-28T09:00' } }} />)
    expect(panel().queryByRole('button', { name: 'Now: Intake time' })).toBeNull()
    await open(u, 'Intake time')
    await u.clear(box('Intake time'))
    await u.keyboard('{Escape}')
    expect(panel().getByRole('button', { name: 'Now: Intake time' })).toBeInTheDocument()
    expect(panel().queryByRole('button', { name: /Now: Date/ })).toBeNull()
  })
})

describe('Now buttons inside the open box', () => {
  it('fills a time box with the current time in one tap', async () => {
    const u = userEvent.setup()
    render(<Host initial={emptyDraft()} />)
    await open(u, 'Intake time')
    await u.click(panel().getByRole('button', { name: 'Now: Intake time' }))
    expect(latest.clinic.intake_time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    const filled = new Date(String(latest.clinic.intake_time)).getTime()
    expect(Math.abs(Date.now() - filled)).toBeLessThan(2 * 60 * 1000)
  })
})

describe('SummarySidebar show-all-sections box', () => {
  const fullBox = () => panel().queryByRole('checkbox', { name: 'Show all sections (summary)' })

  it('is offered under Transport?, and toggles the draft', async () => {
    const u = userEvent.setup()
    render(<Host initial={{ ...emptyDraft(), nature: 'bp_check' }} />)
    const transport = panel().getByText('Transport?')
    const full = fullBox() as HTMLElement
    expect(full).not.toBeChecked()
    expect(transport.compareDocumentPosition(full) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await u.click(full)
    expect(latest.fullChart).toBe(true)
  })

  it('is offered for any nature and either call type, but not before a nature is picked or on an AMA chart', () => {
    const offered = [
      { ...emptyDraft(), nature: 'trauma' },
      { ...emptyDraft(), callType: 'ambulance' as const, nature: 'trauma' },
    ]
    for (const initial of offered) {
      const r = render(<Host initial={initial} />)
      expect(fullBox()).not.toBeNull()
      r.unmount()
    }
    for (const initial of [emptyDraft(), { ...emptyDraft(), nature: 'bp_check', ama: true }]) {
      const r = render(<Host initial={initial} />)
      expect(fullBox()).toBeNull()
      r.unmount()
    }
  })
})

describe('SummarySidebar edits the draft once a line is clicked', () => {
  it('opens the patient boxes on click, writes typed values, and closes when done', async () => {
    const u = userEvent.setup()
    render(<Host initial={emptyDraft()} />)
    await open(u, 'Patient')
    expect(box('First name')).toHaveFocus()
    expect(box('First name')).toHaveAttribute('placeholder', 'First')
    expect(box('Last name')).toHaveAttribute('placeholder', 'Last')
    expect(box('Estimated age')).toHaveAttribute('placeholder', 'Age')
    await u.type(box('First name'), 'Ana')
    await u.type(box('Last name'), 'Lopez')
    await u.type(box('Estimated age'), '40')
    expect(latest.patient.values).toMatchObject({ first_name: 'Ana', last_name: 'Lopez', estimated_age: 40 })
    await u.clear(box('Estimated age'))
    expect(latest.patient.values.estimated_age).toBe('')
    await u.type(box('Estimated age'), '41{Enter}')
    expect(panel().queryAllByRole('textbox')).toHaveLength(0)
    expect(line('Patient')).toHaveTextContent('Ana Lopez, 41 yrs')
  })

  it('closes a box on Escape or when clicking away', async () => {
    const u = userEvent.setup()
    render(<Host initial={emptyDraft()} />)
    await open(u, 'Patient')
    await u.keyboard('{Escape}')
    expect(panel().queryByLabelText('First name (summary)')).toBeNull()
    await open(u, 'Patient')
    await u.click(document.body)
    expect(panel().queryByLabelText('First name (summary)')).toBeNull()
  })

  it('edits the existing patient number, nature and visit times', async () => {
    const u = userEvent.setup()
    render(<Host initial={{ ...emptyDraft(), patient: { mode: 'existing', patientId: '', values: {} } }} />)
    await open(u, 'Patient')
    await u.type(box('Patient number'), '9{Enter}')
    expect(latest.patient.patientId).toBe('9')
    await open(u, 'Nature of call')
    await u.selectOptions(box('Nature of call') as unknown as HTMLSelectElement, 'bp_check')
    expect(latest.nature).toBe('bp_check')
    await open(u, 'Intake time')
    await u.type(box('Intake time'), '2026-11-28T09:05')
    expect(latest.clinic).toMatchObject({ intake_time: '2026-11-28T09:05' })
    await open(u, 'Nature of call')
    expect([...(box('Nature of call') as unknown as HTMLSelectElement).options].map((o) => o.value)).toEqual(['bp_check', 'trauma'])
  })

  it('turns transport on and edits its details', async () => {
    const u = userEvent.setup()
    render(<Host initial={emptyDraft()} />)
    await u.click(panel().getByRole('checkbox', { name: 'Transport (summary)' }))
    expect(latest.transport).toBe(true)
    await open(u, 'Destination')
    await u.type(box('Destination'), 'ER')
    expect((latest.sections.transport as Record<string, unknown>).destination).toBe('ER')
  })
})
