// Author(s): Aidan Madonna, Kaitlyn Clevidence
// Start date: 2026-11-05
// Last updated: 2026-12-06
// P4: Prototype 
// Purpose: main entry point for the web app; 
// handles the UI and fetches data from the API

import { lazy, Suspense, useEffect, useState } from 'react'
import { Alert, Box, CircularProgress } from '@mui/material'
import { ChartDetailDialog } from './chartForm/ChartDetailDialog'
import { ChartFormPage } from './chartForm/ChartFormPage'
import { ChartBrowser } from './ChartBrowser'
import { PageHeader } from './layout/PageHeader'
import { PAGE_PADDING, PAGE_WIDTH } from './layout/pageWidth'
import { fetchSession, login, logout, type Session } from './auth/api'
import { clearLocalData } from './auth/localData'
import { dropDraftOfOtherUser } from './chartForm/draft'
import { onUnauthorized, reportUnauthorized } from './auth/unauthorized'
import LoginPage from './LoginPage'
import ThemeBridge from './theme/ThemeBridge'
import { useThemePreference, type ThemePreference } from './theme/useThemePreference'
import { NavBar } from './NavBar'
import { useAppMenus } from './AppMenus'
import { inviteCopy } from './account/copy'
import { copy as insightsCopy } from './insights/copy'
import { copy as auditCopy } from './audit/copy'
import { copy as settingsCopy } from './settings/copy'
import './App.css'

const InvitePage = lazy(() =>
  import('./account/InvitePage').then((module) => ({ default: module.InvitePage })),
)
// Loaded only when opened: the chart libraries are large
const DashboardPage = lazy(() => import('./insights/DashboardPage'))
const AuditPage = lazy(() => import('./audit/AuditPage'))
const AdminSettingsPage = lazy(() => import('./settings/AdminSettingsPage'))
const UserSettingsPage = lazy(() => import('./settings/UserSettingsPage'))

type Language = 'en' | 'es'
type View = 'lookup' | 'chart' | 'invite' | 'insights' | 'audit' | 'settings' | 'userSettings' | 'none'

const copy = {
  en: {
    charts: 'Charts',
    loading: 'Loading...',
    newChart: 'New Chart',
    noAccess: 'No Access',
  },
  es: {
    charts: 'Expedientes',
    loading: 'Cargando...',
    newChart: 'Nuevo expediente',
    noAccess: 'Todavía no hay páginas para su rol aquí.',
  },
} as const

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
  const text = copy[language]
  // Land on the first page this role may use
  const [view, setView] = useState<View>(() => {
    if (window.location.pathname === '/invite') {
      return session.permissions.includes('user.invite') ? 'invite' : 'none'
    }
    if (window.location.pathname === '/admin/settings') {
      return session.permissions.includes('user.manage') ? 'settings' : 'none'
    }
    if (window.location.pathname === '/settings') {
      return session.permissions.includes('settings.view') ? 'userSettings' : 'none'
    }
    const requestedView = new URLSearchParams(window.location.search).get('view')
    if (requestedView === 'chart' && session.permissions.includes('chart.create')) return 'chart'
    if (requestedView === 'lookup' && session.permissions.includes('chart.view')) return 'lookup'
    if (requestedView === 'insights' && session.permissions.includes('insights.view')) return 'insights'
    if (requestedView === 'audit' && session.permissions.includes('audit.view')) return 'audit'
    return session.permissions.includes('chart.create') ? 'chart'
      : session.permissions.includes('chart.view') ? 'lookup'
      : session.permissions.includes('insights.view') ? 'insights' : 'none'
  })
  const menus = useAppMenus({ session, language, onLogout, onSelectView: setView })
  const [openChartId, setOpenChartId] = useState<number | null>(null)
  const pageTitle = view === 'invite' ? inviteCopy[language].title
    : view === 'insights' ? insightsCopy[language].title
    : view === 'audit' ? auditCopy[language].title
    : view === 'settings' ? settingsCopy[language].title
    : view === 'userSettings' ? settingsCopy[language].userSettings.title
    : view === 'chart' ? text.newChart : view === 'none' ? 'Rescate de San Carlos' : text.charts

  useEffect(() => {
    document.documentElement.lang = language
    document.title = pageTitle
  }, [language, pageTitle])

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
          width: view === 'invite' ? PAGE_WIDTH.narrow
            : PAGE_WIDTH.standard,
          mx: 'auto',
          py: PAGE_PADDING,
        }}
      >
        {view === 'none' && <PageHeader title="Rescate de San Carlos" />}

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

        {view === 'audit' && (
          <Suspense
            fallback={
              <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '10rem' }}>
                <CircularProgress aria-label={text.loading} />
              </Box>
            }
          >
            <AuditPage language={language} checkSignedIn={checkSignedIn} />
          </Suspense>
        )}

        {view === 'settings' && (
          <Suspense
            fallback={
              <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '10rem' }}>
                <CircularProgress aria-label={text.loading} />
              </Box>
            }
          >
            <AdminSettingsPage
              language={language}
              onLanguageChange={onLanguageChange}
              theme={theme}
              onThemeChange={onThemeChange}
            />
          </Suspense>
        )}

        {view === 'userSettings' && (
          <Suspense
            fallback={
              <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '10rem' }}>
                <CircularProgress aria-label={text.loading} />
              </Box>
            }
          >
            <UserSettingsPage
              language={language}
              onLanguageChange={onLanguageChange}
              theme={theme}
              onThemeChange={onThemeChange}
            />
          </Suspense>
        )}

        {view === 'chart' && <ChartFormPage language={language} role={session.user.role} userId={session.user.user_id} title={text.newChart} canSearchPatients={session.permissions.includes('patient.search')} />}

        {view === 'none' && <Alert severity="info">{text.noAccess}</Alert>}

        {view === 'lookup' && (
          <ChartBrowser language={language} onOpen={setOpenChartId} checkSignedIn={checkSignedIn} />
        )}
      </Box>
      </div>
    </ThemeBridge>
  )
}

// The language saved on the account (language_preferred); English if it is missing or unknown.
function preferredLanguage(session: Session): Language {
  return session.user.language_preferred === 'es' ? 'es' : 'en'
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
    fetchSession().then((found) => {
      if (cancelled) return
      // A returning visit starts in the language the user saved, not English
      if (found) setLanguage(preferredLanguage(found))
      setSession(found)
    })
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
      // Land on the default page (New Chart), not a ?view= left in the address bar.
      // The /invite page is kept so an admin who opened it signed out still gets it.
      if (window.location.pathname !== '/invite') window.history.replaceState(null, '', '/')
      setSessionEnded(false)
      // Signing in switches to the language saved on the account
      setLanguage(preferredLanguage(result.session))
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
