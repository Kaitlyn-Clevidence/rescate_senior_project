// Author(s): Aidan Madonna
// Start date: 2026-11-30
// Last updated: 2026-12-01
// P5: MVP
// Purpose: the sign-in page. Takes an email and password and hands them to
// onLogin (App.tsx sends them to POST /api/auth/login). Shows one message for
// a wrong email or password, a different one when too many tries were made,
// and tells the user when a session ended while they were away.

import { useState, type FormEvent } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import rescueLogo from './assets/Rescate-Logo.jpg'
import type { LoginError, LoginResult } from './auth/api'

type Language = 'en' | 'es'

const copy = {
  en: {
    language: 'Language',
    languagePair: 'Español / English',
    switchLabel: 'English / Español',
    brand: 'Rescate de San Carlos',
    pageLabel: 'Login page',
    title: 'Login',
    email: 'Email',
    password: 'Password',
    forgotPassword: 'Forgot Password?',
    signIn: 'Sign In',
    signingIn: 'Signing in...',
    register: 'Register',
    sessionEnded: 'Your session ended. Please sign in again.',
    reset: 'Password reset is not available yet. Contact your administrator.',
    registration: 'Accounts are by invitation. Contact your administrator.',
    errors: {
      invalid_credentials: 'Incorrect email or password.',
      rate_limited: 'Too many attempts. Wait a minute and try again.',
      network_error: 'The server could not be reached. Check your connection and try again.',
      unknown: 'Something went wrong. Please try again.',
    },
  },
  es: {
    language: 'Idioma',
    languagePair: 'Español / English',
    switchLabel: 'English / Español',
    brand: 'Rescate de San Carlos',
    pageLabel: 'Página de inicio de sesión',
    title: 'Iniciar sesión',
    email: 'Correo electrónico',
    password: 'Contraseña',
    forgotPassword: '¿Olvidó su contraseña?',
    signIn: 'Iniciar sesión',
    signingIn: 'Iniciando sesión...',
    register: 'Registrarse',
    sessionEnded: 'Su sesión terminó. Inicie sesión de nuevo.',
    reset: 'El restablecimiento de contraseña aún no está disponible. Comuníquese con su administrador.',
    registration: 'Las cuentas son por invitación. Comuníquese con su administrador.',
    errors: {
      invalid_credentials: 'Correo electrónico o contraseña incorrectos.',
      rate_limited: 'Demasiados intentos. Espere un minuto e inténtelo de nuevo.',
      network_error: 'No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.',
      unknown: 'Algo salió mal. Inténtelo de nuevo.',
    },
  },
} as const

interface LoginPageProps {
  language: Language
  onLanguageChange: () => void
  onLogin: (email: string, password: string) => Promise<LoginResult>
  sessionEnded?: boolean // a session ended while the user was signed in
}

export default function LoginPage({
  language,
  onLanguageChange,
  onLogin,
  sessionEnded = false,
}: LoginPageProps) {
  const text = copy[language]
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<LoginError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isSigningIn, setIsSigningIn] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setIsSigningIn(true)
    const result = await onLogin(email.trim(), password)
    // On success this page is replaced by the app, so there is nothing to update
    if (!result.ok) {
      setError(result.error)
      setPassword('')
      setIsSigningIn(false)
    }
  }

  return (
    <Box component="main" className="login-page" aria-label={text.pageLabel}>
      <Box component="header" className="login-topbar" sx={{ bgcolor: 'action.selected', color: 'text.primary' }}>
        <div className="login-brand">
          <img src={rescueLogo} alt={`${text.brand} logo`} />
          <span>{text.brand}</span>
        </div>

        <div className="login-header-actions">
          <div className="login-language-control">
            <div className="login-language-copy">
              <span>{text.language}</span>
              <span>{text.languagePair}</span>
            </div>
            <Switch
              size="small"
              checked={language === 'es'}
              onChange={onLanguageChange}
              slotProps={{
                input: {
                  'aria-label': text.switchLabel,
                  'aria-checked': language === 'es',
                },
              }}
            />
          </div>
        </div>
      </Box>

      <Box className="login-content">
        <Card className="login-card" variant="outlined">
          <CardContent className="login-card-content">
            <Typography component="h1" className="login-title">
              {text.title}
            </Typography>

            {sessionEnded && !error && <Alert severity="info" role="status">{text.sessionEnded}</Alert>}

            <Box component="form" onSubmit={submit}>
              <Stack className="login-fields" spacing={1}>
                <div className="login-field">
                  <label htmlFor="login-email">{text.email}</label>
                  <TextField
                    id="login-email"
                    className="login-input"
                    type="email"
                    placeholder={text.email}
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    slotProps={{ htmlInput: { 'aria-label': text.email, maxLength: 255 } }}
                    size="small"
                    fullWidth
                    required
                  />
                </div>
                <div className="login-field">
                  <label htmlFor="login-password">{text.password}</label>
                  <TextField
                    id="login-password"
                    className="login-input"
                    type="password"
                    placeholder={text.password}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    slotProps={{ htmlInput: { 'aria-label': text.password, maxLength: 200 } }}
                    size="small"
                    fullWidth
                    required
                  />
                </div>

                {error && <Alert severity="error" role="alert">{text.errors[error]}</Alert>}

                <Button className="login-sign-in" type="submit" variant="contained" disabled={isSigningIn}>
                  {isSigningIn ? text.signingIn : text.signIn}
                </Button>
                <Button
                  className="login-text-action"
                  type="button"
                  onClick={() => setNotice(text.reset)}
                >
                  {text.forgotPassword}
                </Button>
              </Stack>
            </Box>

            {notice && <Alert severity="info" role="status">{notice}</Alert>}

            <Divider className="login-divider" />
            <Button
              className="login-text-action login-register"
              type="button"
              onClick={() => setNotice(text.registration)}
            >
              {text.register}
            </Button>
          </CardContent>
        </Card>
      </Box>
    </Box>
  )
}
