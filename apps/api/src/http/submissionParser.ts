// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: turns the JSON a form sends when a chart is submitted into a typed
// chart, or specifies any issues

import type { Issue } from "../services/errors.js";
import type { ChartSubmission } from "../services/ChartService.js";

// ---- field descriptions ----
type Kind =
  | "string"
  | "int" 
  | "uint" 
  | "number" 
  | "boolean"
  | "datetime" 
  | "date" 
  | "json"; 

interface Field {
  kind: Kind | { enum: readonly string[] } | { list: readonly string[] };
  required?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
}

type ObjectSpec = Record<string, Field>;

const UINT_MAX = 4294967295; 

const str = (maxLength?: number, required = false): Field => 
  ({ kind: "string", maxLength, required });
const uint = (required = false, max = UINT_MAX, min = 0): Field => 
  ({ kind: "uint", required, max, min });
const dec = (max: number): Field => ({ kind: "number", min: 0, max });
const bool: Field = { kind: "boolean" };
const dt = (required = false): Field => ({ kind: "datetime", required });
const oneOf = (values: readonly string[], required = false): Field => 
  ({ kind: { enum: values }, required });
const listOf = (values: readonly string[]): Field => 
  ({ kind: { list: values } });

const CLINIC: ObjectSpec = {
  intake_time: dt(),
  discharge_time: dt(),
  reason_for_visit: str(20000),
  discharge_instructions: str(20000),
};

const AMBULANCE: ObjectSpec = {
  call_category: oneOf(["scene", "transfer"], true),
  incident_location: str(255),
  incident_location_type: oneOf([
    "home", "street_highway", "public_place", "workplace", "school",
    "healthcare_facility", "recreation", "other",
  ]),
  incident_address: str(255),
  mass_casualty_incident: bool,
  patient_count: uint(),
  agencies: str(255),
  disposition: str(100),
  unit_number: str(50),
  triage_color: str(50),
  care_level: str(50),
  dispatch_at: dt(),
  enroute_at: dt(),
  arrive_scene_at: dt(),
  patient_contact_at: dt(),
  depart_scene_at: dt(),
};

const NEW_PATIENT: ObjectSpec = {
  first_name: str(100),
  last_name: str(100),
  estimated_age: { kind: "int", min: 0, max: 130 },
  phone: str(50),
  email: str(255),
  home_address: str(255),
  birth_date: { kind: "date" },
  gender: str(1),
};

const SECTIONS: Record<string, { many: boolean; fields: ObjectSpec }> = {
  crew: { many: true, fields: { user_id: uint(true), role_on_call: str(50) } },
  vehicle_accident: {
    many: false,
    fields: {
      type: oneOf(["auto_into_object", "auto_into_auto", "motorcycle", "atv", 
        "boat", "aviation"]),
      impact: listOf(["head_on", "side", "rear", "roll_over"]),
      estimated_speed: uint(),
      safety_equipment: listOf(["none", "seatbelt", "helmet", 
        "airbags_deployed", "protective_clothing", "life_preserver"]),
      ejection: bool,
    },
  },
  chart_patient_info: {
    many: false,
    fields: {
      weight: dec(9999.9),
      classification: oneOf(["adult", "senior_adult", "pediatric", "neonatal"]),
      braslow_color: oneOf(["Gray", "Pink", "Red", "Yellow", "Purple", "White", 
        "Blue", "Orange", "Green"]),
      history_given_by: listOf(["patient", "family", "other"]),
      history_of_present_illness: str(20000),
      medication_allergies: str(20000),
      immunizations: str(20000),
      past_medical_history: str(20000),
      regular_medicines: str(20000),
      alcohol_use: str(20000),
      drug_use: str(20000),
      invasive_airway_indications: str(20000),
    },
  },
  vitals: {
    many: true,
    fields: {
      recorded_at: dt(true),
      heart_rate: uint(),
      respiratory_rate: uint(),
      systolic_bp: uint(),
      diastolic_bp: uint(),
      spo2: uint(),
      etco2: uint(),
      gcs_eyes: uint(),
      gcs_motor: uint(),
      gcs_verbal: uint(),
      temperature: dec(999.9),
      pain: uint(),
      responsiveness: oneOf(["alert", "verbal", "pain", "unresponsive"]),
      rass: { kind: "int", min: -5, max: 4 },
      mean_arterial_pressure: uint(),
      bp_method: str(50),
      heart_rate_method: str(50),
      ecg: str(100),
      blood_glucose: uint(),
    },
  },
  medications_given: {
    many: true,
    fields: {
      medication_name: str(100, true),
      dose: dec(999999.99),
      unit: str(25),
      route: str(50),
      is_infusion: bool,
      infusion_rate: dec(999999.99),
      infusion_rate_unit: str(25),
      infusion_stopped_at: dt(),
      given_at: dt(true),
      given_by: uint(),
      ordered_by: str(50),
      results: str(20000),
      complications: str(20000),
    },
  },
  wound_care: {
    many: false,
    fields: {
      injury_occurred_at: dt(),
      wound_location: str(50),
      wound_type: str(50),
      wound_size: str(50),
      wound_treatment: str(255),
      wound_appearance: str(50),
      suture_location: str(50),
      suture_date_placed: dt(),
      sutures_removed: uint(),
    },
  },
  obstetrics: {
    many: false,
    fields: {
      gravida: uint(),
      para: uint(),
      abortion: uint(),
      due_date: { kind: "date" },
      gestation: uint(),
      vaginal_bleeding: bool,
      contraction_onset: dt(),
      frequency: uint(),
      duration: uint(),
      bag_of_water_ruptured: bool,
      feels_baby_moving: bool,
      delivery_time: dt(),
      placenta_delivered: bool,
      baby_sex: str(1),
      born: oneOf(["alive", "dead"]),
      apgar_1min: uint(),
      apgar_5min: uint(),
      apgar_10min: uint(),
    },
  },
  transport: {
    many: false,
    fields: {
      destination: str(100),
      in_transport_at: dt(),
      arrive_destination_at: dt(),
      transfer_of_care_at: dt(),
      transferred_to_doctor: str(100),
    },
  },
  procedures_performed: {
    many: true,
    fields: {
      procedure_code: str(50, true),
      performed_at: dt(true),
      performed_by: uint(true),
      details: { kind: "json" },
      notes: str(20000),
    },
  },
  fluid_intake_output: {
    many: true,
    fields: {
      kind: oneOf(["bleeding", "iv fluids", "oral fluids", "vomit"], true),
      phase: oneOf(["pre transport", "transport"], true),
      amount: uint(true),
    },
  },
  physical_exam: {
    many: true,
    fields: {
      region: oneOf(
        ["skin", "mental", "neurological", "head", "neck", "chest", "abdomen", 
          "pelvis", "back", "upper_arm", "lower_arm", "hand_wrist", "upper_leg",
           "lower_leg", "ankle_foot"],
        true
      ),
      side: oneOf(["none", "left", "right"]),
      finding: str(50, true),
    },
  },
  assessments: {
    many: false,
    fields: {
      pulse_strength: oneOf(["normal", "weak", "absent", "bounding"]),
      pulse_rate: oneOf(["regular", "irregular"]),
      burn_calculation: dec(999.99),
      stroke_time: dt(),
      stroke_facial_droop: bool,
      stroke_arm_drift: bool,
      stroke_abnormal_speech: bool,
      extra_findings: str(20000),
    },
  },
  consent_forms: {
    many: true,
    fields: {
      form_type: oneOf(["consent", "ama"], true),
      language: oneOf(["en", "es"], true),
      signer_name: str(100, true),
      signed_at: dt(true),
      text_version: uint(true, UINT_MAX, 1),
      signature_key: str(255),
      witness_name: str(100),
      witness_signed_at: dt(),
      witness_signature_key: str(255),
    },
  },
};

export const PARSED_SECTION_KEYS = Object.keys(SECTIONS);

const OPTIONS: ObjectSpec = { transport: bool, full_chart: bool, vehicle_accident: bool };

export const FIELD_TABLES = {
  clinic: CLINIC,
  ambulance: AMBULANCE,
  new_patient: NEW_PATIENT,
  options: OPTIONS,
  sections: SECTIONS,
} as const;
export type { Field as FieldSpec };

// ---- the same tables as plain JSON for the form ----
export interface FieldDescription {
  type: "string" | "int" | "uint" | "number" | "boolean" | "datetime" | "date" |
    "json" | "choice" | "choices";
  values?: string[]; 
  required: boolean;
  min?: number;
  max?: number;
  max_length?: number;
}

export interface FieldDescriptions {
  clinic: Record<string, FieldDescription>;
  ambulance: Record<string, FieldDescription>;
  new_patient: Record<string, FieldDescription>;
  options: Record<string, FieldDescription>;
  sections: Record<string, { many: boolean; fields: Record<string, 
    FieldDescription> }>;
}

function describe(fields: ObjectSpec): Record<string, FieldDescription> {
  const out: Record<string, FieldDescription> = {};
  for (const [name, f] of Object.entries(fields)) {
    const kind = f.kind;
    const d: FieldDescription = { 
      type: "string", required: Boolean(f.required) 
    };
    if (typeof kind === "object" && "enum" in kind) {
      d.type = "choice";
      d.values = [...kind.enum];
    } else if (typeof kind === "object" && "list" in kind) {
      d.type = "choices";
      d.values = [...kind.list];
    } else {
      d.type = kind;
    }
    const min = f.min ?? (kind === "uint" ? 0 : undefined);
    if (min !== undefined) d.min = min;
    if (f.max !== undefined) d.max = f.max;
    if (f.maxLength !== undefined) d.max_length = f.maxLength;
    out[name] = d;
  }
  return out;
}

export function describeFields(): FieldDescriptions {
  return {
    clinic: describe(CLINIC),
    ambulance: describe(AMBULANCE),
    new_patient: describe(NEW_PATIENT),
    options: describe(OPTIONS),
    sections: Object.fromEntries(
      Object.entries(SECTIONS).map(([name, s]) => [name, { many: s.many, 
        fields: describe(s.fields) }])
    ),
  };
}

// ---- parsing ----

// "2026-11-28" is a calendar date, not a moment. It becomes noon on that day in
// local time, so no time zone can move it to the day before or after.
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

function parseDate(text: string, dateOnlyAllowed: boolean): Date | undefined {
  const dateOnly = DATE_ONLY.exec(text);
  if (dateOnly) {
    if (!dateOnlyAllowed) return undefined;
    const [, y, m, d] = dateOnly.map(Number);
    const date = new Date(y, m - 1, d, 12, 0, 0);
    return date.getFullYear() === y && date.getMonth() === m - 1 && 
      date.getDate() === d ? date : undefined;
  }
  if (!DATE_TIME.test(text)) return undefined;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

class Parser {
  readonly issues: Issue[] = [];

  add(field: string, code: string, message: string) {
    this.issues.push({ field, code, message });
  }

  value(raw: unknown, spec: Field, path: string): unknown {
    const kind = spec.kind;

    if (typeof kind === "object" && "enum" in kind) {
      if (typeof raw !== "string" || !kind.enum.includes(raw)) {
        this.add(path, "invalid_option", `${path} must be one of: 
          ${kind.enum.join(", ")}`);
        return undefined;
      }
      return raw;
    }
    if (typeof kind === "object" && "list" in kind) {
      if (!Array.isArray(raw) || raw.some((v) => typeof v !== "string" ||
        !kind.list.includes(v))) {
        this.add(path, "invalid_option", `${path} must be a list of: 
          ${kind.list.join(", ")}`);
        return undefined;
      }
      return raw;
    }

    switch (kind) {
      case "string":
        if (typeof raw !== "string") { 
          this.add(path, "invalid_type", `${path} must be text`); 
          return undefined; 
        }
        if (spec.maxLength !== undefined && raw.length > spec.maxLength) {
          this.add(path, "too_long", `${path} can be at most ${spec.maxLength} 
            characters`);
          return undefined;
        }
        if (spec.required && raw.trim() === "") { 
          this.add(path, "required", `${path} is required`); 
          return undefined; 
        }
        return raw;
      case "int":
      case "uint":
        if (typeof raw !== "number" || !Number.isInteger(raw)) {
          this.add(path, "invalid_type", `${path} must be a whole number`);
          return undefined;
        }
        return this.range(raw, spec, path);
      case "number":
        if (typeof raw !== "number" || !Number.isFinite(raw)) {
          this.add(path, "invalid_type", `${path} must be a number`);
          return undefined;
        }
        return this.range(raw, spec, path);
      case "boolean":
        if (typeof raw !== "boolean") { 
          this.add(path, "invalid_type", `${path} must be true or false`); 
          return undefined; 
        }
        return raw;
      case "datetime":
      case "date": {
        const date = typeof raw === "string" ? parseDate(raw, kind === "date") :
          undefined;
        if (!date) { 
          this.add(path, "invalid_date", `${path} must be a valid 
          ${kind === "date" ? "date or date and time" : "date and time"}`); 
          return undefined; 
        }
        return date;
      }
      case "json":
        return raw;
    }
  }

  range(n: number, spec: Field, path: string): number | undefined {
    const min = spec.min ?? (spec.kind === "uint" ? 0 : undefined);
    if (min !== undefined && n < min) { 
      this.add(path, "out_of_range", `${path} 
      must be ${min} or more`); 
      return undefined; 
    }
    if (spec.max !== undefined && n > spec.max) { 
      this.add(path, "out_of_range", `${path} must be ${spec.max} or less`); 
      return undefined; 
    }
    return n;
  }

  // An object against its field table: no unknown fields, required fields
  // present, every present field the right kind. null counts as "left empty".
  object(raw: unknown, fields: ObjectSpec, path: string): Record<string, unknown> | undefined {
    if (!isPlainObject(raw)) {
      this.add(path, "invalid_type", `${path} must be an object`);
      return undefined;
    }
    const out: Record<string, unknown> = {};
    const at = (key: string) => (path === "" ? key : `${path}.${key}`);
    for (const key of Object.keys(raw)) {
      if (!(key in fields)) 
        this.add(at(key), "unknown_field", `${at(key)} is not a field`);
    }
    for (const [key, spec] of Object.entries(fields)) {
      const value = raw[key];
      if (value === undefined || value === null) {
        if (spec.required) 
          this.add(at(key), "required", `${at(key)} is required`);
        continue;
      }
      const parsed = this.value(value, spec, at(key));
      if (parsed !== undefined) out[key] = parsed;
    }
    return out;
  }
}

export type ParseResult =
  | { ok: true; value: ChartSubmission }
  | { ok: false; issues: Issue[] };

export function parseSubmission(body: unknown): ParseResult {
  const p = new Parser();

  if (!isPlainObject(body)) {
    p.add("body", "invalid_type", "The chart must be a JSON object");
    return { ok: false, issues: p.issues };
  }

  const known = new Set([
    "call_type", "nature_of_call", "encounter_date", "narrative", "trauma_cause_id",
    "incident_number", "patient", "clinic", "ambulance", "sections", "options",
  ]);
  for (const key of Object.keys(body)) {
    if (key === "created_by") {
      p.add("created_by", "not_allowed", "created_by is set by the server from who is logged in");
    } else if (!known.has(key)) {
      p.add(key, "unknown_field", `${key} is not a field`);
    }
  }

  const top = p.object(
    {
      call_type: body.call_type,
      nature_of_call: body.nature_of_call,
      encounter_date: body.encounter_date,
      narrative: body.narrative,
      trauma_cause_id: body.trauma_cause_id,
      incident_number: body.incident_number,
    },
    {
      call_type: oneOf(["clinic", "ambulance"], true),
      nature_of_call: str(50, true),
      encounter_date: dt(true),
      narrative: str(60000),
      trauma_cause_id: uint(false),
      incident_number: str(50),
    },
    ""
  );

  // patient: either an existing patient or the details of a new one
  let patient: Record<string, unknown> | undefined;
  const rawPatient = body.patient;
  if (!isPlainObject(rawPatient)) {
    p.add("patient", "required", "patient is required");
  } else if ("patient_id" in rawPatient) {
    for (const key of Object.keys(rawPatient)) {
      if (key !== "patient_id") p.add(`patient.${key}`, "unknown_field", `patient.${key} is not a field`);
    }
    const id = p.value(rawPatient.patient_id, uint(true, UINT_MAX, 1), "patient.patient_id");
    if (id !== undefined) patient = { patient_id: id };
  } else if ("new_patient" in rawPatient) {
    for (const key of Object.keys(rawPatient)) {
      if (key !== "new_patient") p.add(`patient.${key}`, "unknown_field", `patient.${key} is not a field`);
    }
    const created = p.object(rawPatient.new_patient, NEW_PATIENT, "patient.new_patient");
    if (created) patient = { new_patient: created };
  } else {
    p.add("patient", "invalid_type", "patient must have patient_id or new_patient");
  }

  // the call-type block
  let clinic: Record<string, unknown> | undefined;
  let ambulance: Record<string, unknown> | undefined;
  if (body.clinic !== undefined && body.clinic !== null) clinic = p.object(body.clinic, CLINIC, "clinic");
  if (body.ambulance !== undefined && body.ambulance !== null) ambulance = p.object(body.ambulance, AMBULANCE, "ambulance");

  // sections
  const sections: Record<string, unknown> = {};
  if (body.sections !== undefined && body.sections !== null) {
    if (!isPlainObject(body.sections)) {
      p.add("sections", "invalid_type", "sections must be an object");
    } else {
      for (const [key, raw] of Object.entries(body.sections)) {
        const section = SECTIONS[key];
        if (!section) {
          p.add(`sections.${key}`, "unknown_field", `sections.${key} is not a section`);
          continue;
        }
        if (raw === undefined || raw === null) continue;
        const path = `sections.${key}`;
        if (section.many) {
          if (!Array.isArray(raw)) { p.add(path, "invalid_type", `${path} must be a list`); continue; }
          const rows = raw.map((row, i) => p.object(row, section.fields, `${path}.${i}`));
          sections[key] = rows.filter((r) => r !== undefined);
        } else {
          const one = p.object(raw, section.fields, path);
          if (one) sections[key] = one;
        }
      }
    }
  }

  let options: Record<string, unknown> | undefined;
  if (body.options !== undefined && body.options !== null) options = 
    p.object(body.options, OPTIONS, "options");
  if (p.issues.length > 0) return { ok: false, issues: p.issues };

  const value = {
    ...top,
    patient,
    ...(clinic ? { clinic } : {}),
    ...(ambulance ? { ambulance } : {}),
    sections,
    ...(options ? { options } : {}),
  } as unknown as ChartSubmission;
  return { ok: true, value };
}
