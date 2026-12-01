// Author(s): Aidan Madonna, Isabel Sullivan
// Start date: 2026-11-05
// Last updated: 2026-11-30
// P5: MVP
// Purpose: entry point for the web app;
// renders the setup page for /setup links (issue #12), otherwise the App

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { SetupPage } from './account/SetupPage'
import ThemeBridge from './theme/ThemeBridge'

// The invite email links to /setup?token=...
const isSetup = window.location.pathname === '/setup'
const token = new URLSearchParams(window.location.search).get('token')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isSetup ? (
      <ThemeBridge>
        <SetupPage token={token} />
      </ThemeBridge>
    ) : (
      <App />
    )}
  </StrictMode>,
)