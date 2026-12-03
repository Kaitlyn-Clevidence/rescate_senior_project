// Author(s): Isabel Sullivan
// Start date: 2026-12-02
// Last updated: 2026-12-02
// P5: MVP
// Purpose: the text of the addenda panel in English and Spanish 
// API error codes become messages here

export type Language = 'en' | 'es'

export interface AddendaCopy {
  heading: string
  notesHeading: string
  attachmentsHeading: string
  noNotes: string
  noAttachments: string
  noteLabel: string
  reasonLabel: string
  addNote: string
  adding: string
  addedBy: string
  systemUser: string
  fileLabel: string
  fileHelp: string
  upload: string
  uploading: string
  view: string
  notSubmitted: string
  loadError: string
  errors: {
    chart_not_submitted: string
    chart_not_found: string
    file_too_large: string
    unsupported_file_type: string
    empty_file: string
    missing_file: string
    network_error: string
    unknown: string
  }
}

export const copy: Record<Language, AddendaCopy> = {
  en: {
    heading: 'Notes and attachments',
    notesHeading: 'Notes',
    attachmentsHeading: 'Attachments',
    noNotes: 'No notes yet.',
    noAttachments: 'No attachments yet.',
    noteLabel: 'Note',
    reasonLabel: 'Reason',
    addNote: 'Add note',
    adding: 'Adding...',
    addedBy: 'Added',
    systemUser: 'Staff',
    fileLabel: 'Photo or PDF',
    fileHelp: 'JPEG, PNG, HEIC or PDF, up to 10 MB.',
    upload: 'Upload',
    uploading: 'Uploading...',
    view: 'View',
    notSubmitted: 'Notes and files can be added once the chart has been submitted.',
    loadError: 'Unable to load notes and attachments.',
    errors: {
      chart_not_submitted: 'This chart has not been submitted yet, so nothing can be added to it.',
      chart_not_found: 'This chart could not be found.',
      file_too_large: 'Chosen file is too large. The limit is 10 MB.',
      unsupported_file_type: 'That file type is not allowed. Use a JPEG, PNG, HEIC or PDF.',
      empty_file: 'The chosen file is empty.',
      missing_file: 'Please choose a file first.',
      network_error: 'The server could not be reached. Please check your connection and try again.',
      unknown: 'Something went wrong. Please try again.',
    },
  },
  es: {
    heading: 'Notas y archivos',
    notesHeading: 'Notas',
    attachmentsHeading: 'Archivos',
    noNotes: 'Aún no hay notas.',
    noAttachments: 'Aún no hay archivos.',
    noteLabel: 'Nota',
    reasonLabel: 'Motivo',
    addNote: 'Agregar nota',
    adding: 'Agregando...',
    addedBy: 'Agregado',
    systemUser: 'Personal',
    fileLabel: 'Foto o PDF',
    fileHelp: 'JPEG, PNG, HEIC o PDF, hasta 10 MB.',
    upload: 'Subir',
    uploading: 'Subiendo...',
    view: 'Ver',
    notSubmitted: 'Las notas y los archivos se pueden agregar una vez que el expediente haya sido enviado.',
    loadError: 'No se pudieron cargar las notas y los archivos.',
    errors: {
      chart_not_submitted: 'Este expediente aún no ha sido enviado, así que no se le puede agregar nada.',
      chart_not_found: 'No se encontró este expediente.',
      file_too_large: 'El archivo elegido es demasiado grande. El límite es de 10 MB.',
      unsupported_file_type: 'Ese tipo de archivo no está permitido. Use un JPEG, PNG, HEIC o PDF.',
      empty_file: 'El archivo elegido está vacío.',
      missing_file: 'Por favor, elija un archivo primero.',
      network_error: 'No se pudo conectar con el servidor. Por favor, revise su conexión e inténtelo de nuevo.',
      unknown: 'Algo salió mal. Por favor, inténtelo de nuevo.',
    },
  },
}