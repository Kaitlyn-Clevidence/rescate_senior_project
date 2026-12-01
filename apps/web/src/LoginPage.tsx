import { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  IconButton,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import rescueLogo from '../../../legacy/frontend/epcr-system/public/Rescate-Logo.jpg'

type Language = 'en' | 'es'

const copy = {
  en: {
    back: 'Back to chart app',
    language: 'Language',
    languagePair: 'Español / English',
    switchLabel: 'English / Español',
    brand: 'Rescate de San Carlos',
    title: 'Login',
    username: 'Username',
    password: 'Password',
    forgotPassword: 'Forgot Password?',
    signIn: 'Sign In',
    register: 'Register',
    submitted: 'This is a preview; no sign-in request was sent.',
    reset: 'Password reset is not connected in this preview.',
    registration: 'Registration is not connected in this preview. Contact your administrator.',
  },
  es: {
    back: 'Volver a la aplicación',
    language: 'Idioma',
    languagePair: 'Español / English',
    switchLabel: 'English / Español',
    brand: 'Rescate de San Carlos',
    title: 'Iniciar sesión',
    username: 'Nombre de usuario',
    password: 'Contraseña',
    forgotPassword: '¿Olvidó su contraseña?',
    signIn: 'Iniciar sesión',
    register: 'Registrarse',
    submitted: 'Esta es una vista previa; no se envió ninguna solicitud de inicio de sesión.',
    reset: 'El restablecimiento de contraseña no está conectado en esta vista previa.',
    registration: 'El registro no está conectado en esta vista previa. Comuníquese con su administrador.',
  },
} as const

interface LoginPageProps {
  language: Language
  onLanguageChange: () => void
  onBackToApp: () => void
}

export default function LoginPage({
  language,
  onLanguageChange,
  onBackToApp,
}: LoginPageProps) {
  const text = copy[language]
  const [notice, setNotice] = useState<string | null>(null)

  return (
    <Box component="main" className="login-page" aria-label="Login page preview">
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
          <IconButton
            className="login-account-button"
            aria-label={text.back}
            onClick={onBackToApp}
            size="large"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21v-2a8 8 0 0 1 16 0v2z" />
            </svg>
          </IconButton>
        </div>
      </Box>

      <Box className="login-content">
        <Card className="login-card" variant="outlined">
          <CardContent className="login-card-content">
            <Typography component="h1" className="login-title">
              {text.title}
            </Typography>

            <Box
              component="form"
              onSubmit={(event) => {
                event.preventDefault()
                setNotice(text.submitted)
              }}
            >
              <Stack className="login-fields" spacing={1}>
                <div className="login-field">
                  <label htmlFor="login-username">{text.username}</label>
                  <TextField
                    id="login-username"
                    className="login-input"
                    placeholder={text.username}
                    autoComplete="username"
                    slotProps={{ htmlInput: { 'aria-label': text.username } }}
                    size="small"
                    fullWidth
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
                    slotProps={{ htmlInput: { 'aria-label': text.password } }}
                    size="small"
                    fullWidth
                  />
                </div>
                <Button className="login-sign-in" type="submit" variant="contained">
                  {text.signIn}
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
