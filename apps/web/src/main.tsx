// Author(s): Aidan Madonna, Isabel Sullivan, Sophia Koshy
// Start date: 2026-11-05
// Last updated: 2026-12-8
// P5: MVP
// Purpose: entry point for the web app;
// renders account setup and password reset pages directly; other pages (including /admin/settings and /settings)
// use the authenticated app shell, nav bar included

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { SetupPage } from './account/SetupPage'
import { PasswordResetPage } from './account/PasswordResetPage'
import ThemeBridge from './theme/ThemeBridge'

// The invite email links to /setup?token=...
const path = window.location.pathname
const token = new URLSearchParams(window.location.search).get('token')

function pageFor(path: string) {
  if (path === '/setup') return <ThemeBridge><SetupPage token={token} /></ThemeBridge>
  if (path === '/change-password') return <ThemeBridge><div /></ThemeBridge>
  if (path === '/forgot-password') return <ThemeBridge><PasswordResetPage request token={null} /></ThemeBridge>
  if (path === '/reset-password') return <ThemeBridge><PasswordResetPage request={false} token={token} /></ThemeBridge>
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {pageFor(path)}
  </StrictMode>,
)