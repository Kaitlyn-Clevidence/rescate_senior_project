// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// Purpose: the View Charts page: a search box (patient name, age or nature of
// call), a date range, a sort order and the list of matching charts, one page
// at a time. Clicking a chart opens its details.

import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, CardActionArea, Chip, Divider, LinearProgress, Paper, TextField, Typography } from '@mui/material'
import { PageHeader } from './layout/PageHeader'
import { DateField } from './components/DateField'
import { api } from './chartForm/api'
import type { Nature } from './chartForm/types'
import { ageOf, isChartPage, searchUrl, type ChartRow, type Filters, type SortKey } from './chartBrowse'

type Language = 'en' | 'es'

const text = {
  en: {
    heading: 'Charts',
    subtitle: 'Find a chart by patient, age, nature of call or incident number.',
    patient: 'Patient',
    nature: 'Nature of call',
    date: 'Date',
    unnamed: 'Unnamed patient',
    search: 'Search by patient name, age, nature of call or incident number',
    from: 'From',
    to: 'To',
    sort: 'Sort by',
    clear: 'Clear filters',
    loading: 'Loading charts...',
    failed: 'Unable to load the list of charts',
    none: 'No charts match.',
    empty: 'There are no charts yet.',
    count: (shown: number, total: number) => `Showing ${shown} of ${total} charts`,
    more: 'Load more',
    badRange: 'The start date is after the end date',
    age: (years: number) => `Age ${years}`,
    incident: 'Incident number',
    open: 'Open chart',
    sorts: {
      'date-desc': 'Date, newest first',
      'date-asc': 'Date, oldest first',
      'name-asc': 'Patient name, A to Z',
      'name-desc': 'Patient name, Z to A',
    },
  },
  es: {
    heading: 'Expedientes',
    subtitle: 'Encuentre un expediente por paciente, edad, naturaleza de la llamada o número de incidente.',
    patient: 'Paciente',
    nature: 'Naturaleza de la llamada',
    date: 'Fecha',
    unnamed: 'Paciente sin nombre',
    search: 'Buscar por nombre del paciente, edad, naturaleza de la llamada o número de incidente',
    from: 'Desde',
    to: 'Hasta',
    sort: 'Ordenar por',
    clear: 'Borrar filtros',
    loading: 'Cargando expedientes...',
    failed: 'No se pudo cargar la lista de expedientes',
    none: 'Ningún expediente coincide.',
    empty: 'Todavía no hay expedientes.',
    count: (shown: number, total: number) => `Mostrando ${shown} de ${total} expedientes`,
    more: 'Cargar más',
    badRange: 'La fecha de inicio es posterior a la fecha final',
    age: (years: number) => `Edad ${years}`,
    incident: 'Número de incidente',
    open: 'Abrir expediente',
    sorts: {
      'date-desc': 'Fecha, más reciente primero',
      'date-asc': 'Fecha, más antigua primero',
      'name-asc': 'Nombre del paciente, A a Z',
      'name-desc': 'Nombre del paciente, Z a A',
    },
  },
} as const

const NO_FILTERS: Filters = { query: '', from: '', to: '', sort: 'date-desc' }

interface Props {
  language: Language
  onOpen: (chartId: number) => void
  // reports 401 so the whole app can return to the sign-in page
  checkSignedIn: (response: Response) => Response
}

export function ChartBrowser({ language, onOpen, checkSignedIn }: Props) {
  const t = text[language]
  const [rows, setRows] = useState<ChartRow[] | null>(null)
  const [total, setTotal] = useState(0)
  const [failed, setFailed] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [busy, setBusy] = useState(true) // a request is on its way
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  // what the server is asked for: the typed text waits for a pause in typing
  const [applied, setApplied] = useState<Filters>(NO_FILTERS)
  const request = useRef<AbortController | null>(null)
  // nature of call codes (bp_check) shown by their titles (B/P Check)
  const [natures, setNatures] = useState<Nature[]>([])
  useEffect(() => {
    let cancelled = false
    api.natures().then((list) => { if (!cancelled) setNatures(list) }, () => { /* the code is shown instead */ })
    return () => { cancelled = true }
  }, [])
  const natureName = (code: string) => {
    const nature = natures.find((n) => n.code === code)
    return nature ? (language === 'es' ? nature.label_es : nature.label_en) : code
  }

  useEffect(() => {
    const timer = setTimeout(() => setApplied(filters), filters.query === applied.query ? 0 : 300)
    return () => clearTimeout(timer)
  }, [filters, applied.query])

  const badRange = applied.from !== '' && applied.to !== '' && applied.from > applied.to

  // one page from the server; offset 0 replaces the list, later offsets add to it
  async function fetchPage(offset: number): Promise<void> {
    request.current?.abort() // a newer search makes the older answer irrelevant
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    try {
      const response = checkSignedIn(await fetch(searchUrl(applied, offset), { signal: controller.signal }))
      if (!response.ok) throw new Error('failed')
      const data: unknown = await response.json()
      if (controller.signal.aborted) return
      if (!isChartPage(data)) throw new Error('invalid')
      setRows((current) => (offset === 0 || !current ? data.items : [...current, ...data.items]))
      setTotal(data.total)
      setFailed(false)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (!controller.signal.aborted) {
        setLoadingMore(false)
        setBusy(false)
      }
    }
  }

  useEffect(() => {
    if (badRange) return
    // eslint-disable-next-line react-hooks/exhaustive-deps
    void fetchPage(0)
    return () => request.current?.abort()
  }, [applied, badRange, checkSignedIn]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (change: Partial<Filters>) => setFilters((current) => ({ ...current, ...change }))
  const isFiltered = filters.query !== '' || filters.from !== '' || filters.to !== ''
  const locale = language === 'es' ? 'es' : 'en-US'

  const GRID = { xs: '1fr', md: 'minmax(0, 2.2fr) minmax(0, 2fr) minmax(0, 1.2fr) minmax(0, 1.6fr)' }
  const summary = rows !== null && rows.length > 0 ? t.count(rows.length, total) : ''

  return (
    <Box component="section" aria-label={t.heading}>
      <PageHeader title={t.heading} subtitle={t.subtitle} />

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, mb: 3, display: 'grid', gap: 2 }}>
        <TextField
          type="search"
          label={t.search}
          value={filters.query}
          onChange={(e) => set({ query: e.target.value })}
          fullWidth
        />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: '1fr 1fr 1.4fr auto' }, alignItems: 'center' }}>
          <DateField label={t.from} value={filters.from} max={filters.to} onChange={(from) => set({ from })} />
          <DateField label={t.to} value={filters.to} min={filters.from} onChange={(to) => set({ to })} />
          <TextField
            select
            label={t.sort}
            value={filters.sort}
            onChange={(e) => set({ sort: e.target.value as SortKey })}
            slotProps={{ select: { native: true } }}
            sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
          >
            {(Object.keys(t.sorts) as SortKey[]).map((key) => (
              <option key={key} value={key}>{t.sorts[key]}</option>
            ))}
          </TextField>
          <Button
            onClick={() => setFilters((current) => ({ ...NO_FILTERS, sort: current.sort }))}
            disabled={!isFiltered}
            sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, justifySelf: { xs: 'start', md: 'auto' } }}
          >
            {t.clear}
          </Button>
        </Box>
      </Paper>

      {badRange && <Alert severity="warning" sx={{ mb: 2 }}>{t.badRange}</Alert>}
      {failed && !badRange && <Alert severity="error" sx={{ mb: 2 }}>{t.failed}</Alert>}

      {!badRange && (
        <Box aria-busy={busy}>
          <Box sx={{ minHeight: 28, mb: 1, display: 'flex', alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary" role="status">
              {rows === null ? (failed ? '' : t.loading) : summary}
            </Typography>
          </Box>
          <LinearProgress sx={{ height: 2, mb: 1, visibility: busy ? 'visible' : 'hidden' }} aria-hidden />

          {rows !== null && rows.length === 0 && (
            <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
              <Typography color="text.secondary" role="status">{isFiltered ? t.none : t.empty}</Typography>
            </Paper>
          )}

          {rows !== null && rows.length > 0 && (
            <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
              <Box
                aria-hidden
                sx={{
                  display: { xs: 'none', md: 'grid' }, gridTemplateColumns: GRID, gap: 2, px: 2, py: 1,
                  bgcolor: 'action.hover', color: 'text.secondary',
                }}
              >
                <Typography variant="overline" sx={{ fontWeight: 700 }}>{t.patient}</Typography>
                <Typography variant="overline" sx={{ fontWeight: 700 }}>{t.nature}</Typography>
                <Typography variant="overline" sx={{ fontWeight: 700 }}>{t.date}</Typography>
                <Typography variant="overline" sx={{ fontWeight: 700, textAlign: 'right' }}>{t.incident}</Typography>
              </Box>
              {rows.map((row, index) => {
                const age = ageOf(row)
                const name = (row.patient_name ?? '').trim()
                return (
                  <Box key={row.chart_id}>
                    <Divider sx={{ display: index === 0 ? { xs: 'none', md: 'block' } : 'block' }} />
                    <CardActionArea
                      onClick={() => onOpen(row.chart_id)}
                      aria-label={`${t.open} ${row.incident_number ?? row.chart_id}`}
                      sx={{ display: 'grid', gridTemplateColumns: GRID, gap: { xs: 0.5, md: 2 }, px: 2, py: 1.5, alignItems: 'center' }}
                    >
                      <Box>
                        <Typography sx={{ fontWeight: 700, color: name ? undefined : 'text.secondary' }}>
                          {name || t.unnamed}
                        </Typography>
                        {age !== null && <Typography variant="body2" color="text.secondary">{t.age(age)}</Typography>}
                      </Box>
                      <Box><Chip size="small" variant="outlined" label={natureName(row.nature_of_call)} /></Box>
                      <Typography variant="body2" color="text.secondary">
                        {new Date(row.encounter_date).toLocaleDateString(locale, { dateStyle: 'medium' })}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ textAlign: { md: 'right' }, overflowWrap: 'anywhere' }}>
                        {row.incident_number ?? '—'}
                      </Typography>
                    </CardActionArea>
                  </Box>
                )
              })}
            </Paper>
          )}

          {rows !== null && rows.length < total && (
            <Box sx={{ textAlign: 'center', mt: 2 }}>
              <Button
                variant="outlined"
                disabled={loadingMore}
                onClick={() => { setLoadingMore(true); void fetchPage(rows.length) }}
              >
                {loadingMore ? t.loading : t.more}
              </Button>
            </Box>
          )}
        </Box>
      )}
    </Box>
  )
}
