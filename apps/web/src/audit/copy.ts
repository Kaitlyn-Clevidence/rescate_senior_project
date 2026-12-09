// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: the text of the Audit log page, in English and Spanish, including
// the plain-language name of each action the API records.

export type Language = 'en' | 'es'

interface AuditCopy {
  title: string
  subtitle: string
  action: string
  allActions: string
  chartId: string
  from: string
  to: string
  clear: string
  when: string
  who: string
  what: string
  chart: string
  where: string
  details: string
  system: string // an entry with no signed-in user (a failed sign-in)
  user: (id: number) => string
  chartLabel: (id: string) => string
  loading: string
  more: string
  none: string
  empty: string
  count: (shown: number) => string
  badRange: string
  errors: { forbidden: string; network: string; server: string }
  actions: Record<string, string>
}

export const copy: Record<Language, AuditCopy> = {
  en: {
    title: 'Audit log',
    subtitle: 'Who submitted, added to or downloaded patient records, and who signed in. Newest first.',
    action: 'Action',
    allActions: 'All actions',
    chartId: 'Chart number',
    from: 'From',
    to: 'To',
    clear: 'Clear filters',
    when: 'When',
    who: 'Who',
    what: 'Action',
    chart: 'Record',
    where: 'From',
    details: 'Details',
    system: 'Not signed in',
    user: (id) => `User ${id}`,
    chartLabel: (id) => `Chart ${id}`,
    loading: 'Loading the audit log...',
    more: 'Load more',
    none: 'No entries match.',
    empty: 'Nothing has been recorded yet.',
    count: (shown) => `Showing ${shown} entries`,
    badRange: 'The start date is after the end date',
    errors: {
      forbidden: 'Only an admin can read the audit log.',
      network: 'The server could not be reached. Please check your connection and try again.',
      server: 'The audit log could not be loaded.',
    },
    actions: {
      'chart.view': 'Chart viewed',
      'chart.submit': 'Chart submitted',
      'chart.note_added': 'Note added to a chart',
      'chart.attachment_added': 'File added to a chart',
      'chart.attachment_downloaded': 'File downloaded',
      'auth.login': 'Signed in',
      'auth.login_failed': 'Sign-in failed',
      'auth.account_locked': 'Account locked',
      'auth.logout': 'Signed out',
    },
  },
  es: {
    title: 'Registro de auditoría',
    subtitle: 'Quién envió, agregó o descargó expedientes de pacientes, y quién inició sesión. Lo más reciente primero.',
    action: 'Acción',
    allActions: 'Todas las acciones',
    chartId: 'Número de expediente',
    from: 'Desde',
    to: 'Hasta',
    clear: 'Borrar filtros',
    when: 'Cuándo',
    who: 'Quién',
    what: 'Acción',
    chart: 'Registro',
    where: 'Desde',
    details: 'Detalles',
    system: 'Sin sesión iniciada',
    user: (id) => `Usuario ${id}`,
    chartLabel: (id) => `Expediente ${id}`,
    loading: 'Cargando el registro de auditoría...',
    more: 'Cargar más',
    none: 'Ninguna entrada coincide.',
    empty: 'Todavía no se ha registrado nada.',
    count: (shown) => `Mostrando ${shown} entradas`,
    badRange: 'La fecha de inicio es posterior a la fecha final',
    errors: {
      forbidden: 'Solo un administrador puede leer el registro de auditoría.',
      network: 'No se pudo conectar con el servidor. Por favor, revise su conexión e inténtelo de nuevo.',
      server: 'No se pudo cargar el registro de auditoría.',
    },
    actions: {
      'chart.view': 'Expediente consultado',
      'chart.submit': 'Expediente enviado',
      'chart.note_added': 'Nota agregada a un expediente',
      'chart.attachment_added': 'Archivo agregado a un expediente',
      'chart.attachment_downloaded': 'Archivo descargado',
      'auth.login': 'Inicio de sesión',
      'auth.login_failed': 'Inicio de sesión fallido',
      'auth.account_locked': 'Cuenta bloqueada',
      'auth.logout': 'Cierre de sesión',
    },
  },
}
