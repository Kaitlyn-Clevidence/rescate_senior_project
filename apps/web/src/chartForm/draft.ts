// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: keeps an unfinished chart on device so a closed tab or a dropped
// connection does not lose it. 

import type { DraftState } from './chartState'

export const DRAFT_KEY = 'rescate:chart-draft'
export const USER_KEY = 'rescate:demo-user'
export const DRAFT_TTL = 48 * 60 * 60 * 1000 // 48 hours

export interface SavedDraft {
  state: DraftState
  savedAt: number
}

export function saveDraft(state: DraftState, now: number = Date.now()): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ state, savedAt: now }))
    return true
  } catch {
    return false // storage full or unavailable: the draft just is not kept
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    // storage unavailable: nothing to clear
  }
}

// The saved draft, or null if there is none
export function loadDraft(now: number = Date.now()): SavedDraft | null {
  try {
    const stored = localStorage.getItem(DRAFT_KEY)
    if (!stored) return null
    const parsed: unknown = JSON.parse(stored)
    if (
      !parsed || typeof parsed !== 'object' ||
      !('savedAt' in parsed) || typeof parsed.savedAt !== 'number' ||
      !('state' in parsed) || !isDraftState(parsed.state) ||
      now - parsed.savedAt >= DRAFT_TTL
    ) {
      clearDraft()
      return null
    }
    return { state: parsed.state, savedAt: parsed.savedAt }
  } catch {
    clearDraft()
    return null
  }
}

function isDraftState(value: unknown): value is DraftState {
  if (!value || typeof value !== 'object') return false
  const s = value as Record<string, unknown>
  const patient = s.patient as Record<string, unknown> | undefined
  return (
    (s.callType === 'clinic' || s.callType === 'ambulance') &&
    (s.nature === null || typeof s.nature === 'string') &&
    typeof s.narrative === 'string' &&
    typeof s.encounterDate === 'string' &&
    typeof s.fullChart === 'boolean' && typeof s.transport === 'boolean' &&
    typeof s.vehicleAccident === 'boolean' && typeof s.ama === 'boolean' &&
    Array.isArray(s.extraSections) &&
    typeof s.sections === 'object' && s.sections !== null &&
    typeof s.clinic === 'object' && s.clinic !== null &&
    typeof s.ambulance === 'object' && s.ambulance !== null &&
    typeof patient === 'object' && patient !== null &&
    (patient.mode === 'new' || patient.mode === 'existing') &&
    typeof patient.values === 'object' && patient.values !== null
  )
}

export function loadUser(): number | null {
  try {
    const stored = localStorage.getItem(USER_KEY)
    return stored && /^[1-9]\d*$/.test(stored) ? Number(stored) : null
  } catch {
    return null
  }
}

export function saveUser(id: number | null) {
  try {
    if (id === null) localStorage.removeItem(USER_KEY)
    else localStorage.setItem(USER_KEY, String(id))
  } catch {
    // storage unavailable: the choice just is not remembered
  }
}
