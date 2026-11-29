// Author(s): Kaitlyn Clevidence
// Started: 11-12-2026
// Updated: 11-24-2026
// P5: MVP
// Purpose: the section registry. The single list of which sections exist,
// which table each maps to, and when each is required.
// Required sections depend on five inputs: call type, nature of call, the
// transport checkbox, the full-chart checkbox, and AMA (an AMA chart needs
// only the AMA form) plus the vehicle accident checkbox (ambulance only).

import type { CallType, ChartSections, NatureOfCall } from "./Chart.js";

export type SectionKey = "clinic" | "ambulance" | keyof ChartSections;
export type Requirement =
  | "always"
  | "never"
  | "if_transport"
  | "if_vehicle_accident"
  | readonly NatureOfCall[]; 

export interface SectionRule {
  table: string; 
  cardinality: "one" | "many";
  call_types: readonly CallType[]; 
  short_form: Requirement; 
  full_chart: Requirement; 
}

// Natures that have a short clinic form. The user can still tick
// "full chart" to get everything.
export const SHORT_FORM_NATURES: readonly NatureOfCall[] = [
  "bp_check",
  "injection",
  "minor_wound",
  "suture_removal",
  "abd_pain",
  "mental_health",
  "drugs_alcohol",
  "diabetic_problem",
  "wound_check",
  "nausea_vomiting",
];

// Natures only the clinic sees.
export const CLINIC_ONLY_NATURES: readonly NatureOfCall[] = [
  "bp_check",
  "injection",
  "minor_wound",
  "suture_removal",
];

export function naturesCallTypes(nature: NatureOfCall): CallType[] {
  return CLINIC_ONLY_NATURES.includes(nature) ? ["clinic"] : ["clinic", "ambulance"];
}

export function natureAllowedOn(callType: CallType, nature: NatureOfCall): boolean {
  return naturesCallTypes(nature).includes(callType);
}

export interface FormOptions {
  transport: boolean; 
  full_chart: boolean; 
  vehicle_accident?: boolean; 
  ama?: boolean; 
}

export const SECTION_REGISTRY = {
  clinic: {
    table: "clinic_visits",
    cardinality: "one",
    call_types: ["clinic"],
    short_form: "always",
    full_chart: "always",
  },
  ambulance: {
    table: "ambulance_calls",
    cardinality: "one",
    call_types: ["ambulance"],
    short_form: "always",
    full_chart: "always",
  },
  crew: {
    table: "chart_crew",
    cardinality: "many",
    call_types: ["clinic", "ambulance"],
    short_form: "always",
    full_chart: "always",
  },
  vehicle_accident: {
    table: "vehicle_accident",
    cardinality: "one",
    call_types: ["ambulance"],
    short_form: "never",
    full_chart: "if_vehicle_accident",
  },
  chart_patient_info: {
    table: "chart_patient_info",
    cardinality: "one",
    call_types: ["clinic", "ambulance"],
    short_form: [
      "injection", "abd_pain", "mental_health", "drugs_alcohol",
      "diabetic_problem", "nausea_vomiting",
    ],
    full_chart: "always",
  },
  vitals: {
    table: "vitals",
    cardinality: "many",
    call_types: ["clinic", "ambulance"],
    short_form: [
      "bp_check", "abd_pain", "mental_health", "drugs_alcohol",
      "diabetic_problem", "nausea_vomiting",
    ],
    full_chart: "always",
  },
  medications_given: {
    table: "medications_given",
    cardinality: "many",
    call_types: ["clinic", "ambulance"],
    short_form: ["injection", "diabetic_problem"],
    full_chart: ["injection", "diabetic_problem"],
  },
  wound_care: {
    table: "wound_care",
    cardinality: "one",
    call_types: ["clinic", "ambulance"],
    short_form: ["minor_wound", "suture_removal", "wound_check"],
    full_chart: ["minor_wound", "suture_removal", "wound_check"],
  },
  obstetrics: {
    table: "obstetrics",
    cardinality: "one",
    call_types: ["clinic", "ambulance"],
    short_form: "never",
    full_chart: ["ob"],
  },
  transport: {
    table: "transports",
    cardinality: "one",
    call_types: ["clinic", "ambulance"],
    short_form: "if_transport",
    full_chart: "if_transport",
  },
  consent_forms: {
    table: "chart_forms",
    cardinality: "many",
    call_types: ["clinic", "ambulance"],
    short_form: "always",
    full_chart: "always",
  },
  // TODO: whether procedures and fluids are ever required is undecided.
  // "never" means they can be saved but are not forced on the form.
  procedures_performed: {
    table: "procedures_performed",
    cardinality: "many",
    call_types: ["clinic", "ambulance"],
    short_form: "never",
    full_chart: "never",
  },
  fluid_intake_output: {
    table: "fluid_intake_output",
    cardinality: "many",
    call_types: ["clinic", "ambulance"],
    short_form: "never",
    full_chart: "never",
  },
  physical_exam: {
    table: "physical_exam",
    cardinality: "many",
    call_types: ["clinic", "ambulance"],
    short_form: ["abd_pain"],
    full_chart: ["abd_pain"],
  },
  assessments: {
    table: "assessments",
    cardinality: "one",
    call_types: ["clinic", "ambulance"],
    short_form: "never",
    full_chart: "never",
  },
} as const satisfies Record<SectionKey, SectionRule>;

const RULES: Record<SectionKey, SectionRule> = SECTION_REGISTRY;
const KEYS = Object.keys(RULES) as SectionKey[];

export function usesFullChart(
  callType: CallType,
  nature: NatureOfCall,
  chosenFullChart: boolean
): boolean {
  if (callType === "ambulance") return true;
  if (!SHORT_FORM_NATURES.includes(nature)) return true;
  return chosenFullChart;
}

function isRequired(
  rule: Requirement,
  nature: NatureOfCall,
  options: FormOptions
): boolean {
  if (rule === "always") return true;
  if (rule === "never") return false;
  if (rule === "if_transport") return options.transport;
  if (rule === "if_vehicle_accident") return options.vehicle_accident ?? false;
  return rule.includes(nature);
}

export function allowedSections(callType: CallType): SectionKey[] {
  return KEYS.filter((k) => RULES[k].call_types.includes(callType));
}

export function requiredSections(
  callType: CallType,
  nature: NatureOfCall,
  options: FormOptions
): SectionKey[] {
  if (options.ama) return ["consent_forms"];

  const tier = usesFullChart(callType, nature, options.full_chart)
    ? "full_chart"
    : "short_form";
  return allowedSections(callType).filter((k) =>
    isRequired(RULES[k][tier], nature, options)
  );
}
