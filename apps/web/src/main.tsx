// Author(s): Aidan Madonna, Isabel Sullivan, Sophia Koshy
// Start date: 2026-11-05
// Last updated: 2026-11-30
// P5: MVP
// Purpose: entry point for the web app;
// renders /setup directly and uses the authenticated app shell for other pages

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { SetupPage } from './account/SetupPage'
import ThemeBridge from './theme/ThemeBridge'
import AdminSettingsPage from './settings/AdminSettingsPage.tsx'

// The invite email links to /setup?token=...
const path = window.location.pathname
const token = new URLSearchParams(window.location.search).get('token')

function pageFor(path: string) {
  if (path === '/setup') return <ThemeBridge><SetupPage token={token} /></ThemeBridge>
  if (path === '/admin/settings') return <ThemeBridge><AdminSettingsPage /></ThemeBridge>
  if (path === '/change-password') return <ThemeBridge><div /></ThemeBridge>  
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {pageFor(path)}
  </StrictMode>,
)