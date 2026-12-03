// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: what this device keeps in localStorage that comes from patient
// charts. Signing out (or a session ending) wipes the last search result, so
// the next person on a shared device never sees the last person's patients.
// An unfinished chart is NOT wiped: losing it to a session that timed out would
// lose real work. It belongs to the user who typed it (see chartForm/draft.ts),
// so only that user is offered it again. The theme choice is not patient data and stays.

export const CHART_CACHE_KEY = 'rescate:last-record'

export function clearLocalData() {
  try {
    localStorage.removeItem(CHART_CACHE_KEY)
  } catch {
    // storage unavailable (private browsing): nothing was kept to clear
  }
}
