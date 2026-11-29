// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the English and Spanish name of every nature of call for cross 
// referencing with the database. 

import type { NatureOfCall } from "./Chart.js";

export interface Label {
  en: string;
  es: string;
}

export const NATURE_LABELS: Record<NatureOfCall, Label> = {
  bp_check: { en: "B/P check", es: "Control de presión arterial" },
  injection: { en: "Injection", es: "Inyección" },
  cardiac: { en: "Cardiac", es: "Cardíaco" },
  ob: { en: "OB", es: "Obstetricia" },
  pulmonary: { en: "Pulmonary", es: "Pulmonar" },
  trauma: { en: "Trauma", es: "Trauma" },
  minor_wound: { en: "Minor wound", es: "Herida menor" },
  suture_removal: { en: "Suture removal", es: "Retiro de suturas" },
  significant_injury_or_illness: {
    en: "Significant injury or illness",
    es: "Lesión o enfermedad significativa",
  },
  medical_other: { en: "Medical other", es: "Otro problema médico" },
  abd_pain: { en: "Abd pain", es: "Dolor abdominal" },
  stroke: { en: "Stroke", es: "Accidente cerebrovascular" },
  cardiac_arrest_death: { en: "Cardiac arrest/Death", es: "Paro cardíaco/Muerte" },
  seizure: { en: "Seizure", es: "Convulsión" },
  diabetic_problem: { en: "Diabetic problem", es: "Problema diabético" },
  mental_health: { en: "Mental health", es: "Salud mental" },
  drugs_alcohol: { en: "Drugs/Alcohol", es: "Drogas/Alcohol" },
  wound_check: { en: "Wound check", es: "Revisión de la herida" },
  nausea_vomiting: { en: "Nausea/Vomiting", es: "Náuseas/vómitos" },
  heat_injury: { en: "Heat injury", es: "Lesión por calor" },
  cold_injury: { en: "Cold injury", es: "Lesión por frío" },
};
