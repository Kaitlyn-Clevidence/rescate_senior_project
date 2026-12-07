// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Updated: 12-06-2026
// P5: MVP
// Purpose: keeps an unfinished chart on device so a closed tab or a dropped
// connection does not lose it. 

import type { DraftState } from './chartState'

export const DRAFT_KEY = 'rescate:chart-draft'
export const DRAFT_TTL = 48 * 60 * 60 * 1000 // 48 hours

export interface SavedDraft {
  state: DraftState
  savedAt: number
}

// A draft belongs to the user who was typing it. It stays on the device through a
// sign-out or an ended session (so lunch away from the screen never loses a chart),
// but only that same user is ever offered it again.
export function saveDraft(state: DraftState, now: number = Date.now(), owner: number | null = null): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ state, savedAt: now, owner }))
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

// Removes a draft that belongs to a different user than the one now signed in.
export function dropDraftOfOtherUser(owner: number) {
  try {
    const stored = localStorage.getItem(DRAFT_KEY)
    if (!stored) return
    const parsed: unknown = JSON.parse(stored)
    if (parsed && typeof parsed === 'object' && 'owner' in parsed && typeof parsed.owner === 'number' && parsed.owner !== owner) {
      clearDraft()
    }
  } catch {
    // an unreadable draft is cleared the next time it is loaded
  }
}

export function loadDraft(now: number = Date.now(), owner: number | null = null): SavedDraft | null {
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
    if ('owner' in parsed && typeof parsed.owner === 'number' && parsed.owner !== owner) {
      clearDraft()
      return null
    }
    // drafts saved before notes existed have no notes list
    const notes = Array.isArray(parsed.state.notes) ? parsed.state.notes.filter((n): n is string => typeof n === 'string') : []
    return { state: { ...parsed.state, notes }, savedAt: parsed.savedAt }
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
