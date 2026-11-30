// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: a patient's age worked out from their date of birth, as of the time
// of the call. With a birth date the age is a fact, so the form calculates it

import type { Language } from './types'

function dateParts(value: unknown): { y: number; m: number; d: number } | null {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return null
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const real = new Date(y, m - 1, d)
  return real.getFullYear() === y && real.getMonth() === m - 1 && real.getDate() === d ? { y, m, d } : null
}

export function ageOn(birthDate: unknown, asOf: unknown): { years: number; months: number } | null {
  const birth = dateParts(birthDate)
  if (!birth) return null
  const when = dateParts(asOf) ?? { y: new Date().getFullYear(), m: new Date().getMonth() + 1, d: new Date().getDate() }
  let months = (when.y - birth.y) * 12 + (when.m - birth.m)
  if (when.d < birth.d) months -= 1
  if (months < 0) return null
  return { years: Math.floor(months / 12), months: months % 12 }
}

export function formatAge(birthDate: unknown, asOf: unknown, language: Language): string | null {
  const age = ageOn(birthDate, asOf)
  if (!age) return null
  const es = language === 'es'
  if (age.years >= 1) return `${age.years} ${age.years === 1 ? (es ? 'año' : 'yr') : (es ? 'años' : 'yrs')}`
  if (age.months < 1) return es ? '<1 mes' : '<1 mo'
  return `${age.months} ${age.months === 1 ? (es ? 'mes' : 'mo') : (es ? 'meses' : 'mo')}`
}

export const hasBirthDate = (values: Record<string, unknown>): boolean =>
  typeof values.birth_date === 'string' && values.birth_date.trim() !== ''
