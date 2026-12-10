// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Updated: 12-10-2026
// P5: MVP
// Purpose: the "New chart" page. It loads what the API says the form is, asks
// the API which parts a chart needs for the chosen nature of call, walks the
// user through those parts one screen at a time, and submits the chart. All the
// business rules live on the server; this only shows its answers.

import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, FormControlLabel, LinearProgress,
  MenuItem, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError } from './api'
import { formatAge, hasBirthDate } from './age'
import { buildSubmission, emptyDraft, includedSections, type DraftState } from './chartState'
import { ChartExtras } from './ChartExtras'
import { copy } from './copy'
import { clearDraft, loadDraft, saveDraft, type SavedDraft } from './draft'
import { FieldInput } from './FieldInput'
import { issueText, issuesForStep, messagesByPath, stepForIssue, type StepId } from './issues'
import { fieldLabel, sectionTitle } from './labels'
import { PatientSearch } from './PatientSearch'
import { NowButton } from './NowButton'
import { ResultView } from './ResultView'
import { SectionForm } from './SectionForm'
import { SummarySidebar } from './SummarySidebar'
import { PageHeader } from '../layout/PageHeader'
import { DateField } from '../components/DateField'
import { FORM_GAP, FORM_WIDTH, SIDEBAR_WIDTH } from '../layout/pageWidth'
import type {
  FieldDescriptions, FormDefinition, Issue, Language, Nature, Role, StaffMember, SubmitResult, TraumaCause,
} from './types'

// sections that have their own place in the flow, so they get no step of their own
const SPECIAL = new Set(['clinic', 'ambulance', 'crew', 'consent_forms'])
const CONSENT_HIDDEN = ['form_type', 'language', 'text_version', 'signature_key', 'witness_signature_key']

interface Loaded {
  natures: Nature[]
  fields: FieldDescriptions
  traumaCauses: TraumaCause[]
}

// the date of birth goes just before the age, since it decides what the age box is
function birthDateFirst<T>(entries: [string, T][]): [string, T][] {
  const birth = entries.find(([name]) => name === 'birth_date')
  if (!birth) return entries
  const rest = entries.filter(([name]) => name !== 'birth_date')
  const at = rest.findIndex(([name]) => name === 'estimated_age')
  return at === -1 ? entries : [...rest.slice(0, at), birth, ...rest.slice(at)]
}

// canSearchPatients says whether this user may look up existing patients; when
// not, the toggle is hidden and the chart is always for a new patient.
export function ChartFormPage({ language, role, userId, title, canSearchPatients = true }: { language: Language; role: Role; userId: number; title?: string; canSearchPatients?: boolean }) {
  const text = copy[language]
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [staff, setStaff] = useState<StaffMember[] | null>(null)
  const [state, setState] = useState<DraftState>(() => emptyDraft())
  const [fetchedDefinition, setDefinition] = useState<FormDefinition | null>(null)
  const [step, setStep] = useState<StepId>('type')
  const [issues, setIssues] = useState<Issue[]>([])
  const [submitError, setSubmitError] = useState<'network' | 'forbidden' | 'signedOut' | 'server' | 'generic' | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [files, setFiles] = useState<File[]>([]) // photos/PDFs for the chart; kept in memory only
  const [found, setFound] = useState<SavedDraft | null>(() => loadDraft(Date.now(), userId))
  const [touched, setTouched] = useState(false)
  const topRef = useRef<HTMLDivElement>(null)

  // ---- load the form description once ----
  useEffect(() => {
    let cancelled = false
    Promise.all([api.natures(), api.fields(), api.traumaCauses()]).then(
      ([natures, fields, traumaCauses]) => { if (!cancelled) setLoaded({ natures, fields, traumaCauses }) },
      () => { if (!cancelled) setLoadError(true) },
    )
    return () => { cancelled = true }
  }, [attempt])

  // ---- the staff list, for the crew ----
  useEffect(() => {
    let cancelled = false
    api.staff().then(
      (list) => { if (!cancelled) setStaff(list) },
      () => { /* no list: the crew picker says so */ },
    )
    return () => { cancelled = true }
  }, [attempt])

  // ---- every chart gets a server-made, unique incident number as soon as it is started ----
  const needsNumber = state.incidentNumber === ''
  useEffect(() => {
    if (!needsNumber) return
    let cancelled = false
    api.incidentNumber().then(
      (incidentNumber) => { if (!cancelled) setState((s) => (s.incidentNumber === '' ? { ...s, incidentNumber } : s)) },
      () => { /* no number now: the chart is saved without one typed, and the server makes it */ },
    )
    return () => { cancelled = true }
  }, [needsNumber, attempt])

  // ---- ask the server what this chart needs whenever the choices change ----
  const { callType, nature, transport, vehicleAccident, ama } = state
  const definition = nature ? fetchedDefinition : null
  useEffect(() => {
    if (!nature) return
    let cancelled = false
    api.definition({ callType, nature, fullChart: false, transport, vehicleAccident, ama }).then(
      (d) => { if (!cancelled) setDefinition(d) },
      () => { if (!cancelled) setDefinition(null) },
    )
    return () => { cancelled = true }
  }, [callType, nature, transport, vehicleAccident, ama])

  // ---- keep an unfinished chart on this device ----
  useEffect(() => {
    if (touched && !result) saveDraft(state, Date.now(), userId)
  }, [state, touched, result, userId])

  const update = useCallback((patch: Partial<DraftState>) => {
    setTouched(true)
    setState((s) => ({ ...s, ...patch }))
  }, [])
  const setSection = (key: string, value: unknown) => update({ sections: { ...state.sections, [key]: value } })

  // Who is signed in comes from the session (App.tsx), never from a choice on this page
  const fieldsFor = (section: string) => loaded?.fields.sections[section]
  const messages = useMemo(() => messagesByPath(issues, language), [issues, language])

  // ---- which screens this chart has ----
  const steps = useMemo<StepId[]>(() => {
    if (!definition) return ['call']
    const list: StepId[] = ['call', 'patient']
    if (!state.ama) {
      list.push('visit')
      for (const s of includedSections(state, definition)) {
        if (!SPECIAL.has(s)) list.push(`section:${s}`)
      }
    }
    list.push('narrative', 'consent', 'extras', 'review')
    return list
  }, [definition, state])

  const stepTitle = (id: StepId) =>
    id.startsWith('section:') ? sectionTitle(id.slice(8), language) : text.steps[id as keyof typeof text.steps]

  const index = Math.max(0, steps.indexOf(step))
  const go = (id: StepId) => {
    if (id === 'consent') {
      const rows = state.sections.consent_forms
      if (!Array.isArray(rows) || rows.length === 0) {
        setState((s) => ({
          ...s,
          sections: { ...s.sections, consent_forms: [{ language, text_version: 1, signed_at: s.encounterDate }] },
        }))
      }
    }
    setStep(id)
    topRef.current?.scrollIntoView?.({ block: 'start' })
  }

  const startOver = () => {
    clearDraft()
    setState(emptyDraft())
    setFiles([])
    setIssues([])
    setSubmitError(null)
    setResult(null)
    setTouched(false)
    setFound(null)
    go('type')
  }

  async function submit() {
    setSubmitting(true)
    setSubmitError(null)
    setIssues([])
    try {
      const outcome = await api.submit(buildSubmission(state, definition), files)
      clearDraft()
      setResult(outcome)
    } catch (e) {
      if (e instanceof ApiError && e.issues.length > 0) {
        setIssues(e.issues)
        go('review')
      } else if (e instanceof ApiError) {
        setSubmitError(
          e.status === 0 ? 'network'
            : e.status === 403 ? 'forbidden'
              : e.status === 401 ? 'signedOut'
                : e.status >= 500 ? 'server'
                  : 'generic',
        )
      } else {
        setSubmitError('generic')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const heading = title ? <PageHeader title={title} /> : null
  const centered = (node: React.ReactNode) => (
    <Box sx={{ maxWidth: FORM_WIDTH, mx: 'auto' }}>{heading}{node}</Box>
  )

  // ---------------- screens ----------------
  if (loadError) {
    return centered(
      <Stack spacing={2}>
        <Alert severity="error">{text.loadFailed}</Alert>
        <div><Button variant="contained" onClick={() => { 
          setLoadError(false); setAttempt((n) => n + 1) }}>{text.retry}
          </Button></div>
      </Stack>
    )
  }
  if (!loaded) return centered(<Stack sx={{ alignItems: 'center', p: 4 }}>
    <CircularProgress aria-label={text.loading} /></Stack>)

  if (result) return centered(<ResultView result={result} language={language} onStartAnother={startOver} />)

  const stepIssues = (id: StepId) => issuesForStep(issues, id).length

  const chooseType = (v: 'clinic' | 'ambulance') => {
    if (v !== state.callType || state.nature !== null) {
      update({ 
        callType: v, 
        nature: null, 
        ama: false, 
        vehicleAccident: false, 
        fullChart: false, 
        clinic: {}, 
        ambulance: {} 
      })
    }
    go('call')
  }
  const typeScreen = (
    <Stack spacing={2}>
      <Box sx={{ 
        display: 'grid', 
        gap: 2, 
        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } 
        }} role="group" aria-label={text.call.callType}>
        {(['clinic', 'ambulance'] as const).map((v) => (
          <ToggleButton
            key={v}
            value={v}
            selected={state.callType === v && state.nature !== null}
            onChange={() => chooseType(v)}
            sx={{ 
              height: { xs: 120, sm: 180 },
              fontSize: { xs: '1.4rem', sm: '1.9rem' },
              borderRadius: 2, 
              border: 1, 
              borderColor: 'divider' }}
          >
            {text.call[v]}
          </ToggleButton>
        ))}
      </Box>
    </Stack>
  )

  const callScreen = (
    <Stack spacing={3}>
      <div>
        <Typography variant="h5" component="h2">{text.call.nature}</Typography>
        <Box sx={{ 
          display: 'grid', 
          gap: 1.5, 
          gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' 
          }} role="group" aria-label={text.call.nature}>
          {loaded.natures.filter((n) => n.call_types.includes(callType)).map((n) => (
            <ToggleButton
              key={n.code}
              value={n.code}
              selected={state.nature === n.code}
              onChange={() => update({ nature: n.code, traumaCauseId: null })}
              sx={{ 
                height: 64, 
                borderRadius: 2, 
                border: 1, 
                borderColor: 'divider', 
                textAlign: 'center', 
                lineHeight: 1.2 
              }}
            >
              {language === 'es' ? n.label_es : n.label_en}
            </ToggleButton>
          ))}
        </Box>
        {messages.nature_of_call && <Typography color="error" variant="body2">{messages.nature_of_call}</Typography>}
      </div>

      <DateField
        kind="datetime"
        label={text.call.encounterDate}
        value={state.encounterDate}
        onChange={(v) => update({ encounterDate: v })}
        error={Boolean(messages.encounter_date)}
        helperText={messages.encounter_date}
        endAdornment={state.encounterDate === ''
          ? <NowButton label={text.call.encounterDate} language={language} onNow={(v) => update({ encounterDate: v })} />
          : undefined}
      />
      <TextField
        label={text.call.incidentNumber}
        value={state.incidentNumber}
        error={Boolean(messages.incident_number)}
        slotProps={{ input: { readOnly: true } }}
      />

      <Stack>
        {!state.ama && (
          <FormControlLabel
            control={<Checkbox checked={state.fullChart} onChange={(e) => 
              update({ fullChart: e.target.checked })} />}
            label={text.call.fullChart}
          />
        )}
        {!state.ama && <FormControlLabel
          control={<Checkbox checked={state.transport} onChange={(e) => 
            update({ transport: e.target.checked })} />}
          label={text.call.transport}
        />}
        {!state.ama && callType === 'ambulance' && (
          <FormControlLabel
            control={<Checkbox checked={state.vehicleAccident} onChange={(e) => 
              update({ vehicleAccident: e.target.checked })} />}
            label={text.call.vehicleAccident}
          />
        )}
        <FormControlLabel
          control={<Checkbox checked={state.ama} onChange={(e) => 
            update({ ama: e.target.checked })} />}
          label={text.call.ama}
        />
      </Stack>

      {definition?.requires_trauma_cause && (
        <TextField
          select
          label={text.call.traumaCause}
          error={Boolean(messages.trauma_cause_id)}
          required
          value={state.traumaCauseId ?? ''}
          onChange={(e) => update({ traumaCauseId: e.target.value === '' ? null : Number(e.target.value) })}
        >
          {loaded.traumaCauses.filter((c) => c.is_active).map((c) => (
            <MenuItem key={c.trauma_cause_id} value={c.trauma_cause_id}>{language === 'es' ? c.name_es : c.name_en}</MenuItem>
          ))}
        </TextField>
      )}

      <div>
        {!definition ? (
          <Typography color="text.secondary">{text.call.nothingPicked}</Typography>
        ) : (
          <>
            <Typography variant="body2" gutterBottom>
              {text.call.whatThisNeeds}:{' '}
              {definition.required_sections.map((s) => sectionTitle(s, language)).join(', ')}
            </Typography>
            {!state.ama && !state.fullChart && (
              <>
                <Typography variant="subtitle2">{text.extras.title}</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                  {definition.allowed_sections
                    .filter((s) => !definition.required_sections.includes(s) && !SPECIAL.has(s))
                    .map((s) => {
                      const on = state.extraSections.includes(s)
                      return (
                        <Chip
                          key={s}
                          label={sectionTitle(s, language)}
                          color={on ? 'primary' : 'default'}
                          variant={on ? 'filled' : 'outlined'}
                          onClick={() => update({ extraSections: on ? state.extraSections.filter((x) =>
                             x !== s) : [...state.extraSections, s] })}
                          aria-pressed={on}
                        />
                      )
                    })}
                </Box>
              </>
            )}
          </>
        )}
      </div>
    </Stack>
  )

  const patientScreen = (
    <Stack spacing={2}>
      {canSearchPatients && (
        <ToggleButtonGroup
          exclusive
          value={state.patient.mode}
          onChange={(_, v: 'new' | 'existing' | null) => v && update({ patient: { ...state.patient, mode: v } })}
          aria-label={text.steps.patient}
        >
          <ToggleButton value="new">{text.patient.newPatient}</ToggleButton>
          <ToggleButton value="existing">{text.patient.existingPatient}</ToggleButton>
        </ToggleButtonGroup>
      )}
      {canSearchPatients && state.patient.mode === 'existing' ? (
        <PatientSearch
          language={language}
          selectedId={state.patient.patientId}
          error={messages.patient ?? messages['patient.patient_id']}
          onSelect={(patientId) => update({ patient: { ...state.patient, patientId } })}
        />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">{text.patient.ageRule}</Typography>
          <Typography variant="body2" color="text.secondary">{text.patient.unconsciousNote}</Typography>
          {birthDateFirst(Object.entries(loaded.fields.new_patient))
            .map(([name, description]) => {
              if (name === 'estimated_age' && hasBirthDate(state.patient.values)) {
                return (
                  <TextField
                    key={name}
                    label={text.patient.age}
                    value={formatAge(state.patient.values.birth_date, state.encounterDate, language) ?? ''}
                    helperText={text.patient.ageFromBirth}
                    slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }}
                  />
                )
              }
              return (
                <FieldInput
                  key={name}
                  section="new_patient"
                  name={name}
                  description={description}
                  value={state.patient.values[name]}
                  onChange={(v) => update({ patient: { ...state.patient, values:
                    { ...state.patient.values, [name]: v } } })}
                  language={language}
                  error={messages[`patient.new_patient.${name}`] ?? (
                    name === 'estimated_age' ? messages.patient : undefined)}
                  idPrefix="patient"
                />
              )
            })}
        </>
      )}
    </Stack>
  )

  const crewRows = (Array.isArray(state.sections.crew) ? state.sections.crew : []) as { user_id?: number }[]
  const crewIds = crewRows.map((r) => r.user_id)
  const visitFields = callType === 'clinic' ? loaded.fields.clinic : loaded.fields.ambulance
  const visitValues = callType === 'clinic' ? state.clinic : state.ambulance
  const visitScreen = (
    <Stack spacing={2}>
      <Typography variant="h5" component="h2">{text.steps.visit}</Typography>
      {Object.entries(visitFields).map(([name, description]) => (
        <FieldInput
          key={name}
          section={callType}
          name={name}
          description={description}
          value={visitValues[name]}
          onChange={(v) => update(callType === 'clinic' ? 
            { clinic: { ...state.clinic, [name]: v } } : 
            { ambulance: { ...state.ambulance, [name]: v } })}
          language={language}
          error={messages[`${callType}.${name}`]}
          idPrefix="visit"
        />
      ))}
      <Typography variant="h5" component="h2">{sectionTitle('crew', language)}</Typography>
      {(messages['sections.crew'] || issues.some((i) => i.code === 'provider_required')) && (
        <Typography color="error" variant="body2">
          {messages['sections.crew'] ?? text.issues.provider_required}
        </Typography>
      )}
      {!staff || staff.length === 0 ? (
        <Typography color="text.secondary">{text.crew.noStaff}</Typography>
      ) : (
        <Stack>
          {staff.filter((s) => s.role !== 'board').map((s) => (
            <FormControlLabel
              key={s.user_id}
              label={`${s.name ?? s.user_id} (${s.role})`}
              control={
                <Checkbox
                  checked={crewIds.includes(s.user_id)}
                  onChange={(e) =>
                    setSection('crew', e.target.checked
                      ? [...crewRows, { user_id: s.user_id }]
                      : crewRows.filter((r) => r.user_id !== s.user_id))
                  }
                />
              }
            />
          ))}
        </Stack>
      )}
    </Stack>
  )

  const narrativeScreen = (
    <Stack spacing={1}>
      <TextField
        label={text.steps.narrative}
        required
        multiline
        minRows={6}
        value={state.narrative}
        onChange={(e) => update({ narrative: e.target.value })}
        error={Boolean(messages.narrative)}
        helperText={messages.narrative ?? text.narrative.characters(state.narrative.length)}
      />
    </Stack>
  )

  const consentRows = state.sections.consent_forms
  const consentFields = fieldsFor('consent_forms')
  const consentScreen = consentFields && (
    <Stack spacing={2}>
      <Alert severity="info">{text.consent.typedNote}</Alert>
      <SectionForm
        section="consent_forms"
        many
        fields={consentFields.fields}
        value={Array.isArray(consentRows) && consentRows.length > 0 ? consentRows : [{}]}
        onChange={(v) => setSection('consent_forms', v)}
        language={language}
        messages={messages}
        hideTitle
        hideFields={state.ama ? CONSENT_HIDDEN : [...CONSENT_HIDDEN, 'witness_name', 'witness_signed_at']}
      />
    </Stack>
  )

  const extrasScreen = (
    <ChartExtras
      notes={state.notes}
      files={files}
      onNotes={(notes) => update({ notes })}
      onFiles={(f) => { setTouched(true); setFiles(f) }}
      language={language}
      practice={role === 'trainee'}
    />
  )

  const reviewScreen = (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">{text.review.help}</Typography>
      {issues.length > 0 && (
        <Alert severity="error">
          <strong>{text.review.problems(issues.length)}</strong>
          <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem' }}>
            {issues.map((issue, i) => (
              <li key={i}>
                {issueText(issue, language)}{' '}
                <small>({fieldLabel(issue.field.split('.')[1] ?? '', issue.field.split('.').pop() ?? '', language)})</small>{' '}
                <Button size="small" onClick={() => go(steps.includes(stepForIssue(issue)) ? stepForIssue(issue) : 'call')}>
                  {text.review.fix}
                </Button>
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {submitError && <Alert severity="error">{text.errors[submitError]}</Alert>}
      {role === 'trainee' && <Alert severity="info">{text.review.practiceNote}</Alert>}
      {role === 'board' && <Alert severity="warning">{text.review.boardNote}</Alert>}
      <dl style={{ margin: 0 }}>
        <dt style={{ fontWeight: 600 }}>{text.call.nature}</dt>
        <dd style={{ margin: 0 }}>{loaded.natures.find((n) => n.code === state.nature)?.[language === 'es' ? 'label_es' : 'label_en'] ?? '—'}</dd>
        <dt style={{ fontWeight: 600 }}>{text.steps.narrative}</dt>
        <dd style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{state.narrative.trim() || '—'}</dd>
        <dt style={{ fontWeight: 600 }}>{text.steps.extras}</dt>
        <dd style={{ margin: 0 }}>{text.withChart.summary(state.notes.length, files.length)}</dd>
      </dl>
      <div>
        <Button
          variant="contained"
          size="large"
          onClick={submit}
          disabled={submitting || role === 'board'}
        >
          {submitting ? text.review.submitting : text.review.submit}
        </Button>
      </div>
    </Stack>
  )

  let body = callScreen
  if (step === 'type') body = typeScreen
  if (step === 'patient') body = patientScreen
  else if (step === 'visit') body = visitScreen
  else if (step === 'narrative') body = narrativeScreen
  else if (step === 'consent') body = consentScreen ?? callScreen
  else if (step === 'extras') body = extrasScreen
  else if (step === 'review') body = reviewScreen
  else if (step.startsWith('section:')) {
    const key = step.slice(8)
    const description = fieldsFor(key)
    body = description ? (
      <SectionForm
        section={key}
        many={description.many}
        fields={description.fields}
        value={
          description.many && definition?.required_sections.includes(key) && !(Array.isArray(state.sections[key]) && (state.sections[key] as unknown[]).length > 0)
            ? [{}]
            : state.sections[key]
        }
        onChange={(v) => setSection(key, v)}
        language={language}
        messages={messages}
        hideTitle
      />
    ) : callScreen
  }

  return (
    <Stack spacing={3} ref={topRef}>

      {found && (
        <Alert
          severity="info"
          action={
            <Stack direction="row" spacing={1}>
              <Button size="small" onClick={() => { setState(found.state); setTouched(true); setFound(null); setStep(found.state.nature ? 'call' : 'type') }}>{text.draft.resume}</Button>
              <Button size="small" onClick={() => { clearDraft(); setFound(null) }}>{text.draft.discard}</Button>
            </Stack>
          }
        >
          {text.draft.found(new Date(found.savedAt).toLocaleString(language === 'es' ? 'es' : 'en-US'))}
        </Alert>
      )}

      {role === 'trainee' && <Alert severity="info">{text.role.asTrainee}</Alert>}
      {role === 'board' && <Alert severity="warning">{text.role.asBoard}</Alert>}

      {/* The column is centered on the whole screen on every step; the summary sits
          in the right margin on a large screen and below the form on a smaller one. */}
      <Box
        sx={{
          display: 'grid',
          gap: `${FORM_GAP}px`,
          alignItems: 'start',
          justifyContent: 'center',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            // the form fills the page width; the summary sits at its right edge
            // (the first step has no summary, so it keeps one full-width column and stays centered)
            lg: step === 'type' ? 'minmax(0, 1fr)' : `minmax(0, 1fr) ${SIDEBAR_WIDTH}px`,
          },
          '& > .form-column': { gridColumn: { lg: 1 }, gridRow: 1 },
          '& > .form-sidebar': {
            gridColumn: { xs: 1, lg: 2 },
            gridRow: { xs: 2, lg: 1 },
            justifySelf: { lg: 'end' },
            width: { lg: SIDEBAR_WIDTH },
          },
        }}
      >
      <Stack spacing={3} className="form-column" sx={{ minWidth: 0 }}>
      {heading}
      {step !== 'type' && (
      <div>
        <Typography variant="overline">{text.stepOf(index + 1, steps.length)}</Typography>
        <LinearProgress variant="determinate" value={((index + 1) / steps.length) * 100} aria-label={text.stepOf(index + 1, steps.length)} />
        <Tabs
          value={step}
          onChange={(_, id: StepId) => go(id)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label={text.stepOf(index + 1, steps.length)}
          sx={{ mt: 1, borderBottom: 1, borderColor: 'divider' }}
        >
          {steps.map((id, i) => (
            <Tab
              key={id}
              value={id}
              label={`${i + 1}. ${stepTitle(id)}`}
              sx={{ fontWeight: 700, minHeight: 52, color: stepIssues(id) > 0 && id !== step ? 'error.main' : undefined }}
            />
          ))}
        </Tabs>
      </div>
      )}

      {step === 'type' ? (
        <Typography variant="h5" component="h2">{text.call.callType}</Typography>
      ) : (
        <Typography variant="h5" component="h2">{stepTitle(step)}</Typography>
      )}
      {body}

      {step !== 'type' && <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
        {/* from the first step, Back returns to the clinic / ambulance choice */}
        <Button onClick={() => go(index === 0 ? 'type' : steps[index - 1])}>{text.buttons.back}</Button>
        {step !== 'review' && (
          <Button
            variant="contained"
            disabled={steps.length === 1}
            onClick={() => go(steps[Math.min(index + 1, steps.length - 1)])}
          >
            {text.buttons.next}
          </Button>
        )}
      </Stack>}
      </Stack>
      {step !== 'type' && (
        <SummarySidebar state={state} natures={loaded.natures} language={language} update={update} setSection={setSection} />
      )}
      </Box>
      {touched && <Typography variant="caption" color="text.secondary">{text.draft.saved}</Typography>}
    </Stack>
  )
}
