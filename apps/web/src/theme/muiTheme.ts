// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: builds the MUI theme from the app's colors and font, once for light
// and once for dark. Touch targets are at least 44px (tablets, gloves)

import { createTheme, type Theme } from '@mui/material/styles'
import { fontFamily, roles } from './tokens'

const TOUCH = 44 

export function createAppTheme(mode: 'light' | 'dark'): Theme {
  const r = roles[mode]
  return createTheme({
    palette: {
      mode,
      primary: { main: r.primary, dark: r.primaryHover, contrastText: r.onPrimary },
      error: { main: r.danger },
      background: { default: r.bg, paper: r.surface },
      text: { primary: r.text, secondary: r.textMuted },
      divider: r.border,
    },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily,
      htmlFontSize: 16,
      fontSize: 16,
      button: { textTransform: 'none', fontWeight: 600 },
      h4: { fontWeight: 700 },
      h5: { fontWeight: 700 },
      h6: { fontWeight: 700 },
    },
    components: {
      MuiButton: {
        styleOverrides: { root: { minHeight: TOUCH } },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            minHeight: TOUCH,
            textTransform: 'none',
            borderColor: r.border,
            color: r.textMuted,
            '&.Mui-selected': {
              color: r.onPrimary,
              backgroundColor: r.primary,
              '&:hover': { backgroundColor: r.primaryHover },
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: { root: { backgroundColor: r.surface } },
      },
      MuiPaper: {
        styleOverrides: { root: { backgroundImage: 'none' } },
      },
      MuiCssBaseline: {
        styleOverrides: {
          html: { colorScheme: mode },
          body: { backgroundColor: r.bg, minWidth: 320, minHeight: '100vh', margin: 0 },
        },
      },
    },
  })
}
