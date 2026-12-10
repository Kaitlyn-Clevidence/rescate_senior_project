// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests how a filled-in draft becomes the request, how server problems
// map to screens and sentences, and how drafts are kept on the device.

import { beforeEach, describe, expect, it } from 'vitest'
import { buildSubmission, cleanObject, emptyDraft, includedSections, localDateTimeValue } from '../src/chartForm/chartState'
import { DRAFT_KEY, DRAFT_TTL, clearDraft, dropDraftOfOtherUser, loadDraft, saveDraft } from '../src/chartForm/draft'
import { issueText, issuesForStep, messagesByPath, stepForIssue } from '../src/chartForm/issues'
import { copy } from '../src/chartForm/copy'
import type { FormDefinition } from '../src/chartForm/types'

const definition: FormDefinition = {
  required_sections: ['clinic', 'vitals'],
  allowed_sections: ['clinic', 'vitals', 'medications', 'consent_forms'],
  requires_trauma_cause: false,
} as unknown as FormDefinition

describe('chartState', () => {
  it('formats a local date time without seconds', () => {
    expect(localDateTimeValue(new Date(2026, 10, 28, 9, 5))).toBe('2026-11-28T09:05')
  })

  it('drops empty values and trims text', () => {
    expect(cleanObject({ a: '', b: '  ', c: null, d: undefined, e: [], f: NaN, g: ' hi ', h: 0, i: false })).toEqual({ g: 'hi', h: 0, i: false })
  })

  it('includes required sections plus allowed extras only, and never the clinic or ambulance block', () => {
    const state = { ...emptyDraft(), extraSections: ['medications', 'nope'] }
    expect(includedSections(state, definition)).toEqual(['vitals', 'medications'])
    expect(includedSections(state, null)).toEqual([])
  })

  it('shows every allowed section when show-all-sections is on, without sending the full_chart flag', () => {
    const state = { ...emptyDraft(), fullChart: true, sections: { vitals: [{ heart_rate: 70 }], medications: [{ name: 'x' }] } }
    expect(includedSections(state, definition)).toEqual(['vitals', 'medications', 'consent_forms'])
    const out = buildSubmission(state, definition)
    expect((out.options as { full_chart: boolean }).full_chart).toBe(false)
    expect(Object.keys(out.sections as object).sort()).toEqual(['medications', 'vitals'])
  })

  it('sends only the required sections for an AMA chart', () => {
    const state = { ...emptyDraft(), ama: true, extraSections: ['medications'] }
    expect(includedSections(state, definition)).toEqual(['vitals'])
  })

  it('builds a clinic submission without empty rows', () => {
    const state = {
      ...emptyDraft(new Date(2026, 10, 28, 10, 30)),
      nature: 'B/P check',
      narrative: '  Pt stable ',
      incidentNumber: ' ',
      clinic: { provider_id: 3, room: '' },
      patient: { mode: 'new' as const, patientId: '', values: { first_name: ' Ana ', gender: '' } },
      sections: { vitals: [{ heart_rate: 80, notes: '' }, { heart_rate: '' }], medications: [{ name: 'x' }] },
    }
    const out = buildSubmission(state, definition)
    expect(out).toEqual({
      call_type: 'clinic',
      nature_of_call: 'B/P check',
      encounter_date: '2026-11-28T10:30',
      narrative: 'Pt stable',
      patient: { new_patient: { first_name: 'Ana' } },
      options: { transport: false, full_chart: false, vehicle_accident: false },
      sections: { vitals: [{ heart_rate: 80 }] },
      clinic: { provider_id: 3 },
    })
  })

  it('does not send an estimated age when there is a date of birth (the age is worked out from it)', () => {
    const born = { ...emptyDraft(), patient: { mode: 'new' as const, patientId: '', values: { birth_date: '1985-08-20', estimated_age: 40 } } }
    expect(buildSubmission(born, definition).patient).toEqual({ new_patient: { birth_date: '1985-08-20' } })
    const estimated = { ...emptyDraft(), patient: { mode: 'new' as const, patientId: '', values: { birth_date: '', estimated_age: 40 } } }
    expect(buildSubmission(estimated, definition).patient).toEqual({ new_patient: { estimated_age: 40 } })
  })

  it('builds an ambulance submission with an existing patient, incident number and trauma cause', () => {
    const def = { ...definition, requires_trauma_cause: true } as FormDefinition
    const state = {
      ...emptyDraft(),
      callType: 'ambulance' as const,
      nature: 'Trauma',
      incidentNumber: ' 42 ',
      traumaCauseId: 7,
      transport: true,
      patient: { mode: 'existing' as const, patientId: '12', values: {} },
      ambulance: { crew: [1] },
    }
    const out = buildSubmission(state, def)
    expect(out.patient).toEqual({ patient_id: 12 })
    expect(out.incident_number).toBe('42')
    expect(out.trauma_cause_id).toBe(7)
    expect((out.options as { transport: boolean }).transport).toBe(true)
    expect(out.ambulance).toEqual({ crew: [1] })
    expect(out.clinic).toBeUndefined()
  })

  it('does not send a trauma cause unless the nature needs one, and sends 0 for a bad patient number', () => {
    const state = { ...emptyDraft(), traumaCauseId: 7, patient: { mode: 'existing' as const, patientId: 'abc', values: {} } }
    const out = buildSubmission(state, definition)
    expect(out.trauma_cause_id).toBeUndefined()
    expect(out.patient).toEqual({ patient_id: 0 })
  })

  it('makes the consent form type follow the AMA checkbox', () => {
    const base = { ...emptyDraft(), extraSections: ['consent_forms'], sections: { consent_forms: [{ form_type: 'consent', signed_by: 'A' }] } }
    expect((buildSubmission(base, definition).sections as Record<string, unknown>).consent_forms).toEqual([{ form_type: 'consent', signed_by: 'A' }])
    const ama = { ...base, ama: true }
    const amaDef = { ...definition, required_sections: ['consent_forms'] } as FormDefinition
    expect((buildSubmission(ama, amaDef).sections as Record<string, unknown>).consent_forms).toEqual([{ form_type: 'ama', signed_by: 'A' }])
  })

  it('accepts a single-object section', () => {
    const state = { ...emptyDraft(), sections: { vitals: { heart_rate: 9 } } }
    expect(buildSubmission(state, definition).sections).toEqual({ vitals: { heart_rate: 9 } })
  })
})

describe('issues', () => {
  it.each([
    ['narrative', 'narrative'],
    ['patient.new_patient.first_name', 'patient'],
    ['nature_of_call', 'call'],
    ['options.transport', 'call'],
    ['trauma_cause_id', 'call'],
    ['clinic.provider_id', 'visit'],
    ['ambulance.crew', 'visit'],
    ['sections.crew.1.user_id', 'visit'],
    ['sections.vitals.0.heart_rate', 'section:vitals'],
    ['sections.consent_forms.0.signed_by', 'consent'],
    ['something_else', 'review'],
  ])('sends %s to %s', (field, step) => {
    expect(stepForIssue({ field, code: 'required', message: 'm' })).toBe(step)
  })

  it('translates by code, falling back to the server message', () => {
    expect(issueText({ field: 'a', code: 'required', message: 'raw' }, 'en')).not.toBe('raw')
    expect(issueText({ field: 'a', code: 'required', message: 'raw' }, 'es')).not.toBe(issueText({ field: 'a', code: 'required', message: 'raw' }, 'en'))
    // a code nobody translated yet still shows in the chosen language, never the server's English
    expect(issueText({ field: 'a', code: 'brand_new', message: 'raw' }, 'en')).toBe(issueText({ field: 'a', code: 'invalid', message: '' }, 'en'))
    expect(issueText({ field: 'a', code: 'brand_new', message: 'raw' }, 'es')).toBe(issueText({ field: 'a', code: 'invalid', message: '' }, 'es'))
    expect(issueText({ field: 'a', code: 'brand_new', message: 'raw' }, 'es')).not.toBe('raw')
  })

  it('keeps the first message per path and filters by step', () => {
    const issues = [
      { field: 'narrative', code: 'required', message: 'a' },
      { field: 'narrative', code: 'too_long', message: 'b' },
      { field: 'sections.vitals.0.x', code: 'invalid', message: 'c' },
    ]
    const map = messagesByPath(issues, 'en')
    expect(Object.keys(map)).toEqual(['narrative', 'sections.vitals.0.x'])
    expect(map.narrative).toBe(issueText(issues[0], 'en'))
    expect(issuesForStep(issues, 'narrative')).toHaveLength(2)
    expect(issuesForStep(issues, 'section:vitals')).toHaveLength(1)
  })
})

describe('draft storage', () => {
  beforeEach(() => localStorage.clear())

  it('saves and loads a draft', () => {
    const state = emptyDraft()
    expect(saveDraft(state, 1000)).toBe(true)
    expect(loadDraft(2000)).toEqual({ state, savedAt: 1000 })
  })

  it('returns null with nothing saved', () => {
    expect(loadDraft()).toBeNull()
  })

  it('throws away a draft 48 hours old but keeps one just under', () => {
    saveDraft(emptyDraft(), 0)
    expect(loadDraft(DRAFT_TTL - 1)).not.toBeNull()
    expect(loadDraft(DRAFT_TTL)).toBeNull()
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it.each(['not json', '{"savedAt":1}', '{"savedAt":1,"state":{"callType":"x"}}', '"str"'])('discards unreadable draft %s', (bad) => {
    localStorage.setItem(DRAFT_KEY, bad)
    expect(loadDraft(2)).toBeNull()
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it('only offers a draft to the user who typed it, and removes it for anyone else', () => {
    saveDraft(emptyDraft(), 1000, 7)

    expect(loadDraft(2000, 7)).not.toBeNull()
    expect(loadDraft(2000, 8)).toBeNull()
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it('offers a draft saved before drafts had owners to whoever is signed in', () => {
    saveDraft(emptyDraft(), 1000)

    expect(loadDraft(2000, 7)).not.toBeNull()
  })

  it("dropDraftOfOtherUser removes only another user's draft", () => {
    saveDraft(emptyDraft(), 1000, 7)
    dropDraftOfOtherUser(7)
    expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull()

    dropDraftOfOtherUser(8)
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it('clears a draft', () => {
    saveDraft(emptyDraft())
    clearDraft()
    expect(loadDraft()).toBeNull()
  })
})

describe('issue translations', () => {
  it('has Spanish text for every code the English copy has, and for the file codes the server sends', () => {
    expect(Object.keys(copy.es.issues).sort()).toEqual(Object.keys(copy.en.issues).sort())
    for (const code of ['too_many', 'empty_file', 'file_too_large', 'unsupported_file_type']) {
      expect(copy.en.issues[code]).toBeTruthy()
      expect(copy.es.issues[code]).toBeTruthy()
    }
  })
})
