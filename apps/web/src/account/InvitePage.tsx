// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: the page an admin uses to invite a new user by email
// The user gets a setup link (SetupPage.tsx)
// Only a signed-in admin can send an invite: the API answers 401 or 403 to anyone else

import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Box, Button, MenuItem, Paper, Stack, Switch, TextField, Typography } from '@mui/material'
import { sendInvite, type InviteError } from './api'
import { inviteCopy, type Language, type Role } from './copy'

const ROLES: Role[] = ['provider', 'trainee', 'board', 'admin']

//typo check
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function startingLanguage(): Language {
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en'
}

export function InvitePage() {
  const [language, setLanguage] = useState<Language>(startingLanguage)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('provider')
  const [emailLanguage, setEmailLanguage] = useState<Language>('es')
  const [emailError, setEmailError] = useState(false)
  const [error, setError] = useState<InviteError | null>(null)
  const [success, setSuccess] = useState<{ email: string; resent: boolean } | null>(null)
  const [isSending, setIsSending] = useState(false)
  const text = inviteCopy[language]

  useEffect(() => {
    document.documentElement.lang = language
    document.title = text.title
  }, [language, text.title])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSuccess(null)
    setError(null)

    const trimmed = email.trim()
    if (!EMAIL_PATTERN.test(trimmed)) {
      setEmailError(true)
      return
    }
    setEmailError(false)

    setIsSending(true)
    const result = await sendInvite({ email: trimmed, role, language: emailLanguage })
    setIsSending(false)

    if (result.ok) {
      setSuccess({ email: trimmed, resent: result.resent })
      setEmail('')
    } else if (result.error === 'invalid_email') {
      setEmailError(true)
    } else {
      setError(result.error)
    }
  }
  return (
    <Box component="main" sx={{ width: 'min(100% - 2rem, 520px)', mx: 'auto', py: { xs: 3, sm: 6 } }}>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
        <Typography variant="body2" aria-hidden="true" sx={{ fontWeight: 700 }}>EN</Typography>
        <Switch
          checked={language === 'es'}
          onChange={() => setLanguage(language === 'en' ? 'es' : 'en')}
          slotProps={{ input: { 'aria-label': `${text.language}: English / Español` } }}
        />
        <Typography variant="body2" aria-hidden="true" sx={{ fontWeight: 700 }}>ES</Typography>
      </Stack>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 4 }, mt: 2 }}>
        <Typography variant="overline" component="p" color="primary" sx={{ fontWeight: 700, letterSpacing: '0.12em' }}>
          Rescate de San Carlos
        </Typography>
        <Typography variant="h4" component="h1" sx={{ mb: 2 }}>{text.title}</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>{text.intro}</Typography>

        {success && (
          <Alert severity="success" role="status" sx={{ mb: 2 }}>
            {success.resent ? text.resent(success.email) : text.sent(success.email)}
          </Alert>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{text.errors[error]}</Alert>}

        <Stack component="form" spacing={2.5} noValidate onSubmit={submit}>
          <TextField
            label={text.email}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="off"
            error={emailError}
            helperText={emailError ? text.errors.invalid_email : undefined}
            slotProps={{ htmlInput: { maxLength: 255 } }}
          />
          <TextField
            select
            label={text.role}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {ROLES.map((option) => (
              <MenuItem key={option} value={option}>{text.roles[option]}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label={text.emailLanguage}
            value={emailLanguage}
            onChange={(e) => setEmailLanguage(e.target.value as Language)}
            helperText={text.emailLanguageHelp}
          >
            <MenuItem value="es">{text.spanish}</MenuItem>
            <MenuItem value="en">{text.english}</MenuItem>
          </TextField>
          <Button type="submit" variant="contained" size="large" disabled={isSending}>
            {isSending ? text.submitting : text.submit}
          </Button>
        </Stack>
      </Paper>
    </Box>
  )
}
