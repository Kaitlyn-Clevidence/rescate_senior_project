// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Updated: 12-10-2026
// P5: MVP
// Purpose: the text of the chart form screens, in English and Spanish

import type { Language } from './types'

export interface Copy {
  newChart: string
  lookUp: string
  loading: string
  loadFailed: string
  retry: string

  role: {
    asTrainee: string
    asBoard: string
  }

  steps: { 
    type: string; 
    call: string; 
    patient: string; 
    visit: string; 
    narrative: string; 
    consent: string; 
    extras: string; 
    review: string 
  }
  stepOf: (n: number, total: number) => string

  call: {
    callType: string
    clinic: string
    ambulance: string
    nature: string
    shortFormTag: string
    fullChart: string
    transport: string
    vehicleAccident: string
    ama: string
    traumaCause: string
    encounterDate: string
    incidentNumber: string
    whatThisNeeds: string
    nothingPicked: string
    shortFormNote: string
    fullChartNote: string
  }

  patient: {
    newPatient: string
    existingPatient: string
    patientNumber: string
    ageRule: string
    age: string
    ageFromBirth: string
    unconsciousNote: string
    searchLabel: string
    searchHint: string
    searchFailed: string
    noMatches: string
    matches: string
    selected: string
  }

  sidebar: {
    callType: string
    nature: string
    patient: string
    incident: string
    date: string
    times: string
    transport: string
    transportQuestion: string
    fullChartQuestion: string
    first: string
    last: string
    age: string
    crew: string
    ama: string
    notPicked: string
  }

  crew: { 
    clinicRule: string; 
    ambulanceRule: string; 
    provider: string; 
    noStaff: string 
  }
  consent: { 
    typedNote: string; 
    amaNote: string; 
  }
  narrative: { 
    characters: (n: number) => string 
  }
  extras: { 
    title: string; 
    add: string; 
  }

  withChart: {
    help: string
    notesHeading: string
    noteLabel: string
    addNote: string
    remove: string
    attachmentsHeading: string
    chooseFile: string
    fileHelp: string
    noneYet: string
    fileTooLarge: string
    unsupportedType: string
    practiceNote: string
    summary: (notes: number, files: number) => string
  }

  review: {
    title: string
    help: string
    problems: (n: number) => string
    fix: string
    nothingEntered: string
    submit: string
    submitting: string
    practiceNote: string
    boardNote: string
    ready: string
  }

  result: {
    savedTitle: string
    savedBody: (id: number) => string
    practiceTitle: string
    practiceBody: string
    startAnother: string
    viewSaved: string
    savedChart: string
    loadingChart: string
    couldNotLoad: string
    patient: string
    visit: string
    sections: string
    narrative: string
    createdBy: string
    nature: string
    cause: string
    notAnswered: string
  }

  draft: { 
    found: (when: string) => string; 
    resume: string; 
    discard: string; 
    saved: string 
  }

  buttons: {
    next: string
    back: string
    add: (what: string) => string
    remove: string
    yes: string
    no: string
    clear: string
    now: string
    close: string
  }

  errors: {
    generic: string
    network: string
    forbidden: string
    signedOut: string
    server: string
    required: string
    fieldProblem: string
  }

  issues: Record<string, string>
}

export const copy: Record<Language, Copy> = {
  en: {
    newChart: 'New chart',
    lookUp: 'Look up',
    loading: 'Loading…',
    loadFailed: 'The form could not load.',
    retry: 'Try again',

    role: {
      asTrainee: 'Trainee: this is a practice chart. It will be checked and then discarded.',
      asBoard: 'Board members cannot create charts.',
    },

    steps: { 
      type: 'Type', 
      call: 'Call', 
      patient: 'Patient', 
      visit: 'Visit', 
      narrative: 'Narrative', 
      consent: 'Consent', 
      extras: 'Notes & attachments', 
      review: 'Review' 
    },

    stepOf: (n, total) => `Step ${n} of ${total}`,

    call: {
      callType: 'Type of call',
      clinic: 'Clinic',
      ambulance: 'Ambulance',
      nature: 'Nature of call',
      shortFormTag: 'short form',
      fullChart: 'Show all sections',
      transport: 'Transport Patient',
      vehicleAccident: 'Vehicle accident',
      ama: 'The patient is leaving against medical advice (AMA)',
      traumaCause: 'Trauma Cause',
      encounterDate: 'Call date and time',
      incidentNumber: 'Incident number',
      whatThisNeeds: 'This chart needs',
      nothingPicked: 'Pick a nature of call to see what the chart needs.',
      shortFormNote: 'Short form',
      fullChartNote: 'Show all sections',
    },

    patient: {
      newPatient: 'New patient',
      existingPatient: 'Existing patient',
      patientNumber: 'Patient number',
      age: 'Age',
      ageFromBirth: 'Calculated from the date of birth',
      ageRule: 'A date of birth OR an estimated age is required',
      unconsciousNote: 'Unconscious patients and children may have no name or details. That is fine.',
      searchLabel: 'Search by name',
      searchHint: 'Part of a name is enough. Misspellings are OK.',
      searchFailed: 'The search failed. Try again.',
      noMatches: 'No patient with that name. Switch to New patient to add them.',
      matches: 'Matching patients',
      selected: 'Selected patient',
    },

    sidebar: {
      callType: 'Call type',
      nature: 'Nature of call',
      patient: 'Patient',
      incident: 'Incident number',
      date: 'Date',
      times: 'Times',
      transport: 'Transport',
      transportQuestion: 'Transport?',
      fullChartQuestion: 'Show all sections?',
      first: 'First',
      last: 'Last',
      age: 'Age',
      crew: 'Crew',
      ama: 'Leaving against medical advice',
      notPicked: '—',
    },

    crew: {
      clinicRule: 'A clinic chart needs at least one provider or admin.',
      ambulanceRule: 'List the whole crew.',
      provider: 'provider',
      noStaff: 'The staff list could not be loaded.',
    },

    consent: {
      typedNote: 'A typed name stands in for the signature.',
      amaNote: 'This is an AMA form. A witness is required.',
    },

    narrative: {
      characters: (n) => `${n} characters`,
    },

    extras: {
      title: 'Optional sections',
      add: 'Add',
    },

    withChart: {
      help: 'Optional. Notes and photos/PDFs added here are saved together with the chart when you submit it.',
      notesHeading: 'Notes',
      noteLabel: 'Note',
      addNote: 'Add note',
      remove: 'Remove',
      attachmentsHeading: 'Attachments',
      chooseFile: 'Add photo or PDF',
      fileHelp: 'JPEG, PNG, HEIC or PDF, up to 10 MB each.',
      noneYet: 'None yet.',
      fileTooLarge: 'That file is over 10 MB.',
      unsupportedType: 'Only JPEG, PNG, HEIC or PDF files can be attached.',
      practiceNote: 'Practice chart: notes and attachments are discarded with it.',
      summary: (n, f) => `${n} note${n === 1 ? '' : 's'}, ${f} attachment${f === 1 ? '' : 's'}`,
    },

    review: {
      title: 'Review and submit',
      help: 'Check what you entered. Submitting saves the chart and it cannot be changed afterward.',
      problems: (n) => `${n} thing${n === 1 ? '' : 's'} to fix before this can be saved`,
      fix: 'Go fix',
      nothingEntered: 'Nothing entered.',
      submit: 'Submit chart',
      submitting: 'Submitting…',
      practiceNote: 'Practice chart: it will be checked and discarded, never saved.',
      boardNote: 'Board members cannot create charts.',
      ready: 'Everything required is filled in.',
    },

    result: {
      savedTitle: 'Chart saved',
      savedBody: (id) => `The chart was saved as number ${id}. It can no longer be edited; corrections are added as notes.`,
      practiceTitle: 'Practice chart checked',
      practiceBody: 'It passed every check and was discarded, as a practice chart should be. Nothing was saved.',
      startAnother: 'Start another chart',
      viewSaved: 'See the saved chart',
      savedChart: 'Saved chart',
      loadingChart: 'Loading the saved chart…',
      couldNotLoad: 'The saved chart could not be loaded.',
      patient: 'Patient',
      visit: 'Visit',
      sections: 'Sections',
      narrative: 'Narrative',
      createdBy: 'Saved by',
      nature: 'Nature of call',
      cause: 'Cause of trauma',
      notAnswered: '—',
    },

    draft: {
      found: (when) => `You have an unfinished chart from ${when}.`,
      resume: 'Resume',
      discard: 'Discard',
      saved: 'Draft saved on this device',
    },

    buttons: {
      next: 'Next',
      back: 'Back',
      add: (what) => `Add ${what}`,
      remove: 'Remove',
      yes: 'Yes',
      no: 'No',
      clear: 'Clear',
      now: 'Now',
      close: 'Close',
    },

    errors: {
      generic: 'Something went wrong.',
      network: 'Could not reach the server. Check the connection and try again.',
      forbidden: 'Check Permissions',
      signedOut: 'Your session ended. Sign in again to submit.',
      server: 'The server had a problem saving this chart. Try again later. If the issue persists, contact management.',
      required: 'Required',
      fieldProblem: 'Check',
    },

    issues: {
      required: 'This is required.',
      age_required: 'Enter a date of birth or an estimated age.',
      invalid_age: 'Enter an age from 0 to 130.',
      invalid_date: 'Enter a real date and time.',
      out_of_range: 'This number is outside the allowed range.',
      invalid_type: 'This is not the right kind of value.',
      too_long: 'This is too long.',
      invalid_option: 'Pick one of the choices.',
      unknown_field: 'The form sent something the server does not know. Tell someone.',
      not_allowed: 'This is not allowed here.',
      not_allowed_with_ama: 'No care can be recorded on an AMA chart.',
      witness_required: 'An AMA form needs a witness.',
      provider_required: 'A clinic chart needs at least one provider or admin on the crew.',
      not_found: 'That person or item could not be found.',
      inactive: 'That account is no longer active.',
      unknown_nature: 'Pick a nature of call.',
      not_allowed_for_call_type: 'This nature of call is only for clinic charts.',
      unknown_call_type: 'Pick clinic or ambulance.',
      invalid: 'This value is not valid.',
      too_many: 'There are too many of these.',
      empty_file: 'That file is empty.',
      file_too_large: 'That file is over 10 MB.',
      unsupported_file_type: 'Only JPEG, PNG, HEIC or PDF files can be attached.',
    },
  },

  es: {
    newChart: 'Nuevo expediente',
    lookUp: 'Buscar',
    loading: 'Cargando…',
    loadFailed: 'No se pudo cargar el formulario.',
    retry: 'Intentar de nuevo',

    role: {
      asTrainee: 'Aprendiz: este es un expediente de práctica. Se revisará y luego se descartará.',
      asBoard: 'Los miembros de la junta no pueden crear expedientes.',
    },

    steps: { type: 'Tipo', call: 'Llamada', patient: 'Paciente', visit: 'Visita', narrative: 'Narrativa', consent: 'Consentimiento', extras: 'Notas y adjuntos', review: 'Revisión' },
    stepOf: (n, total) => `Paso ${n} de ${total}`,

    call: {
      callType: 'Tipo de llamada',
      clinic: 'Clínica',
      ambulance: 'Ambulancia',
      nature: 'Naturaleza de la llamada',
      shortFormTag: 'formulario corto',
      fullChart: 'Mostrar todas las secciones',
      transport: 'Se está transportando al paciente',
      vehicleAccident: 'Fue un accidente de vehículo',
      ama: 'El paciente se retira contra consejo médico (AMA)',
      traumaCause: 'Causa del trauma',
      encounterDate: 'Fecha y hora de la llamada',
      incidentNumber: 'Número de incidente',
      whatThisNeeds: 'Este expediente necesita',
      nothingPicked: 'Elija una naturaleza de la llamada para ver qué necesita el expediente.',
      shortFormNote: 'Formulario corto',
      fullChartNote: 'Mostrar todas las secciones',
    },

    patient: {
      newPatient: 'Paciente nuevo',
      existingPatient: 'Paciente existente',
      patientNumber: 'Número de paciente',
      age: 'Edad',
      ageFromBirth: 'Calculada a partir de la fecha de nacimiento',
      ageRule: 'Se requiere la fecha de nacimiento o una edad estimada',
      unconsciousNote: 'Los pacientes inconscientes y los niños pueden no tener nombre ni datos. Eso está bien.',
      searchLabel: 'Buscar por nombre',
      searchHint: 'Basta con parte del nombre. Se toleran errores de ortografía.',
      searchFailed: 'La búsqueda falló. Inténtelo de nuevo.',
      noMatches: 'No hay ningún paciente con ese nombre. Cambie a Paciente nuevo para agregarlo.',
      matches: 'Pacientes encontrados',
      selected: 'Paciente seleccionado',
    },

    sidebar: {
      callType: 'Tipo de llamada',
      nature: 'Naturaleza de la llamada',
      patient: 'Paciente',
      incident: 'Número de incidente',
      date: 'Fecha',
      times: 'Horas',
      transport: 'Transporte',
      transportQuestion: '¿Transporte?',
      fullChartQuestion: '¿Mostrar todas las secciones?',
      first: 'Nombre',
      last: 'Apellido',
      age: 'Edad',
      crew: 'Equipo',
      ama: 'Se retira contra consejo médico',
      notPicked: '—',
    },

    crew: {
      clinicRule: 'Un expediente de clínica necesita al menos un proveedor o administrador.',
      ambulanceRule: 'Indique a toda la tripulación.',
      provider: 'proveedor',
      noStaff: 'No se pudo cargar la lista de personal.',
    },

    consent: {
      typedNote: 'Un nombre escrito reemplaza la firma.',
      amaNote: 'Este es un formulario AMA. Se requiere un testigo.',
    },

    narrative: {
      characters: (n) => `${n} caracteres`,
    },

    extras: {
      title: 'Secciones opcionales',
      add: 'Agregar',
    },

    withChart: {
      help: 'Opcional. Agregue notas o fotos/PDF aquí y se guardan junto con el expediente al enviarlo.',
      notesHeading: 'Notas',
      noteLabel: 'Nota',
      addNote: 'Agregar nota',
      remove: 'Quitar',
      attachmentsHeading: 'Adjuntos',
      chooseFile: 'Agregar foto o PDF',
      fileHelp: 'JPEG, PNG, HEIC o PDF, hasta 10 MB cada uno.',
      noneYet: 'Ninguno todavía.',
      fileTooLarge: 'Ese archivo pesa más de 10 MB.',
      unsupportedType: 'Solo se pueden adjuntar archivos JPEG, PNG, HEIC o PDF.',
      practiceNote: 'Expediente de práctica: las notas y los adjuntos se descartan con él.',
      summary: (n, f) => `${n} nota${n === 1 ? '' : 's'}, ${f} adjunto${f === 1 ? '' : 's'}`,
    },

    review: {
      title: 'Revisar y enviar',
      help: 'Revise lo que escribió. Al enviar se guarda el expediente y ya no se puede cambiar.',
      problems: (n) => `${n} cosa${n === 1 ? '' : 's'} por corregir antes de poder guardar`,
      fix: 'Ir a corregir',
      nothingEntered: 'No se escribió nada.',
      submit: 'Enviar expediente',
      submitting: 'Enviando…',
      practiceNote: 'Expediente de práctica: se revisará y se descartará, nunca se guardará.',
      boardNote: 'Los miembros de la junta no pueden crear expedientes.',
      ready: 'Todo lo requerido está completo.',
    },

    result: {
      savedTitle: 'Expediente guardado',
      savedBody: (id) => `El expediente se guardó con el número ${id}. Ya no se puede editar; las correcciones se agregan como notas.`,
      practiceTitle: 'Expediente de práctica revisado',
      practiceBody: 'Pasó todas las revisiones y se descartó, como debe ser un expediente de práctica. No se guardó nada.',
      startAnother: 'Comenzar otro expediente',
      viewSaved: 'Ver el expediente guardado',
      savedChart: 'Expediente guardado',
      loadingChart: 'Cargando el expediente guardado…',
      couldNotLoad: 'No se pudo cargar el expediente guardado.',
      patient: 'Paciente',
      visit: 'Visita',
      sections: 'Secciones',
      narrative: 'Narrativa',
      createdBy: 'Guardado por',
      nature: 'Naturaleza de la llamada',
      cause: 'Causa del trauma',
      notAnswered: '—',
    },

    draft: {
      found: (when) => `Tiene un expediente sin terminar de ${when}.`,
      resume: 'Continuar',
      discard: 'Descartar',
      saved: 'Borrador guardado en este dispositivo',
    },

    buttons: {
      next: 'Siguiente',
      back: 'Atrás',
      add: (what) => `Agregar ${what}`,
      remove: 'Quitar',
      yes: 'Sí',
      no: 'No',
      clear: 'Borrar',
      now: 'Ahora',
      close: 'Cerrar',
    },

    errors: {
      generic: 'Algo salió mal.',
      network: 'No se pudo conectar con el servidor. Revise la conexión e intente de nuevo.',
      forbidden: 'Esta persona no tiene permiso para hacer eso.',
      signedOut: 'Su sesión terminó. Inicie sesión de nuevo para enviar.',
      server: 'El servidor tuvo un problema al guardar este expediente. Intente de nuevo y avise si sigue pasando.',
      required: 'Obligatorio',
      fieldProblem: 'Revise esto',
    },

    issues: {
      required: 'Esto es obligatorio.',
      age_required: 'Escriba la fecha de nacimiento o una edad estimada.',
      invalid_age: 'Escriba una edad de 0 a 130.',
      invalid_date: 'Escriba una fecha y hora reales.',
      out_of_range: 'Este número está fuera del rango permitido.',
      invalid_type: 'Este no es el tipo de valor correcto.',
      too_long: 'Esto es demasiado largo.',
      invalid_option: 'Elija una de las opciones.',
      unknown_field: 'El formulario envió algo que el servidor no conoce. Avise.',
      not_allowed: 'Esto no está permitido aquí.',
      not_allowed_with_ama: 'No se puede registrar atención en un expediente AMA.',
      witness_required: 'Un formulario AMA necesita un testigo.',
      provider_required: 'Un expediente de clínica necesita al menos un proveedor o administrador en la tripulación.',
      not_found: 'No se encontró esa persona o elemento.',
      inactive: 'Esa cuenta ya no está activa.',
      unknown_nature: 'Elija una naturaleza de la llamada.',
      not_allowed_for_call_type: 'Esta naturaleza de la llamada es solo para expedientes de clínica.',
      unknown_call_type: 'Elija clínica o ambulancia.',
      invalid: 'Este valor no es válido.',
      too_many: 'Hay demasiados de estos.',
      empty_file: 'Ese archivo está vacío.',
      file_too_large: 'Ese archivo pesa más de 10 MB.',
      unsupported_file_type: 'Solo se pueden adjuntar archivos JPEG, PNG, HEIC o PDF.',
    },
  },
}
