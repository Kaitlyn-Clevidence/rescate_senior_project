// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Updated: 12-06-2026
// P5: MVP
// Purpose: the chart draft and how that becomes the request the API wants

import type { CallType, FormDefinition, Submission } from './types'

export interface PatientDraft {
  mode: 'new' | 'existing'
  patientId: string 
  values: Record<string, unknown> 
}

export interface DraftState {
  callType: CallType
  nature: string | null
  fullChart: boolean
  transport: boolean
  vehicleAccident: boolean
  ama: boolean
  traumaCauseId: number | null
  encounterDate: string 
  incidentNumber: string
  narrative: string
  patient: PatientDraft
  clinic: Record<string, unknown>
  ambulance: Record<string, unknown>
  sections: Record<string, unknown>
  extraSections: string[] 
  notes: string[] // notes written with the chart; saved right after it is submitted
}

export function localDateTimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function emptyDraft(now: Date = new Date()): DraftState {
  return {
    callType: 'clinic',
    nature: null,
    fullChart: false,
    transport: false,
    vehicleAccident: false,
    ama: false,
    traumaCauseId: null,
    encounterDate: localDateTimeValue(now),
    incidentNumber: '',
    narrative: '',
    patient: { mode: 'new', patientId: '', values: {} },
    clinic: {},
    ambulance: {},
    sections: {},
    extraSections: [],
    notes: [],
  }
}

// ---- turning what was typed into what is sent ----
const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '') ||
  (typeof value === 'number' && Number.isNaN(value)) ||
  (Array.isArray(value) && value.length === 0)

export function cleanObject(values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(values)) {
    if (isEmpty(value)) continue
    out[key] = typeof value === 'string' ? value.trim() : value
  }
  return out
}

function cleanSection(value: unknown): unknown {
  if (Array.isArray(value)) {
    const rows = value
      .map((row) => (row && typeof row === 'object' ? cleanObject(row as Record<string, unknown>) : {}))
      .filter((row) => Object.keys(row).length > 0)
    return rows.length > 0 ? rows : undefined
  }
  if (value && typeof value === 'object') {
    const row = cleanObject(value as Record<string, unknown>)
    return Object.keys(row).length > 0 ? row : undefined
  }
  return undefined
}

export function includedSections(state: DraftState, definition: FormDefinition | null): string[] {
  if (!definition) return []
  const required = definition.required_sections.filter((s) => s !== 'clinic' && s !== 'ambulance')
  if (state.ama) return required
  const wanted = state.fullChart
    ? definition.allowed_sections.filter((s) => s !== 'clinic' && s !== 'ambulance')
    : state.extraSections
  const extras = wanted.filter((s) => definition.allowed_sections.includes(s) && !required.includes(s))
  return [...required, ...extras]
}

function withoutEstimateWhenBorn(values: Record<string, unknown>): Record<string, unknown> {
  if (values.birth_date === undefined) return values
  const { estimated_age: _estimate, ...rest } = values
  return rest
}

export function buildSubmission(state: DraftState, definition: FormDefinition | null): Submission {
  const sections: Record<string, unknown> = {}
  for (const key of includedSections(state, definition)) {
    let cleaned = cleanSection(state.sections[key])
    if (key === 'consent_forms' && Array.isArray(cleaned)) {
      cleaned = cleaned.map((form) => ({ ...(form as Record<string, unknown>), form_type: state.ama ? 'ama' : 'consent' }))
    }
    if (cleaned !== undefined) sections[key] = cleaned
  }

  const patientId = Number(state.patient.patientId)
  const patient =
    state.patient.mode === 'existing'
      ? { patient_id: Number.isInteger(patientId) && patientId > 0 ? patientId : 0 }
      : { new_patient: withoutEstimateWhenBorn(cleanObject(state.patient.values)) }

  const submission: Submission = {
    call_type: state.callType,
    nature_of_call: state.nature ?? '',
    encounter_date: state.encounterDate,
    narrative: state.narrative.trim(),
    patient,
    options: {
      transport: state.transport,
      // Always false on purpose: the "Show all sections" checkbox only changes which optional
      // sections the form shows; it must not change what the server requires.
      full_chart: false,
      vehicle_accident: state.vehicleAccident,
    },
    sections,
  }
  if (state.callType === 'clinic') submission.clinic = cleanObject(state.clinic)
  else submission.ambulance = cleanObject(state.ambulance)
  const notes = state.notes.map((n) => n.trim()).filter((n) => n !== '')
  if (notes.length > 0) submission.notes = notes
  if (state.incidentNumber.trim() !== '') submission.incident_number = state.incidentNumber.trim()
  if (definition?.requires_trauma_cause && state.traumaCauseId !== null) {
    submission.trauma_cause_id = state.traumaCauseId
  }
  return submission
}
