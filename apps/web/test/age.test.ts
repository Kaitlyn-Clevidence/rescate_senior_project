// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests the age worked out from a date of birth.

import { describe, expect, it } from 'vitest'
import { ageOn, formatAge, hasBirthDate } from '../src/chartForm/age'

describe('ageOn', () => {
  it.each([
    ['1985-08-20', '2026-11-28T10:00', { years: 41, months: 3 }],
    ['1985-08-20', '2026-08-20', { years: 41, months: 0 }], 
    ['1985-08-20', '2026-08-19', { years: 40, months: 11 }], 
    ['2000-02-29', '2026-02-28', { years: 25, months: 11 }], 
    ['2026-11-01', '2026-11-28', { years: 0, months: 0 }],
    ['2026-03-31', '2026-11-28', { years: 0, months: 7 }],
  ])('%s on %s', (birth, when, expected) => {
    expect(ageOn(birth, when)).toEqual(expected)
  })

  it.each([['2026-12-01'], ['not a date'], [''], [undefined], [null], [42], ['2026-02-30']])('has no age for %s', (birth) => {
    expect(ageOn(birth, '2026-11-28')).toBeNull()
  })

  it('uses today when the call date is missing', () => {
    expect(ageOn('2000-01-01', '')?.years).toBeGreaterThanOrEqual(25)
  })
})

describe('formatAge', () => {
  it('writes years, with one year in the singular', () => {
    expect(formatAge('1985-08-20', '2026-11-28', 'en')).toBe('41 yrs')
    expect(formatAge('2025-08-20', '2026-11-28', 'en')).toBe('1 yr')
  })

  it('writes months for a baby, and "<1 mo" for a newborn', () => {
    expect(formatAge('2026-03-31', '2026-11-28', 'en')).toBe('7 mo')
    expect(formatAge('2026-10-28', '2026-11-28', 'en')).toBe('1 mo')
    expect(formatAge('2026-11-20', '2026-11-28', 'en')).toBe('<1 mo')
  })

  it('writes Spanish', () => {
    expect(formatAge('1985-08-20', '2026-11-28', 'es')).toBe('41 años')
    expect(formatAge('2025-08-20', '2026-11-28', 'es')).toBe('1 año')
    expect(formatAge('2026-03-31', '2026-11-28', 'es')).toBe('7 meses')
    expect(formatAge('2026-10-28', '2026-11-28', 'es')).toBe('1 mes')
    expect(formatAge('2026-11-20', '2026-11-28', 'es')).toBe('<1 mes')
  })

  it('is null when there is no usable birth date', () => {
    expect(formatAge('', '2026-11-28', 'en')).toBeNull()
  })
})

describe('hasBirthDate', () => {
  it('is true only for a non-empty birth date', () => {
    expect(hasBirthDate({ birth_date: '1985-08-20' })).toBe(true)
    expect(hasBirthDate({ birth_date: '  ' })).toBe(false)
    expect(hasBirthDate({})).toBe(false)
    expect(hasBirthDate({ birth_date: 5 })).toBe(false)
  })
})
