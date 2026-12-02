// Author(s): Aidan Madonna, Isabel Sullivan
// Start date: 2026-11-05
// Last updated: 2026-11-30
// P5: MVP
// Purpose: entry point for the web app;
// renders the account pages for /setup and /invite (issue #12), otherwise the App

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { InvitePage } from './account/InvitePage'
import { SetupPage } from './account/SetupPage'
import {DashboardPage} from './insights/DashboardPage'
import ThemeBridge from './theme/ThemeBridge'

// The invite email links to /setup?token=...
const path = window.location.pathname
const token = new URLSearchParams(window.location.search).get('token')

function pageFor(path: string) {
  if (path === '/setup') return <ThemeBridge><SetupPage token={token} /></ThemeBridge>
  if (path === '/invite') return <ThemeBridge><InvitePage /></ThemeBridge>
  if (path === '/insights') return <ThemeBridge><DashboardPage /></ThemeBridge>
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {pageFor(path)}
  </StrictMode>,
)