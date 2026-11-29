// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the colors and font in tokens.ts, the MUI theme built from them, and
// the page-wide look (background, text, font) following the light / dark choice.

import { act, render, screen, waitFor } from '@testing-library/react'
import { useTheme } from '@mui/material/styles'
import { describe, expect, it } from 'vitest'
import { createAppTheme } from '../src/theme/muiTheme'
import ThemeBridge from '../src/theme/ThemeBridge'
import { fontFamily, palette, roles, type Roles } from '../src/theme/tokens'

const hex = /^#[0-9a-f]{6}$/i

describe('the colors in tokens.ts', () => {
  it('are all real six-digit hex colors', () => {
    for (const color of Object.values(palette)) expect(color).toMatch(hex)
    for (const mode of ['light', 'dark'] as const) {
      for (const color of Object.values(roles[mode])) expect(color).toMatch(hex)
    }
  })

  it('give every role a value in both modes, and every role is one of the palette colors', () => {
    const colors = new Set<string>(Object.values(palette))
    expect(Object.keys(roles.light).sort()).toEqual(Object.keys(roles.dark).sort())
    for (const mode of ['light', 'dark'] as const) {
      for (const [role, color] of Object.entries(roles[mode] as Roles)) expect(colors.has(color), `${mode} ${role}`).toBe(true)
    }
  })

  it('make the page light and dark opposites: the background and the text swap', () => {
    expect(roles.light.bg).toBe(palette.blue100)
    expect(roles.dark.bg).toBe(palette.blue900)
    expect(roles.light.text).toBe(palette.blue900)
    expect(roles.dark.text).toBe(palette.blue100)
  })

  it('name a font stack that falls back to the system font', () => {
    expect(fontFamily).toContain('Inter')
    expect(fontFamily).toContain('system-ui')
    expect(fontFamily).toContain('sans-serif')
  })
})

describe('the MUI theme', () => {
  it.each(['light', 'dark'] as const)('uses the %s colors', (mode) => {
    const theme = createAppTheme(mode)
    const r = roles[mode]

    expect(theme.palette.mode).toBe(mode)
    expect(theme.palette.primary.main).toBe(r.primary)
    expect(theme.palette.primary.dark).toBe(r.primaryHover)
    expect(theme.palette.primary.contrastText).toBe(r.onPrimary)
    expect(theme.palette.error.main).toBe(r.danger)
    expect(theme.palette.background.default).toBe(r.bg)
    expect(theme.palette.background.paper).toBe(r.surface)
    expect(theme.palette.text.primary).toBe(r.text)
    expect(theme.palette.text.secondary).toBe(r.textMuted)
    expect(theme.palette.divider).toBe(r.border)
  })

  it('uses the app font and a 16px base, with plain-case buttons', () => {
    const theme = createAppTheme('light')

    expect(theme.typography.fontFamily).toBe(fontFamily)
    expect(theme.typography.fontSize).toBe(16)
    expect(theme.typography.button.textTransform).toBe('none')
  })

  it('makes buttons and toggle buttons at least 44px tall', () => {
    const theme = createAppTheme('light')
    const height = (name: 'MuiButton' | 'MuiToggleButton') => {
      const overrides = theme.components?.[name]?.styleOverrides as { root: { minHeight: number } } | undefined
      return overrides?.root.minHeight ?? 0
    }

    expect(height('MuiButton')).toBeGreaterThanOrEqual(44)
    expect(height('MuiToggleButton')).toBeGreaterThanOrEqual(44)
  })
})

describe('the page-wide look', () => {
  it('colors the page background and text from the theme, in light and in dark', async () => {
    render(<ThemeBridge><p>hello</p></ThemeBridge>)
    const rgb = (hexColor: string) => {
      const n = parseInt(hexColor.slice(1), 16)
      return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`
    }
    expect(getComputedStyle(document.body).backgroundColor).toBe(rgb(roles.light.bg))
    expect(getComputedStyle(document.body).color).toBe(rgb(roles.light.text))

    document.documentElement.setAttribute('data-theme', 'dark')
    await waitFor(() => expect(getComputedStyle(document.body).backgroundColor).toBe(rgb(roles.dark.bg)))
    expect(getComputedStyle(document.body).color).toBe(rgb(roles.dark.text))
  })
})

describe('ThemeBridge follows the page', () => {
  function Probe() {
    const theme = useTheme()
    return <p data-testid="mode">{theme.palette.mode}</p>
  }

  it('is light by default, and dark when the page forces dark', async () => {
    render(<ThemeBridge><Probe /></ThemeBridge>)
    expect(screen.getByTestId('mode')).toHaveTextContent('light')

    document.documentElement.setAttribute('data-theme', 'dark')
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('dark'))

    document.documentElement.setAttribute('data-theme', 'light')
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('light'))
  })

  it('starts dark when the page already forces dark', () => {
    document.documentElement.setAttribute('data-theme', 'dark')

    render(<ThemeBridge><Probe /></ThemeBridge>)

    expect(screen.getByTestId('mode')).toHaveTextContent('dark')
  })

  it('follows the computer setting when nothing is forced (Auto)', async () => {
    const listeners: (() => void)[] = []
    let dark = true
    window.matchMedia = ((query: string) => ({
      matches: dark, media: query, addEventListener: (_: string, fn: () => void) => listeners.push(fn),
      removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => true,
    })) as unknown as typeof window.matchMedia

    try {
      render(<ThemeBridge><Probe /></ThemeBridge>)
      expect(screen.getByTestId('mode')).toHaveTextContent('dark')

      dark = false
      act(() => listeners.forEach((fn) => fn()))
      expect(screen.getByTestId('mode')).toHaveTextContent('light')

      document.documentElement.setAttribute('data-theme', 'dark')
      await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('dark'))
    } finally {
      // @ts-expect-error put jsdom back the way it was
      delete window.matchMedia
    }
  })
})
