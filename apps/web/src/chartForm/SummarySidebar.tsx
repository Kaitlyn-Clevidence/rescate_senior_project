// Author(s): Kaitlyn Clevidence
// Started: 2026-11-28
// P5: MVP
// Purpose: side panel beside the form with key facts of the chart

import { ButtonBase, Card, CardContent, Checkbox, Chip, FormControlLabel, Stack,
  TextField, Typography } from '@mui/material'
import { useState } from 'react'
import type { DraftState } from './chartState'
import { formatAge, hasBirthDate } from './age'
import { copy } from './copy'
import { fieldLabel } from './labels'
import { NowButton } from './NowButton'
import type { Language, Nature } from './types'

interface Props {
  state: DraftState
  natures: Nature[]
  language: Language
  update: (patch: Partial<DraftState>) => void
  setSection: (key: string, value: unknown) => void
}

const VISIT_TIMES = {
  ambulance: ['dispatch_at', 'enroute_at', 'arrive_scene_at', 
    'patient_contact_at', 'depart_scene_at'],
  clinic: ['intake_time', 'discharge_time'],
} as const
const TRANSPORT_TIMES = ['in_transport_at', 'arrive_destination_at', 
  'transfer_of_care_at'] as const

type Obj = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const locale = (language: Language) => (language === 'es' ? 'es' : 'en-US')

function clock(value: string, language: Language): string | null {
  const date = new Date(value)
  return value === '' || Number.isNaN(date.getTime()) ? null : 
    date.toLocaleTimeString(locale(language), { timeStyle: 'short' })
}
function dayAndClock(value: string, language: Language): string | null {
  const date = new Date(value)
  return value === '' || Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString(locale(language), { dateStyle: 'medium', 
        timeStyle: 'short' })
}

function Line({ label, display, now, language, children }: {
  label: string
  now?: (value: string) => void // time lines: a one-tap "Now" beside the text
  language?: Language
  display: string | null
  children: React.ReactNode
}) {
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <div
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node |
           null)) setEditing(false) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') 
          setEditing(false) }}
      >
        <Typography variant="body2" sx={{ fontWeight: 700 }}>{label}:</Typography>
        {children}
      </div>
    )
  }
  const line = (
    <ButtonBase
      onClick={() => setEditing(true)}
      aria-label={`Edit ${label} (summary)`}
      sx={{ display: 'block', flex: 1, minWidth: 0, minHeight: 0, textAlign: 'left',
        py: 0.25, px: 0.5, mx: -0.5, borderRadius: 1, '&:hover': { bgcolor: 'action.selected' } }}
    >
      <Typography variant="body2" component="span" sx={{ overflowWrap: 'anywhere' }}>
        <strong>{label}:</strong>{' '}
        <span style={display ? undefined : { opacity: 0.5 }}>{display ?? '—'}</span>
      </Typography>
    </ButtonBase>
  )
  if (now && language && display === null) {
    return (
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        {line}
        <NowButton inBox={false} label={label} language={language} onNow={now} />
      </Stack>
    )
  }
  return line
}

function Input({ label, value, onChange, type = 'text', first, select, 
  placeholder, language, children }: {
  language?: Language
  label: string
  placeholder?: string
  value: string
  onChange: (v: string) => void
  type?: string
  first?: boolean
  select?: boolean
  children?: React.ReactNode
}) {
  return (
    <TextField
      size="small"
      fullWidth
      hiddenLabel
      type={type}
      select={select}
      value={value}
      autoFocus={first}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{
        htmlInput: { 'aria-label': `${label} (summary)` },
        select: select ? { native: true } : undefined,
        // every time box has a one-tap "Now"
        input: type === 'datetime-local' && language && value === ''
          ? { endAdornment: <NowButton label={label} language={language} onNow={onChange} /> }
          : undefined,
      }}
      sx={{ mb: 0.5 }}
    >
      {children}
    </TextField>
  )
}

export function SummarySidebar({ state, natures, language, update, 
    setSection }: Props) {
  const text = copy[language].sidebar
  const call = state.callType
  const p = state.patient
  const visit = (call === 'clinic' ? state.clinic : state.ambulance) as Obj
  const transport = (state.sections.transport ?? {}) as Obj

  const setPatient = (name: string, value: unknown) =>
    update({ patient: { ...p, values: { ...p.values, [name]: value } } })
  const setVisit = (name: string, value: string) =>
    update(call === 'clinic' ? { clinic: { ...state.clinic, [name]: value } } : 
      { ambulance: { ...state.ambulance, [name]: value } })

  const nature = natures.find((n) => n.code === state.nature)
  const natureName = nature ? (language === 'es' ? nature.label_es : nature.label_en) : null
  const name = [p.values.first_name, p.values.last_name].filter((v) => typeof v === 'string' && v.trim() !== '').join(' ')
  // a date of birth gives a calculated age; otherwise the estimate, if there is one
  const born = hasBirthDate(p.values)
  const age = born
    ? (formatAge(p.values.birth_date, state.encounterDate, language) ?? '')
    : typeof p.values.estimated_age === 'number' ? `${p.values.estimated_age} ${language === 'es' ? 'años' : 'yrs'}` : ''
  const patientShown = p.mode === 'existing'
    ? (p.patientId.trim() ? `#${p.patientId.trim()}` : null)
    : ([name, age].filter(Boolean).join(', ') || null)

  const timeLine = (section: string, field: string, value: string, set: (v: string) => void) => (
    <Line key={`${section}.${field}`} label={fieldLabel(section, field, language)} display={clock(value, language)} now={set} language={language}>
      <Input first label={fieldLabel(section, field, language)} type="datetime-local" language={language} value={value} onChange={set} />
    </Line>
  )

  return (
    <Card
      variant="outlined"
      component="aside"
      className="form-sidebar"
      sx={{
        bgcolor: 'action.hover',
        // stays in view beside the form just below the sticky top bar (5rem tall, see .topbar in App.css),
        // and scrolls on its own when it is taller than the space left
        position: { lg: 'sticky' },
        top: { lg: 'calc(5rem + 1rem)' },
        maxHeight: { lg: 'calc(100vh - 5rem - 2rem)' },
        overflowY: 'auto',
      }}
    >
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Stack spacing={0.5}>

          <Typography variant="body2" sx={{ py: 0.25, px: 0.5, mx: -0.5 }}>
            <strong>{text.callType}:</strong> {copy[language].call[call]}
          </Typography>

          <Line label={text.nature} display={natureName}>
            <Input first select label={text.nature} value={state.nature ?? ''} onChange={(code) => update({ nature: code || null, traumaCauseId: null })}>
              {state.nature === null && <option value="" />}
              {natures.filter((n) => n.call_types.includes(call)).map((n) => (
                <option key={n.code} value={n.code}>{language === 'es' ? n.label_es : n.label_en}</option>
              ))}
            </Input>
          </Line>
          {state.ama && <Chip color="warning" size="small" label={text.ama} sx={{ alignSelf: 'flex-start', my: 0.5 }} />}

          <Line label={text.patient} display={patientShown}>
            {p.mode === 'existing' ? (
              <Input first label={copy[language].patient.patientNumber} value={p.patientId} onChange={(v) => update({ patient: { ...p, patientId: v } })} />
            ) : (
              <>
                <Input first placeholder={text.first} label={fieldLabel('new_patient', 'first_name', language)} value={str(p.values.first_name)} onChange={(v) => setPatient('first_name', v)} />
                <Input placeholder={text.last} label={fieldLabel('new_patient', 'last_name', language)} value={str(p.values.last_name)} onChange={(v) => setPatient('last_name', v)} />
                {/* with a date of birth the age is calculated */}
                {!born && (
                  <Input
                    placeholder={text.age}
                    label={fieldLabel('new_patient', 'estimated_age', language)}
                    type="number"
                    value={p.values.estimated_age === undefined || p.values.estimated_age === null ? '' : String(p.values.estimated_age)}
                    onChange={(v) => setPatient('estimated_age', v === '' ? '' : Number(v))}
                  />
                )}
              </>
            )}
          </Line>
          {/* made by the server and unique: shown, never edited */}
          <Typography variant="body2" sx={{ py: 0.25, overflowWrap: 'anywhere' }}>
            <strong>{text.incident}:</strong> {state.incidentNumber.trim() || '—'}
          </Typography>
          <Line label={text.date} display={dayAndClock(state.encounterDate, language)}>
            <Input first language={language} label={text.date} type="datetime-local" value={state.encounterDate} onChange={(v) => update({ encounterDate: v })} />
          </Line>
          {VISIT_TIMES[call].map((field) => timeLine(call, field, str(visit[field]), (v) => setVisit(field, v)))}

          {!state.ama && (
            <>
              <FormControlLabel
                label={text.transportQuestion}
                sx={{ m: 0, py: 0.25 }}
                slotProps={{ typography: { variant: 'body2', sx: { fontWeight: 700 } } }}
                control={
                  <Checkbox
                    size="small"
                    sx={{ p: 0, mr: 1, minHeight: 0, minWidth: 0 }}
                    checked={state.transport}
                    onChange={(e) => update({ transport: e.target.checked })}
                    slotProps={{ input: { 'aria-label': `${text.transport} (summary)` } }}
                  />
                }
              />
              {state.transport && (
                <>
                  <Line label={fieldLabel('transport', 'destination', language)} display={str(transport.destination).trim() || null}>
                    <Input first label={fieldLabel('transport', 'destination', language)} value={str(transport.destination)} onChange={(v) => setSection('transport', { ...transport, destination: v })} />
                  </Line>
                  {TRANSPORT_TIMES.map((field) => timeLine('transport', field, str(transport[field]), (v) => setSection('transport', { ...transport, [field]: v })))}
                </>
              )}
            </>
          )}

          {/* always available once a nature is picked (not on an AMA chart): it adds every optional section */}
          {!state.ama && state.nature !== null && (
            <FormControlLabel
              label={text.fullChartQuestion}
              sx={{ m: 0, py: 0.25 }}
                slotProps={{ typography: { variant: 'body2', sx: { fontWeight: 700 } } }}
              control={
                <Checkbox
                  size="small"
                  sx={{ p: 0, mr: 1, minHeight: 0, minWidth: 0 }}
                  checked={state.fullChart}
                  onChange={(e) => update({ fullChart: e.target.checked })}
                  slotProps={{ input: { 'aria-label': `${copy[language].call.fullChartNote} (summary)` } }}
                />
              }
            />
          )}
        </Stack>
      </CardContent>
    </Card>
  )
}
