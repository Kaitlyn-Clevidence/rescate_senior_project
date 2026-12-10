import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Box } from '@mui/material'
import type { Permission, Session } from './auth/api'

type Language = 'en' | 'es'
type MenuState = 'closed' | 'open' | 'closing'
type AppView = 'chart' | 'lookup' | 'insights' | 'audit'

interface AppMenusProps {
  session: Session | null
  language: Language
  onLogout: () => void | Promise<void>
  onSelectView?: (view: AppView) => void
}

const copy = {
  en: {
    openNavigation: 'Open navigation menu',
    openAccount: 'Open account menu',
    newChart: 'New Chart',
    viewCharts: 'View Charts',
    insights: 'Insights',
    audit: 'Audit log',
    settings: 'Settings',
    invite: 'Invite people',
    logout: 'Logout',
    unavailable: 'This page or action has not been implemented yet.',
  },
  es: {
    openNavigation: 'Abrir menú de navegación',
    openAccount: 'Abrir menú de cuenta',
    newChart: 'Nuevo expediente',
    viewCharts: 'Ver expedientes',
    insights: 'Estadísticas',
    audit: 'Registro de auditoría',
    settings: 'Configuración',
    invite: 'Invitar personas',
    logout: 'Cerrar sesión',
    unavailable: 'Esta página o acción todavía no está disponible.',
  },
} as const

export function useAppMenus({ session, language, onLogout, onSelectView }: AppMenusProps) {
  const [navigationMenuState, setNavigationMenuState] = useState<MenuState>('closed')
  const [accountMenuState, setAccountMenuState] = useState<MenuState>('closed')
  const navigationRef = useRef<HTMLDivElement | null>(null)
  const accountRef = useRef<HTMLDivElement | null>(null)
  const text = copy[language]
  const can = (permission: Permission) => session?.permissions.includes(permission) ?? false
  //????const settingsHref = window.location.pathname === '/invite' ? '/#preferences' : '#preferences'
  // Admins get their own settings followed by account management; everyone else keeps the
  // language and theme controls in the top bar (a User settings page will replace this later)
  const settingsTarget = can('user.manage') ? '/admin/settings' : '/settings'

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

  const viewLabel = (view: AppView) =>
    view === 'chart' ? text.newChart : view === 'lookup' ? text.viewCharts : view === 'audit' ? text.audit : text.insights

  const selectView = (view: AppView) => {
    if (onSelectView) {
      return (
        <button type="button" className="dropdown-link" onClick={() => {
          window.history.replaceState(null, '', `/?view=${view}`)
          onSelectView(view)
          setNavigationMenuState('closing')
        }}>
          {viewLabel(view)}
        </button>
      )
    }

    return (
      <a className="dropdown-link" href={`/?view=${view}`} onClick={() => setNavigationMenuState('closing')}>
        {viewLabel(view)}
      </a>
    )
  }

  const navigation: ReactNode = session ? (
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
          {can('chart.create') && selectView('chart')}
          {can('chart.view') && selectView('lookup')}
          {can('insights.view') && selectView('insights')}
          {can('audit.view') && selectView('audit')}
          {can('user.invite') && (
            <a className="dropdown-link" href="/invite" onClick={() => setNavigationMenuState('closing')}>
              {text.invite}
            </a>
          )}
          <a className="dropdown-link" href={settingsTarget} onClick={() => setNavigationMenuState('closing')}>
            {text.settings}
          </a>
        </Box>
      )}
    </div>
  ) : null

  const account: ReactNode = session ? (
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
          <a className="dropdown-link" href={settingsTarget} onClick={() => setAccountMenuState('closing')}>
            {text.settings}
          </a>
          <button type="button" className="dropdown-link" onClick={() => void onLogout()}>
            {text.logout}
          </button>
        </Box>
      )}
    </div>
  ) : null

  return { navigation, account }
}
