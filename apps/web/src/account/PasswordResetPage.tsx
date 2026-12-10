// Author(s): Aidan Madonna
// Start date: 2026-12-6
// Last updated: 2026-12-8
// P5: MVP
// Purpose: allow users to reset their password
// 

import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material'
import {
  completePasswordReset,
  requestPasswordReset,
  type PasswordResetError,
  type PasswordResetRequestError,
} from './api'
import { passwordResetCopy, type Language } from './copy'
import { useThemePreference } from '../theme/useThemePreference'
import { NavBar } from '../NavBar'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 12
const MAX_PASSWORD_BYTES = 72

interface PasswordResetPageProps {
  request: boolean
  token: string | null
}

function startingLanguage(): Language {
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en'
}

export function PasswordResetPage({ request, token }: PasswordResetPageProps) {
  const [language, setLanguage] = useState<Language>(startingLanguage)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [emailError, setEmailError] = useState(false)
  const [passwordError, setPasswordError] = useState(false)
  const [confirmError, setConfirmError] = useState(false)
  const [requestError, setRequestError] = useState<PasswordResetRequestError | null>(null)
  const [error, setError] = useState<PasswordResetError | null>(null)
  const [successEmail, setSuccessEmail] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isDone, setIsDone] = useState(false)
  const { theme, setTheme } = useThemePreference()
  const text = passwordResetCopy[language]
  const hasToken = !request && Boolean(token)

  useEffect(() => {
    document.documentElement.lang = language
    document.title = request ? text.requestTitle : text.resetTitle
  }, [language, request, text.requestTitle, text.resetTitle])

  async function submitRequest(event: FormEvent) {
    event.preventDefault()
    setSuccessEmail(null)
    setRequestError(null)

    const trimmed = email.trim()
    if (!EMAIL_PATTERN.test(trimmed)) {
      setEmailError(true)
      return
    }
    setEmailError(false)
    setIsSaving(true)
    const result = await requestPasswordReset(trimmed)
    setIsSaving(false)

    if (result.ok) {
      setSuccessEmail(trimmed)
      setEmail('')
    } else {
      setRequestError(result.error)
    }
  }

  async function submitReset(event: FormEvent) {
    event.preventDefault()
    if (!token) return

    const bytes = new TextEncoder().encode(password).length
    const isWeak = password.length < MIN_PASSWORD_LENGTH || bytes > MAX_PASSWORD_BYTES
    setPasswordError(isWeak)
    setConfirmError(confirm !== password)
    setError(null)
    if (isWeak || confirm !== password) return

    setIsSaving(true)
    const result = await completePasswordReset(token, password)
    setIsSaving(false)

    if (result.ok) {
      setIsDone(true)
    } else if (result.error === 'weak_password') {
      setPasswordError(true)
    } else {
      setError(result.error)
    }
  }

  return (
    <div className="app-shell">
      <NavBar
        language={language}
        onLanguageChange={setLanguage}
        theme={theme}
        onThemeChange={setTheme}
      />
      <Box component="main" sx={{ width: 'min(100% - 2rem, 520px)', mx: 'auto', py: { xs: 3, sm: 6 } }}>
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 4 } }}>
          <Typography variant="h4" component="h1" sx={{ mb: 2 }}>
            {isDone ? text.doneTitle : request ? text.requestTitle : text.resetTitle}
          </Typography>

          {request && successEmail && (
            <Alert severity="success" role="status" sx={{ mb: 2 }}>
              {text.requestSent(successEmail)}
            </Alert>
          )}
          {requestError && <Alert severity="error" sx={{ mb: 2 }}>{text.errors[requestError]}</Alert>}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{text.errors[error]}</Alert>}

          {request && (
            <>
              <Typography color="text.secondary" sx={{ mb: 3 }}>{text.requestIntro}</Typography>
              <Stack component="form" spacing={2.5} noValidate onSubmit={submitRequest}>
                <TextField
                  label={text.email}
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  autoComplete="email"
                  error={emailError}
                  helperText={emailError ? text.errors.invalid_email : undefined}
                  slotProps={{ htmlInput: { maxLength: 255 } }}
                />
                <Button type="submit" variant="contained" size="large" disabled={isSaving}>
                  {isSaving ? text.requestSubmitting : text.requestSubmit}
                </Button>
                <Button component="a" href="/" variant="outlined" size="large">
                  {text.backToLogin}
                </Button>
              </Stack>
            </>
          )}

          {!request && !token && <Alert severity="error">{text.errors.missingLink}</Alert>}

          {hasToken && isDone && (
            <>
              <Alert severity="success" role="status">{text.doneBody}</Alert>
              <Button component="a" href="/" variant="contained" sx={{ mt: 2 }}>{text.signIn}</Button>
            </>
          )}

          {hasToken && !isDone && (
            <>
              <Typography color="text.secondary" sx={{ mb: 3 }}>{text.resetIntro}</Typography>
              <Stack component="form" spacing={2.5} noValidate onSubmit={submitReset}>
                <TextField
                  label={text.password}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  autoComplete="new-password"
                  error={passwordError}
                  helperText={passwordError ? text.errors.weak_password : text.passwordHelp}
                  slotProps={{ htmlInput: { maxLength: 200 } }}
                />
                <TextField
                  label={text.confirmPassword}
                  type="password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  required
                  autoComplete="new-password"
                  error={confirmError}
                  helperText={confirmError ? text.errors.passwordsDontMatch : undefined}
                  slotProps={{ htmlInput: { maxLength: 200 } }}
                />
                <Button type="submit" variant="contained" size="large" disabled={isSaving}>
                  {isSaving ? text.resetSubmitting : text.resetSubmit}
                </Button>
              </Stack>
            </>
          )}
        </Paper>
      </Box>
    </div>
  )
}
