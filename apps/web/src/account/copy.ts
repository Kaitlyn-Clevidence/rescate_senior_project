// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: the text of the account setup page, in English and Spanish
// Error codes from the API are turned into messages here


export type Language = 'en' | 'es'

export interface SetupCopy {
  title: string
  intro: string
  name: string
  username: string
  phone: string
  optional: string
  password: string
  passwordHelp: string
  confirmPassword: string
  submit: string
  submitting: string
  doneTitle: string
  doneBody: string
  language: string
  errors: {
    missingLink: string
    invalid_or_expired_link: string
    weak_password: string
    nameRequired: string
    passwordsDontMatch: string
    network_error: string
    unknown: string
  }
}

export const copy: Record<Language, SetupCopy> = {
  en: {
    title: 'Set up your account',
    intro: 'Choose a password to finish setting up your Rescate de San Carlos account.',
    name: 'Full name',
    username: 'Username',
    phone: 'Phone',
    optional: 'Optional',
    password: 'Password',
    passwordHelp: 'Password must be at least 12 characters.',
    confirmPassword: 'Confirm password',
    submit: 'Finish setup',
    submitting: 'Saving...',
    doneTitle: 'Your account is ready!',
    doneBody: 'You can close this page. You will sign in with your email and the password you just created.',
    language: 'Language',
    errors: {
      missingLink: 'This page needs the link from your invite email. Open the link from the email again.',
      invalid_or_expired_link: 'This link has expired or was already used. Ask an administrator to send a new invite.',
      weak_password: 'The password must be at least 12 characters.',
      nameRequired: 'Please enter your full name.',
      passwordsDontMatch: 'The passwords do not match.',
      network_error: 'The server could not be reached. Please check your connection and try again.',
      unknown: 'Something went wrong. Please try again.',
    },
  },
  es: {
    title: 'Configure su cuenta',
    intro: 'Elija una contraseña para terminar de configurar su cuenta de Rescate de San Carlos.',
    name: 'Nombre completo',
    username: 'Nombre de usuario',
    phone: 'Teléfono',
    optional: 'Opcional',
    password: 'Contraseña',
    passwordHelp: 'La contraseña debe tener al menos 12 caracteres.',
    confirmPassword: 'Confirme la contraseña',
    submit: 'Terminar',
    submitting: 'Guardando...',
    doneTitle: '¡Su cuenta está lista!',
    doneBody: 'Puede cerrar esta página. Iniciará sesión con su correo y la contraseña que acaba de crear.',
    language: 'Idioma',
    errors: {
      missingLink: 'Esta página necesita el enlace de su correo de invitación. Abra el enlace del correo de nuevo.',
      invalid_or_expired_link: 'Este enlace ha vencido o ya se usó. Pida a un administrador que le envíe una nueva invitación.',
      weak_password: 'La contraseña debe tener al menos 12 caracteres.',
      nameRequired: 'Por favor, ingrese su nombre completo.',
      passwordsDontMatch: 'Las contraseñas no coinciden.',
      network_error: 'No se pudo conectar con el servidor. Por favor, revise su conexión e inténtelo de nuevo.',
      unknown: 'Algo salió mal. Por favor, inténtelo de nuevo.',
    },
  },
}