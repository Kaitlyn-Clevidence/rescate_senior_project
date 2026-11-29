// Author(s): Kaitlyn Clevidence
// Started: 2026-11-28
// P5: MVP
// Purpose: the app's colors and font. 

export const palette = {
  blue100: '#f3f6f9',
  blue200: '#d0dcea',
  blue300: '#acc2da',
  blue500: '#658fbb',
  blue700: '#395c81',
  blue800: '#20354a',
  blue900: '#1a2a3a',
  red500: '#e0443d',
  white: '#ffffff',
} as const

export interface Roles {
  bg: string
  surface: string
  border: string
  tint: string
  text: string
  textMuted: string
  textSubtle: string
  primary: string
  primaryHover: string
  onPrimary: string
  focus: string
  danger: string
}

export const roles: Record<'light' | 'dark', Roles> = {
  light: {
    bg: palette.blue100,
    surface: palette.white,
    border: palette.blue200,
    tint: palette.blue200,
    text: palette.blue900,
    textMuted: palette.blue700,
    textSubtle: palette.blue700,
    primary: palette.blue700,
    primaryHover: palette.blue800,
    onPrimary: palette.white,
    focus: palette.blue500,
    danger: palette.red500,
  },
  dark: {
    bg: palette.blue900,
    surface: palette.blue800,
    border: palette.blue700,
    tint: palette.blue800,
    text: palette.blue100,
    textMuted: palette.blue200,
    textSubtle: palette.blue300,
    primary: palette.blue300,
    primaryHover: palette.blue200,
    onPrimary: palette.blue900,
    focus: palette.blue300,
    danger: palette.red500,
  },
}

export const fontFamily =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "DM Sans", sans-serif'
