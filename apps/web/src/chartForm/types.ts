// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Updated: 12-06-2026
// P5: MVP
// Purpose: the shapes of what the chart form sends to and gets from the API

export type Language = 'en' | 'es'
export type Role = 'admin' | 'provider' | 'board' | 'trainee'
export type CallType = 'clinic' | 'ambulance'

export interface StaffMember {
  user_id: number
  name: string | null
  role: Role
  certifications: string | null
  is_active: boolean
}

export interface PatientMatch {
  patient_id: number
  first_name: string | null
  last_name: string | null
  birth_date: string | null
  estimated_age: number | null
  gender: string | null
}

export interface Nature {
  code: string
  label_en: string
  label_es: string
  has_short_form: boolean
  call_types: CallType[] 
}

export interface TraumaCause {
  trauma_cause_id: number
  code: string
  name_en: string
  name_es: string
  is_active: boolean
}

export interface FormDefinition {
  call_type: CallType
  nature_of_call: string
  uses_full_chart: boolean
  has_short_form: boolean
  required_sections: string[]
  allowed_sections: string[]
  requires_trauma_cause: boolean
}

export type FieldType =
  | 'string' | 'int' | 'uint' | 'number' | 'boolean'
  | 'datetime' | 'date' | 'json' | 'choice' | 'choices'

export interface FieldDescription {
  type: FieldType
  values?: string[]
  required: boolean
  min?: number
  max?: number
  max_length?: number
}

export interface FieldDescriptions {
  clinic: Record<string, FieldDescription>
  ambulance: Record<string, FieldDescription>
  new_patient: Record<string, FieldDescription>
  options: Record<string, FieldDescription>
  sections: Record<string, { many: boolean; fields: Record<string, FieldDescription> }>
}

export interface Issue {
  field: string
  code: string
  message: string
}

export type SubmitResult =
  | { status: 'saved'; chart_id: number; chart_uuid: string }
  | { status: 'practice_discarded' }

export interface ChartDetail {
  chart_id: number
  chart_uuid?: string
  call_type: CallType
  nature_of_call: string
  encounter_date: string
  narrative?: string
  incident_number?: string
  created_by_name?: string
  trauma_cause?: { code: string; name_en: string; name_es: string }
  patient: Record<string, unknown>
  clinic?: Record<string, unknown>
  ambulance?: Record<string, unknown>
  sections: Record<string, unknown>
}

export type Submission = Record<string, unknown>
