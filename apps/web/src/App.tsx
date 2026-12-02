// Author(s): Aidan Madonna, Kaitlyn Clevidence
// Start date: 2026-11-05
// Last updated: 2026-11-28
// P4: Prototype 
// Purpose: main entry point for the web app; 
// handles the UI and fetches data from the API

import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, CardActionArea, CircularProgress, Paper, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { ChartDetailDialog } from './chartForm/ChartDetailDialog'
import { ChartFormPage } from './chartForm/ChartFormPage'
import { fetchSession, login, logout, type Permission, type Session } from './auth/api'
import { CHART_CACHE_KEY, clearLocalData } from './auth/localData'
import { dropDraftOfOtherUser } from './chartForm/draft'
import { onUnauthorized, reportUnauthorized } from './auth/unauthorized'
import LoginPage from './LoginPage'
import ThemeBridge from './theme/ThemeBridge'
import './App.css'

type Record_ = Record<string, unknown>
type Language = 'en' | 'es'
type Lookup = 'patients' | 'charts'
type Theme = 'system' | 'light' | 'dark'
type MenuState = 'closed' | 'open' | 'closing'
type View = 'lookup' | 'chart' | 'none'

const THEME_KEY = 'rescate:theme'

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}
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
    english: 'English',
    spanish: 'Español',
    preferences: 'Language and theme settings',
    themeLabel: 'Theme',
    themeSystem: 'Auto',
    themeLight: 'Light',
    themeDark: 'Dark',
    lookupBy: 'Look up by',
    patientNumber: 'Patient number',
    chartNumber: 'Chart number',
    invalidId: 'Enter a whole number of 1 or more',
    notFound: 'No record found with that number',
    chartsHeading: 'Charts',
    noCharts: 'This patient has no charts yet.',
    openNavigation: 'Open navigation menu',
    openAccount: 'Open account menu',
    newChart: 'New Chart',
    viewCharts: 'View Charts',
    insights: 'Insights',
    settings: 'Settings',
    invite: 'Invite people',
    noAccess: 'There are no pages for your role here yet.',
    logout: 'Logout',
    unavailable: 'This page or action has not been implemented yet.',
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
    english: 'English',
    spanish: 'Español',
    preferences: 'Configuración de idioma y tema',
    themeLabel: 'Tema',
    themeSystem: 'Auto',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    lookupBy: 'Buscar por',
    patientNumber: 'Número de paciente',
    chartNumber: 'Número de expediente',
    invalidId: 'Ingrese un número entero de 1 o más',
    notFound: 'No se encontró ningún registro con ese número',
    chartsHeading: 'Expedientes',
    noCharts: 'Este paciente aún no tiene expedientes.',
    openNavigation: 'Abrir menú de navegación',
    openAccount: 'Abrir menú de cuenta',
    newChart: 'Nuevo expediente',
    viewCharts: 'Ver expedientes',
    insights: 'Estadísticas',
    settings: 'Configuración',
    invite: 'Invitar personas',
    noAccess: 'Todavía no hay páginas para su rol aquí.',
    logout: 'Cerrar sesión',
    unavailable: 'Esta página o acción todavía no está disponible.',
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
  onLogout: () => void
}

export function AppContent({ session, language, onLanguageChange, onLogout }: AppContentProps) {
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
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [navigationMenuState, setNavigationMenuState] = useState<MenuState>('closed')
  const [accountMenuState, setAccountMenuState] = useState<MenuState>('closed')
  const navigationRef = useRef<HTMLDivElement | null>(null)
  const accountRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const closeMenus = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return
      if (!navigationRef.current?.contains(event.target)) {
        setNavigationMenuState((state) => state === 'closed' ? state : 'closing')
      }
      if (!accountRef.current?.contains(event.target)) {
        setAccountMenuState((state) => state === 'closed' ? state : 'closing')
      }
    }
    const closeMenusOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNavigationMenuState((state) => state === 'closed' ? state : 'closing')
        setAccountMenuState((state) => state === 'closed' ? state : 'closing')
      }
    }

    document.addEventListener('pointerdown', closeMenus)
    document.addEventListener('keydown', closeMenusOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenus)
      document.removeEventListener('keydown', closeMenusOnEscape)
    }
  }, [])
  const can = (permission: Permission) => session.permissions.includes(permission)
  // Land on the first page this role may use
  const [view, setView] = useState<View>(
    session.permissions.includes('chart.create') ? 'chart'
      : session.permissions.includes('chart.view') ? 'lookup' : 'none',
  )
  const [openChartId, setOpenChartId] = useState<number | null>(null)
  const pageTitle = view === 'chart' ? text.newChart : view === 'none' ? 'Rescate de San Carlos' : text.chart

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)

    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, theme)
    } catch {
      // storage unavailable (private browsing); the choice won't persist
    }
  }, [theme])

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
      <Box component="header" className="topbar" sx={{ bgcolor: 'action.selected', color: 'text.primary' }}>
        <div className="navigation-menu" ref={navigationRef}>
          <button
            type="button"
            className="menu-trigger"
            aria-label={text.openNavigation}
            aria-expanded={navigationMenuState === 'open'}
            aria-controls="navigation-dropdown"
            onClick={() => {
              setNavigationMenuState((state) => state === 'open' ? 'closing' : 'open')
              setAccountMenuState((state) => state === 'closed' ? state : 'closing')
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          {navigationMenuState !== 'closed' && (
            <Box
              component="nav"
              id="navigation-dropdown"
              className="dropdown-menu"
              aria-label={text.openNavigation}
              aria-hidden={navigationMenuState === 'closing'}
              data-state={navigationMenuState}
              sx={{ bgcolor: 'background.paper', color: 'text.primary', borderColor: 'primary.main' }}
              onAnimationEnd={() =>
                setNavigationMenuState((state) => state === 'closing' ? 'closed' : state)
              }
            >
              {can('chart.create') && (
                <button type="button" className="dropdown-link" onClick={() => {
                  setView('chart')
                  setNavigationMenuState('closing')
                }}>
                  {text.newChart}
                </button>
              )}
              {can('chart.view') && (
                <button type="button" className="dropdown-link" onClick={() => {
                  setView('lookup')
                  setNavigationMenuState('closing')
                }}>
                  {text.viewCharts}
                </button>
              )}
              {/* TODO: Link to the insights page when the new web app adds that route. */}
              {can('insights.view') && (
                <button type="button" className="dropdown-link dropdown-placeholder" disabled title={text.unavailable}>
                  {text.insights}
                </button>
              )}
              {can('user.invite') && (
                <a className="dropdown-link" href="/invite" onClick={() => setNavigationMenuState('closing')}>
                  {text.invite}
                </a>
              )}
              <a className="dropdown-link" href="#preferences" onClick={() => setNavigationMenuState('closing')}>
                {text.settings}
              </a>
            </Box>
          )}
        </div>
        <span className="brand-mark" aria-hidden="true">R</span>
        <span className="brand-name">Rescate de San Carlos</span>
        <div className="topbar-spacer" />
        <Stack
          component="nav"
          id="preferences"
          className="topbar-preferences"
          aria-label={text.preferences}
          direction="row"
          sx={{ alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}
        >
          <Stack direction="row" sx={{ alignItems: 'center' }}>
            <Typography variant="body2" aria-hidden="true" sx={{ fontWeight: 700 }}>EN</Typography>
            <Switch
              checked={language === 'es'}
              onChange={() => onLanguageChange(language === 'en' ? 'es' : 'en')}
              slotProps={{
                input: {
                  'aria-label': `${text.english} / ${text.spanish}`,
                  'aria-checked': language === 'es',
                },
              }}
            />
            <Typography variant="body2" aria-hidden="true" sx={{ fontWeight: 700 }}>ES</Typography>
          </Stack>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={theme}
            onChange={(_, next: Theme | null) => next && setTheme(next)}
            aria-label={text.themeLabel}
          >
            {(['system', 'light', 'dark'] as const).map((option) => (
              <ToggleButton key={option} value={option} sx={{ minHeight: 36, px: 1.5 }}>
                {option === 'system' ? text.themeSystem : option === 'light' ? text.themeLight : text.themeDark}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>
        <div className="account-menu" ref={accountRef}>
          <button
            type="button"
            className="account-trigger"
            aria-label={text.openAccount}
            aria-expanded={accountMenuState === 'open'}
            aria-controls="account-dropdown"
            onClick={() => {
              setAccountMenuState((state) => state === 'open' ? 'closing' : 'open')
              setNavigationMenuState((state) => state === 'closed' ? state : 'closing')
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21v-2a8 8 0 0 1 16 0v2z" />
            </svg>
          </button>
          {accountMenuState !== 'closed' && (
            <Box
              id="account-dropdown"
              className="dropdown-menu account-dropdown"
              aria-hidden={accountMenuState === 'closing'}
              data-state={accountMenuState}
              sx={{ bgcolor: 'background.paper', color: 'text.primary', borderColor: 'primary.main' }}
              onAnimationEnd={() =>
                setAccountMenuState((state) => state === 'closing' ? 'closed' : state)
              }
            >
              <span className="dropdown-user-name">{session.user.name ?? session.user.email}</span>
              <a className="dropdown-link" href="#preferences" onClick={() => setAccountMenuState('closing')}>
                {text.settings}
              </a>
              <button type="button" className="dropdown-link" onClick={onLogout}>
                {text.logout}
              </button>
            </Box>
          )}
        </div>
      </Box>
      <Box
        component="main"
        sx={{ width: 'min(100% - 2rem, 920px)', mx: 'auto', py: { xs: 3, sm: 'clamp(1.5rem, 8vw, 5rem)' } }}
      >
        <Box component="header" sx={{ mb: 4 }}>
          <Typography variant="overline" component="p" color="primary" sx={{ fontWeight: 700, letterSpacing: '0.12em', m: 0, mb: 1 }}>
            Rescate de San Carlos
          </Typography>
          <Typography variant="h2" component="h1" sx={{ fontWeight: 800, fontSize: 'clamp(2.5rem, 7vw, 4.5rem)', lineHeight: 1 }}>
            {view === 'chart' ? text.newChart : view === 'none' ? 'Rescate de San Carlos' : text.chart}
          </Typography>
        </Box>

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
  // undefined: still asking the server. null: nobody is signed in.
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [sessionEnded, setSessionEnded] = useState(false)

  // The saved theme applies on the sign-in page too, not only after signing in
  useEffect(() => {
    const saved = readTheme()
    if (saved !== 'system') document.documentElement.setAttribute('data-theme', saved)
  }, [])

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
          onLanguageChange={() => setLanguage(language === 'en' ? 'es' : 'en')}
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
      onLogout={handleLogout}
    />
  )
}
