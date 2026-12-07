import type { ReactNode } from 'react'
import { Box, Stack, Switch, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { BrandLogo } from './BrandLogo'
import type { ThemePreference } from './theme/useThemePreference'

type Language = 'en' | 'es'

const copy = {
  en: {
    preferences: 'Language and theme settings',
    themeLabel: 'Theme',
    themeSystem: 'Auto',
    themeLight: 'Light',
    themeDark: 'Dark',
  },
  es: {
    preferences: 'Configuración de idioma y tema',
    themeLabel: 'Tema',
    themeSystem: 'Auto',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
  },
} as const

interface NavBarProps {
  language: Language
  onLanguageChange: (language: Language) => void
  theme: ThemePreference
  onThemeChange: (theme: ThemePreference) => void
  navigation?: ReactNode
  account?: ReactNode
}

export function NavBar({
  language,
  onLanguageChange,
  theme,
  onThemeChange,
  navigation,
  account,
}: NavBarProps) {
  const text = copy[language]

  return (
    <Box component="header" className="topbar" sx={{
        // opaque, so page content doesn't show through when it scrolls underneath
        bgcolor: 'background.default',
        backgroundImage: (theme) => `linear-gradient(${theme.palette.action.selected}, ${theme.palette.action.selected})`,
        color: 'text.primary',
      }}>
      {navigation}
      <BrandLogo />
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
                'aria-label': 'English / Español',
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
          onChange={(_, next: ThemePreference | null) => next && onThemeChange(next)}
          aria-label={text.themeLabel}
        >
          {(['system', 'light', 'dark'] as const).map((option) => (
            <ToggleButton key={option} value={option} sx={{ minHeight: 36, px: 1.5 }}>
              {option === 'system' ? text.themeSystem : option === 'light' ? text.themeLight : text.themeDark}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>
      {account}
    </Box>
  )
}
