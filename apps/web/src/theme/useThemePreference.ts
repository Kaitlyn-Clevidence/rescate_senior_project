import { useEffect, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const THEME_KEY = 'rescate:theme'

function readTheme(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}

export function useThemePreference() {
  const [theme, setTheme] = useState<ThemePreference>(readTheme)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)

    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Storage may be unavailable in private browsing contexts.
    }
  }, [theme])

  return { theme, setTheme }
}
