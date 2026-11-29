// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: gives everything inside it the MUI theme and sets page-wide basics
// (background, text color, font) from that theme.

import { useMemo, type ReactNode } from 'react'
import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { createAppTheme } from './muiTheme'
import { useResolvedMode } from './useResolvedMode'

export default function ThemeBridge({ children }: { children: ReactNode }) {
  const mode = useResolvedMode()
  const theme = useMemo(() => createAppTheme(mode), [mode])
  return (
    <ThemeProvider theme={theme}>
      {/* the page background, text color and font come from the theme */}
      <CssBaseline />
      {children}
    </ThemeProvider>
  )
}
