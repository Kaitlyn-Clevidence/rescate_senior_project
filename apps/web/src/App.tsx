// Author(s): Aidan Madonna, Kaitlyn Clevidence
// Start date: 2026-11-05
// Last updated: 2026-11-28
// P4: Prototype 
// Purpose: main entry point for the web app; 
// handles the UI and fetches data from the API

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, CardActionArea, CircularProgress, Paper, Stack, TextField, Typography } from '@mui/material'
import { ChartDetailDialog } from './chartForm/ChartDetailDialog'
import { ChartFormPage } from './chartForm/ChartFormPage'
import { fetchSession, login, logout, type Session } from './auth/api'
import { CHART_CACHE_KEY, clearLocalData } from './auth/localData'
import { dropDraftOfOtherUser } from './chartForm/draft'
import { onUnauthorized, reportUnauthorized } from './auth/unauthorized'
import LoginPage from './LoginPage'
import ThemeBridge from './theme/ThemeBridge'
import { useThemePreference, type ThemePreference } from './theme/useThemePreference'
import { NavBar } from './NavBar'
import { useAppMenus } from './AppMenus'
import { inviteCopy } from './account/copy'
import { copy as insightsCopy } from './insights/copy'
import './App.css'

const InvitePage = lazy(() =>
  import('./account/InvitePage').then((module) => ({ default: module.InvitePage })),
)
// Loaded only when opened: the chart libraries are large
const DashboardPage = lazy(() => import('./insights/DashboardPage'))

type Record_ = Record<string, unknown>
type Language = 'en' | 'es'
type Lookup = 'patients' | 'charts'
type View = 'lookup' | 'chart' | 'invite' | 'insights' | 'none'

type CachedChart = {
  patient: Record_
  charts: Record_[]
  lookup: Lookup
  id: string
  savedAt: number
}

const CHART_CACHE_TTL = 30 * 60 * 1000

const copy = {
  en: {
    chart: 'Patient Chart',
    loading: 'Loading...',
    seeChart: 'See Patient Chart',
    empty: 'Patient details will appear here.',
    invalidResponse: 'The patient response was invalid',
    unableToLoad: 'Unable to load the patient chart',
    restored: 'Showing the saved chart while you reconnect.',
    saved: 'Chart saved on this device. It will be discarded after 30 minutes away.',
    lookupBy: 'Look up by',
    patientNumber: 'Patient number',
    chartNumber: 'Chart number',
    invalidId: 'Enter a whole number of 1 or more',
    notFound: 'No record found with that number',
    chartsHeading: 'Charts',
    noCharts: 'This patient has no charts yet.',
    newChart: 'New Chart',
    noAccess: 'There are no pages for your role here yet.',
    openHint: 'Click a chart to see all of its details.',
    seeDetails: 'See details',
    openChart: 'Open chart',
  },
  es: {
    chart: 'Expediente del paciente',
    loading: 'Cargando...',
    seeChart: 'Ver expediente del paciente',
    empty: 'Los datos del paciente aparecerán aquí.',
    invalidResponse: 'La respuesta del paciente no es válida',
    unableToLoad: 'No se pudo cargar el expediente del paciente',
    restored: 'Se muestra el expediente guardado mientras se reconecta.',
    saved: 'Expediente guardado en este dispositivo. Se eliminará después de 30 minutos de ausencia.',
    lookupBy: 'Buscar por',
    patientNumber: 'Número de paciente',
    chartNumber: 'Número de expediente',
    invalidId: 'Ingrese un número entero de 1 o más',
    notFound: 'No se encontró ningún registro con ese número',
    chartsHeading: 'Expedientes',
    noCharts: 'Este paciente aún no tiene expedientes.',
    newChart: 'Nuevo expediente',
    noAccess: 'Todavía no hay páginas para su rol aquí.',
    openHint: 'Haga clic en un expediente para ver todos sus detalles.',
    seeDetails: 'Ver detalles',
    openChart: 'Abrir expediente',
  },
} as const

// fields that are a calendar date only (no time of day)
const DATE_ONLY_FIELDS = new Set(['encounter_date', 'birth_date'])
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function formatValue(field: string, value: unknown, language: Language): string {
  if (value === null || value === undefined) {
    return '—'
  }

  // dates arrive from the API as ISO text; show them in a readable form
  if (typeof value === 'string' && ISO_DATE_TIME.test(value)) {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) {
      const locale = language === 'es' ? 'es' : 'en-US'
      return DATE_ONLY_FIELDS.has(field)
        ? date.toLocaleDateString(locale, { dateStyle: 'long' })
        : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
    }
  }

  if (typeof value === 'object') {
    return JSON.stringify(value)
  }

  return String(value)
}

function readCachedChart(): CachedChart | null {
  try {
    const stored = localStorage.getItem(CHART_CACHE_KEY)
    if (!stored) return null

    const cached: unknown = JSON.parse(stored)
    if (
      !cached ||
      typeof cached !== 'object' ||
      !('patient' in cached) ||
      !('savedAt' in cached) ||
      typeof cached.savedAt !== 'number' ||
      typeof cached.patient !== 'object' ||
      cached.patient === null ||
      Array.isArray(cached.patient) ||
      Date.now() - cached.savedAt >= CHART_CACHE_TTL ||
      !('charts' in cached) ||
      !Array.isArray(cached.charts) ||
      !('lookup' in cached) || !('id' in cached) ||
      (cached.lookup !== 'patients' && cached.lookup !== 'charts') ||
      typeof cached.id !== 'string' 
    ) {
      localStorage.removeItem(CHART_CACHE_KEY)
      return null
    }

    return cached as CachedChart
  } catch {
    localStorage.removeItem(CHART_CACHE_KEY)
    return null
  }
}

function saveCachedChart(
  patient: Record_,
  charts: Record_[],
  lookup: Lookup,
  id: string,
): CachedChart | null {
  const cached = { patient, charts, lookup, id, savedAt: Date.now() }
  try {
    localStorage.setItem(CHART_CACHE_KEY, JSON.stringify(cached))
    return cached
  } catch {
    return null
  }
}

function discardCachedChart() {
  try {
    localStorage.removeItem(CHART_CACHE_KEY)
  } catch {
    // Storage may be unavailable in private browsing contexts.
  }
}

// A 401 means the session ended (or never existed): tell the app once, in one place
function checkSignedIn(response: Response): Response {
  if (response.status === 401) reportUnauthorized()
  return response
}

interface AppContentProps {
  session: Session
  language: Language
  onLanguageChange: (language: Language) => void
  theme: ThemePreference
  onThemeChange: (theme: ThemePreference) => void
  onLogout: () => void
}

export function AppContent({ session, language, onLanguageChange, theme, onThemeChange, onLogout }: AppContentProps) {
  const [initialCache] = useState<CachedChart | null>(readCachedChart)
  const [patient, setPatient] = useState<Record_ | null>(
    initialCache?.patient ?? null,
  )
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isRestored, setIsRestored] = useState(Boolean(initialCache))
  const [isCached, setIsCached] = useState(Boolean(initialCache))
  const cacheTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [lookup, setLookup] = useState<Lookup>(initialCache?.lookup ?? 'patients')
  const [idInput, setIdInput] = useState(initialCache?.id ?? '1')
  const [charts, setCharts] = useState<Record_[]>(initialCache?.charts ?? [])
  const [shownLookup, setShownLookup] = useState<Lookup | null>(
    initialCache?.lookup ?? null,
  )
  const text = copy[language]
  // Land on the first page this role may use
  const [view, setView] = useState<View>(() => {
    if (window.location.pathname === '/invite') {
      return session.permissions.includes('user.invite') ? 'invite' : 'none'
    }
    const requestedView = new URLSearchParams(window.location.search).get('view')
    if (requestedView === 'chart' && session.permissions.includes('chart.create')) return 'chart'
    if (requestedView === 'lookup' && session.permissions.includes('chart.view')) return 'lookup'
    if (requestedView === 'insights' && session.permissions.includes('insights.view')) return 'insights'
    return session.permissions.includes('chart.create') ? 'chart'
      : session.permissions.includes('chart.view') ? 'lookup'
      : session.permissions.includes('insights.view') ? 'insights' : 'none'
  })
  const menus = useAppMenus({ session, language, onLogout, onSelectView: setView })
  const [openChartId, setOpenChartId] = useState<number | null>(null)
  const pageTitle = view === 'invite' ? inviteCopy[language].title
    : view === 'insights' ? insightsCopy[language].title
    : view === 'chart' ? text.newChart : view === 'none' ? 'Rescate de San Carlos' : text.chart

  useEffect(() => {
    document.documentElement.lang = language
    document.title = pageTitle
  }, [language, pageTitle])

  const scheduleCacheExpiry = useCallback((savedAt: number) => {
    if (cacheTimer.current) clearTimeout(cacheTimer.current)

    const remaining = CHART_CACHE_TTL - (Date.now() - savedAt)
    if (remaining <= 0) {
      discardCachedChart()
      return
    }

    cacheTimer.current = setTimeout(() => {
      discardCachedChart()
      setIsCached(false)
    }, remaining)
  }, [])

  useEffect(() => {
    if (initialCache) scheduleCacheExpiry(initialCache.savedAt)

    return () => {
      if (cacheTimer.current) clearTimeout(cacheTimer.current)
    }
  }, [initialCache, scheduleCacheExpiry])

    async function loadRecord(event: React.FormEvent) {
    event.preventDefault()           // stops the form from reloading the page
    const id = idInput.trim()

    if (!/^[1-9]\d*$/.test(id)) {
      setError(text.invalidId)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      let next: Record_
      let nextCharts: Record_[] = []

      if (lookup === 'patients') {
        const [patientRes, chartsRes] = await Promise.all([
          fetch(`/api/patients/${id}`).then(checkSignedIn),
          fetch(`/api/patients/${id}/charts`).then(checkSignedIn),
        ])
        if (patientRes.status === 404) throw new Error(text.notFound)
        if (!patientRes.ok) throw new Error(`Request failed (${patientRes.status})`)
        if (!chartsRes.ok) throw new Error(`Request failed (${chartsRes.status})`)

        const patientData: unknown = await patientRes.json()
        const chartsData: unknown = await chartsRes.json()

        if (
          !patientData ||
          typeof patientData !== 'object' ||
          Array.isArray(patientData) ||
          !Array.isArray(chartsData)
        ) {
          throw new Error(text.invalidResponse)
        }

        next = patientData as Record_
        nextCharts = chartsData as Record_[]
      } else {
        const response = checkSignedIn(await fetch(`/api/charts/${id}`))

        if (response.status === 404) throw new Error(text.notFound)
        if (!response.ok) throw new Error(`Request failed (${response.status})`)

        const data: unknown = await response.json()

        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new Error(text.invalidResponse)
        }

        next = data as Record_
      }

      setPatient(next)
      setCharts(nextCharts)
      setShownLookup(lookup)
      setIsRestored(false)
      const cached = saveCachedChart(next, nextCharts, lookup, id)
      setIsCached(Boolean(cached))
      if (cached) scheduleCacheExpiry(cached.savedAt)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : text.unableToLoad)
    } finally {
      setIsLoading(false)
    }
  }

  const showRecord = (data: Record_) => (
    <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: 2, m: 0 }}>
      {Object.entries(data).map(([field, value]) => (
        <Box key={field}>
          <Typography component="dt" variant="overline" color="text.secondary" sx={{ fontWeight: 700, lineHeight: 1.5, display: 'block' }}>
            {field.replaceAll('_', ' ')}
          </Typography>
          <Typography component="dd" sx={{ m: 0, mt: 0.25, overflowWrap: 'anywhere' }}>
            {formatValue(field, value, language)}
          </Typography>
        </Box>
      ))}
    </Box>
  )

  return (
    <ThemeBridge>
      <div className="app-shell">
      <NavBar
        language={language}
        onLanguageChange={onLanguageChange}
        theme={theme}
        onThemeChange={onThemeChange}
        navigation={menus.navigation}
        account={menus.account}
      />
      <Box
        component="main"
        sx={{
          width: view === 'invite' ? 'min(100% - 2rem, 520px)'
            : view === 'insights' ? 'min(100% - 2rem, 1400px)' : 'min(100% - 2rem, 920px)',
          mx: 'auto',
          py: { xs: 3, sm: 'clamp(1.5rem, 8vw, 5rem)' },
        }}
      >
        {view !== 'invite' && view !== 'insights' && (
          <Box component="header" sx={{ mb: 4 }}>
            <Typography variant="overline" component="p" color="primary" sx={{ fontWeight: 700, letterSpacing: '0.12em', m: 0, mb: 1 }}>
              Rescate de San Carlos
            </Typography>
            <Typography variant="h2" component="h1" sx={{ fontWeight: 800, fontSize: 'clamp(2.5rem, 7vw, 4.5rem)', lineHeight: 1 }}>
              {view === 'chart' ? text.newChart : view === 'none' ? 'Rescate de San Carlos' : text.chart}
            </Typography>
          </Box>
        )}

        {/* <ToggleButtonGroup
          exclusive
          size="small"
          value={view}
          onChange={(_, next: View | null) => next && setView(next)}
          aria-label={language === 'es' ? 'Vista' : 'View'}
          sx={{ mb: 3 }}
        >
          <ToggleButton value="lookup">{language === 'es' ? 'Buscar' : 'Look up'}</ToggleButton>
          <ToggleButton value="chart">{language === 'es' ? 'Nuevo expediente' : 'New chart'}</ToggleButton>
        </ToggleButtonGroup> */}

        <ChartDetailDialog chartId={openChartId} language={language} onClose={() => setOpenChartId(null)} />

        {view === 'invite' && (
          <Suspense
            fallback={
              <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '10rem' }}>
                <CircularProgress aria-label={text.loading} />
              </Box>
            }
          >
            <InvitePage language={language} />
          </Suspense>
        )}

        {view === 'insights' && (
          <Suspense
            fallback={
              <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '10rem' }}>
                <CircularProgress aria-label={text.loading} />
              </Box>
            }
          >
            <DashboardPage language={language} />
          </Suspense>
        )}

        {view === 'chart' && <ChartFormPage language={language} role={session.user.role} userId={session.user.user_id} />}

        {view === 'none' && <Alert severity="info">{text.noAccess}</Alert>}

        {view === 'lookup' && (
          <>
            <Stack component="form" direction="row" onSubmit={loadRecord} sx={{ flexWrap: 'wrap', gap: 1.5, alignItems: 'flex-end' }}>
              <TextField
                select
                label={text.lookupBy}
                value={lookup}
                onChange={(e) => setLookup(e.target.value as Lookup)}
                slotProps={{ select: { native: true } }}
                sx={{ minWidth: 200 }}
              >
                <option value="patients">{text.patientNumber}</option>
                <option value="charts">{text.chartNumber}</option>
              </TextField>
              <TextField
                label="#"
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                sx={{ width: 120 }}
              />
              <Button type="submit" variant="contained" size="large" disabled={isLoading} sx={{ height: 56 }}>
                {isLoading ? text.loading : text.seeChart}
              </Button>
            </Stack>

            <Paper
              id="chart-results"
              component="section"
              variant="outlined"
              aria-busy={isLoading}
              aria-live="polite"
              aria-label={text.chart}
              sx={{ minHeight: '10rem', mt: 4, p: { xs: 2, sm: 3 } }}
            >
              {isRestored && (
                <Alert severity="info" variant="outlined" role="status" sx={{ mb: 2 }}>
                  {text.restored}
                </Alert>
              )}
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              {patient && showRecord(patient)}
              {patient && shownLookup === 'charts' && typeof patient.chart_id === 'number' && (
                <Button variant="outlined" sx={{ mt: 2 }} onClick={() => setOpenChartId(Number(patient.chart_id))}>
                  {text.seeDetails}
                </Button>
              )}
              {patient && shownLookup === 'patients' && (
                <>
                  <Typography variant="h5" component="h2" sx={{ mt: 4, mb: 1.5 }}>{text.chartsHeading}</Typography>
                  {charts.length === 0 && <Typography color="text.secondary">{text.noCharts}</Typography>}
                  {charts.length > 0 && <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{text.openHint}</Typography>}
                  <Stack spacing={2}>
                    {charts.map((chart) => (
                      <Paper variant="outlined" key={String(chart.chart_id)}>
                        <CardActionArea
                          onClick={() => setOpenChartId(Number(chart.chart_id))}
                          aria-label={`${text.openChart} ${String(chart.chart_id)}`}
                          sx={{ p: 2 }}
                        >
                          {showRecord(chart)}
                        </CardActionArea>
                      </Paper>
                    ))}
                  </Stack>
                </>
              )}
              {!patient && !error && !isLoading && <Typography color="text.secondary">{text.empty}</Typography>}
              {isCached && (
                <Typography variant="body2" color="text.secondary" role="status" sx={{ mt: 3 }}>
                  {text.saved}
                </Typography>
              )}
            </Paper>
          </>
        )}
      </Box>
      </div>
    </ThemeBridge>
  )
}

// Decides what to show: the sign-in page, a short check while the server is
// asked who is logged in, or the app. Keeps the language so both share it.
export default function App() {
  const [language, setLanguage] = useState<Language>('en')
  const { theme, setTheme } = useThemePreference()
  // undefined: still asking the server. null: nobody is signed in.
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [sessionEnded, setSessionEnded] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchSession().then((found) => { if (!cancelled) setSession(found) })
    return () => { cancelled = true }
  }, [])

  // An unfinished chart left on this device by someone else is removed, not offered
  const signedInUserId = session?.user.user_id
  useEffect(() => {
    if (signedInUserId !== undefined) dropDraftOfOtherUser(signedInUserId)
  }, [signedInUserId])

  // Any 401 from anywhere in the app: forget the user and what was cached for them
  useEffect(() => onUnauthorized(() => {
    clearLocalData()
    setSession(null)
    setSessionEnded(true)
  }), [])

  async function handleLogin(email: string, password: string) {
    const result = await login(email, password)
    if (result.ok) {
      setSessionEnded(false)
      setSession(result.session)
    }
    return result
  }

  async function handleLogout() {
    await logout()
    clearLocalData()
    setSessionEnded(false)
    setSession(null)
  }

  if (session === undefined) {
    return (
      <ThemeBridge>
        <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
          <CircularProgress aria-label={copy[language].loading} />
        </Box>
      </ThemeBridge>
    )
  }

  if (session === null) {
    return (
      <ThemeBridge>
        <LoginPage
          language={language}
          onLanguageChange={setLanguage}
          theme={theme}
          onThemeChange={setTheme}
          onLogin={handleLogin}
          sessionEnded={sessionEnded}
        />
      </ThemeBridge>
    )
  }

  // key: a different user starts with a clean page, never the last user's search
  return (
    <AppContent
      key={session.user.user_id}
      session={session}
      language={language}
      onLanguageChange={setLanguage}
      theme={theme}
      onThemeChange={setTheme}
      onLogout={handleLogout}
    />
  )
}
