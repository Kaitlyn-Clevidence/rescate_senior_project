// Author(s): Sophia Koshy  
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
//Purpose: the text of the dashboard screens, in English and Spanish

export type Language = "en" | "es";

export const LANGUAGES: Language[] = ["en", "es"];
export const DEFAULT_LANGUAGE: Language = "en";

export interface Copy {
  title: string;
  subtitle: string;
  language: { label: string; en: string; es: string };
  filters: { from: string; to: string; reset: string };
  /** e.g. "Showing 2026-11-23 to 2026-11-29" */
  showingRange: (start: string, end: string) => string;
  common: {
    loading: string;
    noData: string;
    // exportCsv: string;
    // exportPdf: string;
    // exporting: string;
    // exportFailed: string;
    retry: string;
  };
  errors: {
    invalidRange: string;
    // generic: string;
    network: string;
  };
  natureOfCall: {
    title: string;
    description: string;
    labelHeader: string;
    countHeader: string;
    /** Replaces the backend's "Unspecified" bucket. */
    unspecified: string;
    total: (n: string) => string;
  };
  ambulance: {
    title: string;
    description: string;
    phaseHeader: string;
    minutesHeader: string;
    /** Same order as the backend: dispatch->enroute, enroute->arrive, arrive->contact, contact->depart. */
    phases: [string, string, string, string];
    runs: (n: string) => string;
  };
  providerTime: {
    title: string;
    description: string;
    dateHeader: string;
    averageHeader: string;
    visitsHeader: string;
    overall: (minutes: string) => string;
    noCompleted: string;
  };
  traffic: {
    title: string;
    description: string;
    total: string;
    dayHeader: string;
    countHeader: string;
  };
}

const en: Copy = {
  title: "Statistics Dashboard",
  subtitle: "Calls, ambulance response and clinic activity",
  language: { label: "Language", en: "English", es: "Español" },
  filters: { from: "From", to: "To", reset: "Last 7 days" },
  showingRange: (start, end) => `Showing ${start} to ${end}`,
  common: {
    loading: "Loading…",
    noData: "No data for this date range.",
    // exportCsv: "CSV",
    // exportPdf: "PDF",
    // exporting: "Exporting…",
    // exportFailed: "Export failed. Please try again.",
    retry: "Retry",
  },
  errors: {
    invalidRange: "The start date must be on or before the end date, and the range can be at most 366 days.",
    //generic: "Something went wrong loading the dashboard. Try again.",
    network: "Could not reach the server. Check your connection and try again.",
  },
  natureOfCall: {
    title: "Nature of call",
    description: "Number of calls by nature of call",
    labelHeader: "Nature of call",
    countHeader: "Calls",
    unspecified: "Unspecified",
    total: (n) => `${n} calls total`,
  },
  ambulance: {
    title: "Ambulance average times",
    description: "Average minutes for each phase of a call",
    phaseHeader: "Phase",
    minutesHeader: "Average minutes",
    phases: [
      "Dispatched to enroute",
      "Enroute to arrival",
      "Arrival to patient contact",
      "Patient contact to departure",
    ],
    runs: (n) => `${n} runs`,
  },
  providerTime: {
    title: "Average provider time",
    description: "Average minutes from check-in to discharge, admission or transfer",
    dateHeader: "Date",
    averageHeader: "Average minutes",
    visitsHeader: "Completed visits",
    overall: (minutes) => `Overall average: ${minutes} min`,
    noCompleted: "No completed visits in this range.",
  },
  traffic: {
    title: "Total patient traffic",
    description: "Patients checked in during the selected dates",
    total: "Total patients",
    dayHeader: "Date",
    countHeader: "Patients",
  },
};

const es: Copy = {
  title: "Panel de estadísticas",
  subtitle: "Llamadas, respuesta de ambulancias y actividad de la clínica",
  language: { label: "Idioma", en: "English", es: "Español" },
  filters: { from: "Desde", to: "Hasta", reset: "Últimos 7 días" },
  showingRange: (start, end) => `Mostrando del ${start} al ${end}`,
  common: {
    loading: "Cargando…",
    noData: "No hay datos para este rango de fechas.",
    // exportCsv: "CSV",
    // exportPdf: "PDF",
    // exporting: "Exportando…",
    // exportFailed: "Error al exportar. Inténtelo de nuevo.",
    retry: "Reintentar",
  },
  errors: {
    invalidRange:
      "La fecha de inicio debe ser anterior o igual a la fecha final, y el rango puede ser de 366 días como máximo.",
    //generic: "Ocurrió un problema al cargar el panel.",
    network: "No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.",
  },
  natureOfCall: {
    title: "Naturaleza de la llamada",
    description: "Número de llamadas por naturaleza de la llamada",
    labelHeader: "Naturaleza de la llamada",
    countHeader: "Llamadas",
    unspecified: "Sin especificar",
    total: (n) => `${n} llamadas en total`,
  },
  ambulance: {
    title: "Tiempos promedio de ambulancia",
    description: "Minutos promedio de cada fase de una llamada",
    phaseHeader: "Fase",
    minutesHeader: "Minutos promedio",
    phases: [
      "Despacho a en camino",
      "En camino a llegada",
      "Llegada a contacto con el paciente",
      "Contacto con el paciente a salida",
    ],
    runs: (n) => `${n} servicios`,
  },
  providerTime: {
    title: "Tiempo promedio con el proveedor",
    description: "Minutos promedio desde el registro hasta el alta, ingreso o traslado",
    dateHeader: "Fecha",
    averageHeader: "Minutos promedio",
    visitsHeader: "Visitas completadas",
    overall: (minutes) => `Promedio general: ${minutes} min`,
    noCompleted: "No hay visitas completadas en este rango.",
  },
  traffic: {
    title: "Total de pacientes atendidos",
    description: "Pacientes registrados durante las fechas seleccionadas",
    total: "Total de pacientes",
    dayHeader: "Fecha",
    countHeader: "Pacientes",
  },
};

export const copy: Record<Language, Copy> = { en, es };