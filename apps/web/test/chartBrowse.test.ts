import { describe, expect, it } from 'vitest'
import { ageOf, isChartPage, searchUrl, type Filters } from '../src/chartBrowse'

const none: Filters = { query: '', from: '', to: '', sort: 'date-desc' }

describe('searchUrl', () => {
  it('asks for the first page with only the sort when nothing is filled in', () => {
    expect(searchUrl(none, 0)).toBe('/api/charts/search?sort=date-desc&limit=25&offset=0')
  })
  it('sends the trimmed words, the dates and the offset, encoded', () => {
    const url = searchUrl({ query: '  ana & trauma ', from: '2026-01-01', to: '2026-02-01', sort: 'name-asc' }, 50)
    const params = new URL(url, 'http://x').searchParams
    expect(params.get('q')).toBe('ana & trauma')
    expect(params.get('from')).toBe('2026-01-01')
    expect(params.get('to')).toBe('2026-02-01')
    expect(params.get('sort')).toBe('name-asc')
    expect(params.get('offset')).toBe('50')
  })
})

describe('isChartPage', () => {
  it('accepts a page and rejects anything else', () => {
    expect(isChartPage({ items: [], total: 0 })).toBe(true)
    expect(isChartPage([])).toBe(false)
    expect(isChartPage({ items: [] })).toBe(false)
    expect(isChartPage(null)).toBe(false)
  })
})

describe('ageOf', () => {
  const now = new Date('2026-12-06T12:00:00')
  const row = { chart_id: 1, encounter_date: '', nature_of_call: '', patient_name: '' }
  it('uses the birth date before the estimate, counting birthdays not yet reached', () => {
    expect(ageOf({ ...row, birth_date: '1992-12-07T00:00:00', estimated_age: 5 }, now)).toBe(33)
    expect(ageOf({ ...row, birth_date: '1992-12-06T00:00:00' }, now)).toBe(34)
  })
  it('falls back to the estimate, or nothing', () => {
    expect(ageOf({ ...row, estimated_age: 8 }, now)).toBe(8)
    expect(ageOf(row, now)).toBeNull()
  })
})
