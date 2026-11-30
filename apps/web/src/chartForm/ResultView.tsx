// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: what the user sees after submitting: saved (and the chart read back
// from the server), or a practice chart that was checked and discarded.

import { Alert, Button, Card, CardContent, Stack, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { formatAge } from './age'
import { api } from './api'
import { copy } from './copy'
import { choiceLabel, fieldLabel, rowName, sectionTitle } from './labels'
import type { ChartDetail, Language, Nature, SubmitResult } from './types'

interface Props {
  result: SubmitResult
  language: Language
  onStartAnother: () => void
}

function show(section: string, field: string, value: unknown, language: Language): string {
  if (value === null || value === undefined || value === '') return copy[language].result.notAnswered
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'string' ? choiceLabel(section, field, v, language) : String(v))).join(', ')
  if (typeof value === 'boolean') return value ? copy[language].buttons.yes : copy[language].buttons.no
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString(language === 'es' ? 'es' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })
    }
  }
  if (typeof value === 'string') return choiceLabel(section, field, value, language)
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function Fields({ section, data, language }: { section: string; data: Record<string, unknown>; language: Language }) {
  const entries = Object.entries(data).filter(([, v]) => v !== null && v !== undefined && v !== '')
  if (entries.length === 0) return <Typography color="text.secondary">{copy[language].review.nothingEntered}</Typography>
  return (
    <dl style={{ margin: 0 }}>
      {entries.map(([field, value]) => (
        <div key={field} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', padding: '0.15rem 0' }}>
          <dt style={{ fontWeight: 600, minWidth: '11rem' }}>{fieldLabel(section, field, language)}</dt>
          <dd style={{ margin: 0 }}>{show(section, field, value, language)}</dd>
        </div>
      ))}
    </dl>
  )
}

function withAge(patient: Record<string, unknown>, encounterDate: string, language: Language): Record<string, unknown> {
  const age = formatAge(patient.birth_date, encounterDate, language)
  return age ? { ...patient, age } : patient
}

export function ChartDetailView({ chart, language, hideTitle }: { chart: ChartDetail; language: Language; hideTitle?: boolean }) {
  const text = copy[language].result
  const [natures, setNatures] = useState<Nature[]>([])
  useEffect(() => {
    let cancelled = false
    api.natures().then((list) => { if (!cancelled) setNatures(list) }, () => { /* the code is shown instead */ })
    return () => { cancelled = true }
  }, [])
  const nature = natures.find((n) => n.code === chart.nature_of_call)
  const natureName = nature ? (language === 'es' ? nature.label_es : nature.label_en) : chart.nature_of_call
  return (
    <Stack spacing={2} aria-label={text.savedChart} component="section">
      {!hideTitle && <Typography variant="h6" component="h2">{text.savedChart} #{chart.chart_id}</Typography>}
      <Card variant="outlined"><CardContent>
        <Fields
          section="chart"
          language={language}
          data={{
            nature_of_call: natureName,
            encounter_date: chart.encounter_date,
            incident_number: chart.incident_number,
            created_by_name: chart.created_by_name,
            cause: chart.trauma_cause ? (language === 'es' ? chart.trauma_cause.name_es : chart.trauma_cause.name_en) : undefined,
          }}
        />
      </CardContent></Card>
      <Typography variant="subtitle1" component="h3">{text.patient}</Typography>
      <Card variant="outlined"><CardContent><Fields section="new_patient" data={withAge(chart.patient, chart.encounter_date, language)} language={language} /></CardContent></Card>
      {(chart.clinic || chart.ambulance) && (
        <>
          <Typography variant="subtitle1" component="h3">{text.visit}</Typography>
          <Card variant="outlined"><CardContent>
            <Fields section={chart.clinic ? 'clinic' : 'ambulance'} data={(chart.clinic ?? chart.ambulance) as Record<string, unknown>} language={language} />
          </CardContent></Card>
        </>
      )}
      {chart.narrative && (
        <>
          <Typography variant="subtitle1" component="h3">{text.narrative}</Typography>
          <Typography sx={{ whiteSpace: 'pre-wrap' }}>{chart.narrative}</Typography>
        </>
      )}
      {Object.entries(chart.sections ?? {}).map(([section, value]) => {
        const rows = Array.isArray(value) ? (value as Record<string, unknown>[]) : [value as Record<string, unknown>]
        return (
          <div key={section}>
            <Typography variant="subtitle1" component="h3">{sectionTitle(section, language)}</Typography>
            <Stack spacing={1}>
              {rows.map((row, i) => (
                <Card variant="outlined" key={i}><CardContent>
                  {rows.length > 1 && <Typography variant="caption">{`${rowName(section, language)} ${i + 1}`}</Typography>}
                  <Fields section={section} data={row ?? {}} language={language} />
                </CardContent></Card>
              ))}
            </Stack>
          </div>
        )
      })}
    </Stack>
  )
}

export function ResultView({ result, language, onStartAnother }: Props) {
  const text = copy[language].result
  const [chart, setChart] = useState<ChartDetail | null>(null)
  const [failed, setFailed] = useState(false)
  const chartId = result.status === 'saved' ? result.chart_id : null

  useEffect(() => {
    if (chartId === null) return
    let cancelled = false
    api.detail(chartId).then(
      (c) => { if (!cancelled) setChart(c) },
      () => { if (!cancelled) setFailed(true) },
    )
    return () => { cancelled = true }
  }, [chartId])

  if (result.status === 'practice_discarded') {
    return (
      <Stack spacing={2}>
        <Alert severity="info"><strong>{text.practiceTitle}</strong> {text.practiceBody}</Alert>
        <div><Button variant="contained" onClick={onStartAnother}>{text.startAnother}</Button></div>
      </Stack>
    )
  }

  return (
    <Stack spacing={2}>
      <Alert severity="success"><strong>{text.savedTitle}</strong> {text.savedBody(result.chart_id)}</Alert>
      {!chart && !failed && <Typography>{text.loadingChart}</Typography>}
      {failed && <Alert severity="warning">{text.couldNotLoad}</Alert>}
      {chart && <ChartDetailView chart={chart} language={language} />}
      <div><Button variant="contained" onClick={onStartAnother}>{text.startAnother}</Button></div>
    </Stack>
  )
}

