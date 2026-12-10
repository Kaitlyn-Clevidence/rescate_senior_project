// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Updated: 12-06-2026
// P5: MVP
// Purpose: what to do with the problems the server reports. Each is
// { field, code, message }: "field" is a dotted path to the input
// ("sections.vitals.0.heart_rate"), "code" is stable and is translated here.

import { copy } from './copy'
import type { Issue, Language } from './types'

export type StepId = 'type' | 'call' | 'patient' | 'visit' | 'narrative' | 'consent' | 'extras' | 'review' | `section:${string}`

export function stepForIssue(issue: Issue): StepId {
  const field = issue.field
  if (field === 'narrative') return 'narrative'
  if (field === 'call_type') return 'type'
  if (field === 'patient' || field.startsWith('patient.')) return 'patient'
  if (
    field === 'nature_of_call' || field === 'encounter_date' ||
    field === 'incident_number' || field === 'trauma_cause_id' || field.startsWith('options')
  ) return 'call'
  if (field === 'clinic' 
    || field.startsWith('clinic.') 
    || field === 'ambulance' 
    || field.startsWith('ambulance.')) return 'visit'
  const section = /^sections\.([a-z_]+)/.exec(field)
  if (section) {
    if (section[1] === 'consent_forms') return 'consent'
    if (section[1] === 'crew') return 'visit'
    return `section:${section[1]}`
  }
  return 'review'
}

export function issueText(issue: Issue, language: Language): string {
  const issues = copy[language].issues
  return issues[issue.code] ?? issues.invalid
}

export function messagesByPath(issues: Issue[], language: Language): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of issues) {
    if (!(issue.field in out)) out[issue.field] = issueText(issue, language)
  }
  return out
}

export function issuesForStep(issues: Issue[], step: StepId): Issue[] {
  return issues.filter((issue) => stepForIssue(issue) === step)
}
