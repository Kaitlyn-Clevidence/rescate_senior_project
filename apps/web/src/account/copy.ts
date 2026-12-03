// Author(s): Isabel Sullivan
// Start date: 2026-11-30
// Last updated: 2026-11-30
// P5: MVP
// Purpose: the text of the account setup and account invite page, in English and Spanish
// Error codes from the API are turned into messages here

//For setup links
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
  signIn: string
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
    doneBody: 'You will sign in with your email and the password you just created.',
    signIn: 'Go to sign in',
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
    doneBody: 'Iniciará sesión con su correo y la contraseña que acaba de crear.',
    signIn: 'Ir a iniciar sesión',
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

export type Role = 'admin' | 'provider' | 'board' | 'trainee'

export interface InviteCopy {
  title: string
  intro: string
  email: string
  role: string
  roles: Record<Role, string>
  emailLanguage: string
  emailLanguageHelp: string
  english: string
  spanish: string
  submit: string
  submitting: string
  sent: (email: string) => string
  resent: (email: string) => string
  language: string
  errors: {
    invalid_email: string
    email_taken: string
    not_logged_in: string
    not_allowed: string
    network_error: string
    unknown: string
  }
}
//For invite links
export const inviteCopy: Record<Language, InviteCopy> = {
  en: {
    title: 'Invite a user',
    intro: 'The user will get an email with a link to set up their account. The link works for 24 hours.',
    email: 'Email',
    role: 'Role',
    roles: { admin: 'Admin', provider: 'Provider', board: 'Board member', trainee: 'Trainee' },
    emailLanguage: 'Email language',
    emailLanguageHelp: 'The language of the invite email.',
    english: 'English',
    spanish: 'Spanish',
    submit: 'Send invite',
    submitting: 'Sending...',
    sent: (email) => `Invite sent to ${email}.`,
    resent: (email) => `${email} was already invited but never finished setup. A new link was sent.`,
    language: 'Language',
    errors: {
      invalid_email: 'Please enter a valid email address.',
      email_taken: 'This email already has an account.',
      not_logged_in: 'Sign in as an admin first, then open this page again.',
      not_allowed: 'Only an admin can invite people.',
      network_error: 'The server could not be reached. Please check your connection and try again.',
      unknown: 'Something went wrong. Please try again.',
    },
  },
  es: {
    title: 'Invitar a un usuario',
    intro: 'El usuario recibirá un correo con un enlace para configurar su cuenta. El enlace es válido por 24 horas.',    email: 'Correo electrónico',
    role: 'Rol',
    roles: { admin: 'Administrador', provider: 'Proveedor', board: 'Miembro de la junta', trainee: 'Aprendiz' },
    emailLanguage: 'Idioma del correo',
    emailLanguageHelp: 'El idioma del correo de invitación.',
    english: 'Inglés',
    spanish: 'Español',
    submit: 'Enviar invitación',
    submitting: 'Enviando...',
    sent: (email) => `Invitación enviada a ${email}.`,
    resent: (email) => `${email} ya fue invitado pero no terminó la configuración. Se envió un nuevo enlace.`,
    language: 'Idioma',
    errors: {
      invalid_email: 'Por favor, ingrese un correo electrónico válido.',
      email_taken: 'Este correo ya tiene una cuenta.',
      not_logged_in: 'Primero inicie sesión como administrador y vuelva a abrir esta página.',
      not_allowed: 'Solo un administrador puede invitar personas.',
      network_error: 'No se pudo conectar con el servidor. Por favor, revise su conexión e inténtelo de nuevo.',
      unknown: 'Algo salió mal. Por favor, inténtelo de nuevo.',
    },
  },
}