// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: the page an invited user opens from their email link
// They enter their name and a password to finish their account.
// The token comes from the link (?token=...)

import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Paper, Stack, TextField } from '@mui/material'
import { completeSetup, type SetupError } from './api'
import { copy, type Language } from './copy'
import { useThemePreference } from '../theme/useThemePreference'
import { PageHeader } from '../layout/PageHeader'
import { PAGE_PADDING, PAGE_WIDTH } from '../layout/pageWidth'
import { NavBar } from '../NavBar'

// Same rule as the backend (AccountService MIN_PASSWORD_LENGTH)
const MIN_PASSWORD_LENGTH = 12

interface FieldErrors {
    name?: 'nameRequired'
    password?: 'weak_password'
    confirm?: 'passwordsDontMatch'
}

function startingLanguage(): Language{
    return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en'
}

export function SetupPage ({token}: {token: string | null}) {
  const [language, setLanguage] = useState<Language>(startingLanguage)
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<SetupError | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isDone, setIsDone] = useState(false)
  const { theme, setTheme } = useThemePreference()
  const text = copy[language]

  useEffect(() => {
    document.documentElement.lang = language
    document.title = text.title
  }, [language, text.title]
)
  
  async function submit(event: FormEvent){
    event.preventDefault()
    if(!token) {
        return
    }

    const found: FieldErrors = {}
    if (name.trim() === '') {
        found.name = 'nameRequired' 
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
        found.password = 'weak_password'
    }
    if (confirm !== password) {
    found.confirm = 'passwordsDontMatch'
    }
    setFieldErrors(found)
    setError(null)
    if (Object.keys(found).length > 0) return

    setIsSaving(true)
    const result = await completeSetup({ token, name, username, phone, password })
    setIsSaving(false)

    if (result.ok) {
      setIsDone(true)
    } else if (result.error === 'weak_password') {
      setFieldErrors({ password: 'weak_password' })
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
      <Box component="main" sx={{ width: PAGE_WIDTH.narrow, mx: 'auto', py: PAGE_PADDING }}>
        <PageHeader
          title={isDone ? text.doneTitle : text.title}
          subtitle={token && !isDone ? text.intro : undefined}
        />
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 4 } }}>

          {/* No token in the link: nothing to set up */}
          {!token && <Alert severity="error">{text.errors.missingLink}</Alert>}

          {token && isDone && (
            <>
              <Alert severity="success" role="status">{text.doneBody}</Alert>
              <Button href="/" variant="contained" sx={{ mt: 2 }}>{text.signIn}</Button>
            </>
          )}

          {token && !isDone && (
            <>
              {error && <Alert severity="error" sx={{ mb: 2 }}>{text.errors[error]}</Alert>}

              <Stack component="form" spacing={2.5} noValidate onSubmit={submit}>
                <TextField
                  label={text.name}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoComplete="name"
                  error={Boolean(fieldErrors.name)}
                  helperText={fieldErrors.name && text.errors[fieldErrors.name]}
                  slotProps={{ htmlInput: { maxLength: 100 } }}
                />
                <TextField
                  label={text.username}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  helperText={text.optional}
                  slotProps={{ htmlInput: { maxLength: 50 } }}
                />
                <TextField
                  label={text.phone}
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  helperText={text.optional}
                  slotProps={{ htmlInput: { maxLength: 50 } }}
                />
                <TextField
                  label={text.password}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  error={Boolean(fieldErrors.password)}
                  helperText={fieldErrors.password ? text.errors[fieldErrors.password] : text.passwordHelp}
                />
                <TextField
                  label={text.confirmPassword}
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  autoComplete="new-password"
                  error={Boolean(fieldErrors.confirm)}
                  helperText={fieldErrors.confirm && text.errors[fieldErrors.confirm]}
                />
                <Button type="submit" variant="contained" size="large" disabled={isSaving}>
                  {isSaving ? text.submitting : text.submit}
                </Button>
              </Stack>
            </>
          )}
        </Paper>
      </Box>
    </div>
  )
}