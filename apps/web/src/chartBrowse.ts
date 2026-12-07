// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// Purpose: what the View Charts list sends to the API and shows back. The
// searching, date range, sorting and paging all happen in the API's database
// (GET /charts/search), so the page never holds more than the pages loaded.

export interface ChartRow {
  chart_id: number
  encounter_date: string
  nature_of_call: string
  incident_number?: string | null
  patient_name: string | null // empty or missing for an anonymous patient
  birth_date?: string | null
  estimated_age?: number | null
}

export type SortKey = 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc'

export interface Filters {
  query: string
  from: string // yyyy-mm-dd or empty
  to: string // yyyy-mm-dd or empty, inclusive
  sort: SortKey
}

export interface ChartPage {
  items: ChartRow[]
  total: number
}

export const PAGE_SIZE = 25

export function searchUrl(filters: Filters, offset: number): string {
  const params = new URLSearchParams({ sort: filters.sort, limit: String(PAGE_SIZE), offset: String(offset) })
  if (filters.query.trim()) params.set('q', filters.query.trim())
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  return `/api/charts/search?${params}`
}

export function isChartPage(data: unknown): data is ChartPage {
  return (
    !!data && typeof data === 'object' &&
    Array.isArray((data as ChartPage).items) && typeof (data as ChartPage).total === 'number'
  )
}

// shown beside the name; from the birth date when there is one, else the estimate
export function ageOf(row: ChartRow, now: Date = new Date()): number | null {
  if (row.birth_date) {
    const born = new Date(row.birth_date)
    if (!Number.isNaN(born.getTime())) {
      let years = now.getFullYear() - born.getFullYear()
      const beforeBirthday =
        now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())
      if (beforeBirthday) years -= 1
      return Math.max(years, 0)
    }
  }
  return typeof row.estimated_age === 'number' ? row.estimated_age : null
}
