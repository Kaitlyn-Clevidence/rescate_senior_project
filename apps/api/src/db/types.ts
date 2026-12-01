//  Author(s): Kaitlyn Clevidence, Isabel Sullivan
//  P5: MVP
//  Purpose: Kysely types for every table in migrations 0001 to 0009, including
//  the login and invite tables (user_tokens) from 0004. 0004 is from the
//  12-user-registration branch and is merged here now.
//  Conventions (mysql2 defaults):
//   - BOOLEAN columns arrive as 0/1
//   - DECIMAL columns arrive as strings (see NullableDecimal below)
//   - SET columns arrive as comma-separated strings; repositories convert to arrays
//   - JSON columns arrive already parsed

import type { ColumnType, Generated } from "kysely";

// DECIMAL: read as string, write as number or string
type NullableDecimal = ColumnType<
  string | null,
  number | string | null | undefined,
  number | string | null
>;
type GeneratedDecimal = ColumnType<string, number | string | undefined, number | string>;

export type CallType = "clinic" | "ambulance";
export type Role = "admin" | "provider" | "board" | "trainee";
export type Language = "en" | "es";
export type IncidentLocationType =
  | "home" | "street_highway" | "public_place" | "workplace" | "school"
  | "healthcare_facility" | "recreation" | "other";
export type Responsiveness = "alert" | "verbal" | "pain" | "unresponsive"; // AVPU

// ---- 0001 ----
export interface PatientsTable {
  patient_id: Generated<number>;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  home_address: string | null;
  birth_date: Date | null;
  gender: string | null;
  estimated_age: number | null; // added in 0006 (draft)
}

export interface ChartsTable {
  chart_id: Generated<number>;
  chart_uuid: string | null;
  legacy_chart_id: number | null;
  incident_number: string | null;
  patient_id: number;
  trauma_cause_id: number | null;
  created_by: number | null;
  nature_of_call: string;
  call_type: CallType;
  encounter_date: Date;
  is_completed: Generated<number>;
  form_version: Generated<number>;
  needs_review: Generated<number>;
  created_at: Generated<Date>;
  submitted_at: Date | null;
  narrative: string | null; // added in 0005 (is_practice was dropped there)
}

// ---- 0002 ----
export interface AmbulanceCallsTable {
  chart_id: number;
  incident_location: string | null; // added in 0003
  incident_location_type: IncidentLocationType | null; // added in 0005
  incident_address: string | null;  // added in 0003
  call_category: "scene" | "transfer";
  mass_casualty_incident: Generated<number>;
  patient_count: number | null;
  agencies: string | null;
  disposition: string | null;
  unit_number: string | null;
  triage_color: string | null;
  care_level: string | null;
  dispatch_at: Date | null;
  enroute_at: Date | null;
  arrive_scene_at: Date | null;
  patient_contact_at: Date | null;
  depart_scene_at: Date | null;
}

export interface ClinicVisitsTable {
  chart_id: number;
  intake_time: Date | null;
  discharge_time: Date | null;
  reason_for_visit: string | null;
  discharge_instructions: string | null;
}

export interface VitalsTable {
  vital_id: Generated<number>;
  chart_id: number;
  recorded_at: Date;
  heart_rate: number | null;
  respiratory_rate: number | null;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  spo2: number | null;
  etco2: number | null;
  gcs_eyes: number | null;
  gcs_motor: number | null;
  gcs_verbal: number | null;
  temperature: NullableDecimal;
  pain: number | null;
  // added in 0005
  responsiveness: Responsiveness | null;
  rass: number | null; // -5 to +4
  mean_arterial_pressure: number | null;
  bp_method: string | null;
  heart_rate_method: string | null;
  ecg: string | null;
  blood_glucose: number | null; // mg/dL; added in 0006 (draft)
}

export interface NotesTable {
  note_id: Generated<number>;
  chart_id: number;
  user_id: number | null;
  note: string;
  reason: string; // added in 0005: why the addendum was added
  date_added: Generated<Date>;
}

export interface AttachmentsTable {
  attachment_id: Generated<number>;
  attachment_uuid: string;
  chart_id: number;
  storage_key: string;
  file_type: string | null;
  original_name: string | null; // added in 0009: name of the uploaded file
  size_bytes: number | null;    // added in 0009
  uploaded_by: number | null;
  time_captured: Date | null;
  uploaded_at: Generated<Date>; // added in 0009
}

export interface ObstetricsTable {
  chart_id: number;
  gravida: number | null;
  para: number | null;
  abortion: number | null;
  due_date: Date | null;
  gestation: number | null;
  vaginal_bleeding: number | null;
  contraction_onset: Date | null;
  frequency: number | null;
  duration: number | null;
  bag_of_water_ruptured: number | null;
  feels_baby_moving: number | null;
  delivery_time: Date | null;
  placenta_delivered: number | null;
  baby_sex: string | null; // CHAR(1)
  born: "alive" | "dead" | null;
  apgar_1min: number | null;
  apgar_5min: number | null;
  apgar_10min: number | null;
}

export interface ChartPatientInfoTable {
  chart_id: number;
  weight: NullableDecimal;
  classification: "adult" | "senior_adult" | "pediatric" | "neonatal" | null;
  braslow_color:
    | "Gray" | "Pink" | "Red" | "Yellow" | "Purple"
    | "White" | "Blue" | "Orange" | "Green"
    | null;
  history_given_by: string | null; // SET('patient','family','other')
  history_of_present_illness: string;
  medication_allergies: string | null;
  immunizations: string | null;
  past_medical_history: string | null;
  regular_medicines: string | null;
  // added in 0005 (environmental_allergies was dropped)
  alcohol_use: string | null;
  drug_use: string | null;
  invasive_airway_indications: string | null;
}

export interface TransportsTable {
  chart_id: number;
  destination: string | null;
  in_transport_at: Date | null; // added in 0005
  arrive_destination_at: Date | null;
  transfer_of_care_at: Date | null;
  transferred_to_doctor: string | null; // added in 0005
}

export interface VehicleAccidentTable {
  chart_id: number;
  type:
    | "auto_into_object" | "auto_into_auto" | "motorcycle"
    | "atv" | "boat" | "aviation"
    | null;
  impact: string | null;           // SET('head_on','side','rear','roll_over')
  estimated_speed: number | null;
  safety_equipment: string | null; // SET('none','seatbelt','helmet',...)
  ejection: number | null;
}

export interface ChartFormsTable {
  chart_form_id: Generated<number>;
  chart_id: number;
  form_type: "consent" | "ama";
  language: Language;
  signer_name: string;
  signed_at: Date;
  signature_attachment_id: number | null;
  text_version: number;
  // added in 0005: the witness signs the same form
  witness_name: string | null;
  witness_signed_at: Date | null;
  witness_signature_attachment_id: number | null;
}

export interface ChartCrewTable {
  crew_member_id: Generated<number>;
  chart_id: number; // references charts.chart_id (changed from ambulance_calls in 0005)
  user_id: number | null;
  name: string | null;
  role_on_call: string | null;
}

export interface WoundCareTable {
  chart_id: number;
  injury_occurred_at: Date | null;
  wound_location: string | null;
  wound_type: string | null;
  wound_size: string | null;
  wound_treatment: string | null;
  wound_appearance: string | null;
  suture_location: string | null;
  suture_date_placed: Date | null;
  sutures_removed: number | null;
}

export interface MedicationsGivenTable {
  medication_given_id: Generated<number>;
  chart_id: number;
  medication_name: string;
  dose: NullableDecimal;
  unit: string | null;
  route: string | null;
  is_infusion: Generated<number>; // added in 0005
  infusion_rate: NullableDecimal;
  infusion_rate_unit: string | null;
  infusion_stopped_at: Date | null;
  given_at: Date;
  given_by: number | null;
  ordered_by: string | null;
  results: string | null;
  complications: string | null; // added in 0005
}

export interface ProceduresPerformedTable {
  procedure_performed_id: Generated<number>;
  chart_id: number;
  procedure_code: string;
  performed_at: Date;
  performed_by: number;
  details: unknown | null; // JSON, shape depends on procedure_code
  notes: string | null;
}

export interface FluidIntakeOutputTable {
  fluid_entry_id: Generated<number>;
  chart_id: number;
  kind: "bleeding" | "iv fluids" | "oral fluids" | "vomit";
  phase: "pre transport" | "transport";
  amount: number;
}

export interface PhysicalExamTable {
  physical_exam_id: Generated<number>;
  chart_id: number;
  region:
    | "skin" | "mental" | "neurological" | "head" | "neck" | "chest"
    | "abdomen" | "pelvis" | "back" | "upper_arm" | "lower_arm"
    | "hand_wrist" | "upper_leg" | "lower_leg" | "ankle_foot";
  side: Generated<"none" | "left" | "right">;
  finding: string;
}

export interface AssessmentsTable {
  chart_id: number;
  pulse_strength: "normal" | "weak" | "absent" | "bounding" | null;
  pulse_rate: "regular" | "irregular" | null;
  burn_calculation: GeneratedDecimal;
  stroke_time: Date | null;
  stroke_facial_droop: number | null;
  stroke_arm_drift: number | null;
  stroke_abnormal_speech: number | null;
  extra_findings: string | null;
}

export interface TraumaCausesTable {
  trauma_cause_id: Generated<number>;
  code: string;
  name_en: string;
  name_es: string;
  is_active: Generated<number>;
}

export interface ChartsV1ArchiveTable {
  archive_id: Generated<number>;
  entity: string;
  legacy_id: number;
  raw_row: unknown; // JSON
  archived_at: Generated<Date>;
}

// ---- 0005 ----
// Searchable procedure list. New procedures are added as rows.
export interface ProcedureCatalogTable {
  procedure_code: string;
  name_en: string;
  name_es: string;
  is_active: Generated<number>;
}

// ---- 0004 (on the 12-user-registration branch, not merged here yet) ----
// Single-use setup/reset links. That migration also adds users.password_set_at
// (the quarterly password change), invited_by, created_at and last_login_at,
// and makes username, password_hash and name nullable; UsersTable above does
// not have those yet. Rename or drop this type if the branch changes it.
export interface UserTokensTable {
  token_id: Generated<number>;
  user_id: number;
  token_hash: string; // SHA-256 hex (CHAR(64)), never the raw token
  purpose: "setup" | "reset";
  expires_at: Date;
  used_at: Date | null;
  created_at: Generated<Date>;
}

// ---- 0006 (draft) ----
// Append-only. The app's DB user should only be able to INSERT and SELECT.
export interface AuditLogTable {
  audit_id: Generated<number>;
  user_id: number | null; // NULL when nobody is logged in (failed login)
  action: string;
  entity: string | null;
  entity_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  details: unknown | null; // JSON; never put PHI here
  created_at: Generated<Date>;
}

export interface UsersTable {
  user_id: Generated<number>;
  username: string | null;
  password_hash: string | null;
  email: string;
  phone: string | null;
  name: string | null;
  role: Generated<"admin" | "provider" | "board" | "trainee">;
  certifications: string | null;
  language_preferred: Generated<"en" | "es">;
  is_active: Generated<number>
  invited_by: number | null;
  created_at: Generated<Date>;
  password_set_at: Date | null;
  last_login_at: Date | null;
}

export interface UserTokensTable {
  token_id: Generated<number>;
  user_id: number;
  token_hash: string;
  purpose: "setup" | "reset";
  expires_at: Date;
  used_at: Date | null;
  created_at: Generated<Date>;
}

export interface Database {
  patients: PatientsTable;
  charts: ChartsTable;
  users: UsersTable;
  ambulance_calls: AmbulanceCallsTable;
  clinic_visits: ClinicVisitsTable;
  vitals: VitalsTable;
  notes: NotesTable;
  attachments: AttachmentsTable;
  obstetrics: ObstetricsTable;
  chart_patient_info: ChartPatientInfoTable;
  transports: TransportsTable;
  vehicle_accident: VehicleAccidentTable;
  chart_forms: ChartFormsTable;
  chart_crew: ChartCrewTable;
  wound_care: WoundCareTable;
  medications_given: MedicationsGivenTable;
  procedures_performed: ProceduresPerformedTable;
  fluid_intake_output: FluidIntakeOutputTable;
  physical_exam: PhysicalExamTable;
  assessments: AssessmentsTable;
  trauma_causes: TraumaCausesTable;
  charts_v1_archive: ChartsV1ArchiveTable;
  procedure_catalog: ProcedureCatalogTable;
  user_tokens: UserTokensTable;
  audit_log: AuditLogTable;
}