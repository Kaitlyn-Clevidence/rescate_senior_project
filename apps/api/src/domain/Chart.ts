// Author(s): Kaitlyn Clevidence
// Started: 11-12-2026
// Updated: 11-24-2026
// P5: MVP
// Purpose: the chart aggregate. One object that holds a whole chart

export const CALL_TYPES = ["clinic", "ambulance"] as const;
export type CallType = (typeof CALL_TYPES)[number];

export const NATURES_OF_CALL = [
  "bp_check",
  "injection",
  "cardiac",
  "ob",
  "pulmonary",
  "trauma",
  "minor_wound",
  "suture_removal",
  "significant_injury_or_illness",
  "medical_other",
  "abd_pain",
  "stroke",
  "cardiac_arrest_death",
  "seizure",
  "diabetic_problem",
  "mental_health",
  "drugs_alcohol",
  "wound_check",
  "nausea_vomiting",
  "heat_injury",
  "cold_injury",
] as const;
export type NatureOfCall = (typeof NATURES_OF_CALL)[number];

// ---- Call-type blocks (exactly one per chart) ----
export interface ClinicVisit {
  intake_time?: Date;
  discharge_time?: Date;
  reason_for_visit?: string;
  discharge_instructions?: string;
}

export interface AmbulanceCall {
  call_category: "scene" | "transfer";
  incident_location?: string;
  incident_location_type?:
    | "home" | "street_highway" | "public_place" | "workplace" | "school"
    | "healthcare_facility" | "recreation" | "other";
  incident_address?: string;
  mass_casualty_incident?: boolean; 
  patient_count?: number;
  agencies?: string;
  disposition?: string;
  unit_number?: string;
  triage_color?: string;
  care_level?: string;
  dispatch_at?: Date;
  enroute_at?: Date;
  arrive_scene_at?: Date;
  patient_contact_at?: Date;
  depart_scene_at?: Date;
}

// ---- Sections ----
export interface Vital {
  recorded_at: Date;
  heart_rate?: number;
  respiratory_rate?: number;
  systolic_bp?: number;
  diastolic_bp?: number;
  spo2?: number;
  etco2?: number;
  gcs_eyes?: number;
  gcs_motor?: number;
  gcs_verbal?: number;
  temperature?: number; 
  pain?: number;
  responsiveness?: "alert" | "verbal" | "pain" | "unresponsive"; 
  rass?: number; 
  mean_arterial_pressure?: number; 
  bp_method?: string;
  heart_rate_method?: string;
  ecg?: string;
  blood_glucose?: number; 
}

export interface Obstetrics {
  gravida?: number;
  para?: number;
  abortion?: number;
  due_date?: Date;
  gestation?: number;
  vaginal_bleeding?: boolean;
  contraction_onset?: Date;
  frequency?: number;
  duration?: number;
  bag_of_water_ruptured?: boolean;
  feels_baby_moving?: boolean;
  delivery_time?: Date;
  placenta_delivered?: boolean;
  baby_sex?: string;
  born?: "alive" | "dead";
  apgar_1min?: number;
  apgar_5min?: number;
  apgar_10min?: number;
}

export interface ChartPatientInfo {
  weight?: number;
  classification?: "adult" | "senior_adult" | "pediatric" | "neonatal";
  braslow_color?:
    | "Gray" | "Pink" | "Red" | "Yellow" | "Purple"
    | "White" | "Blue" | "Orange" | "Green";
  history_given_by?: ("patient" | "family" | "other")[];
  history_of_present_illness?: string;
  medication_allergies?: string;
  immunizations?: string;
  past_medical_history?: string;
  regular_medicines?: string;
  alcohol_use?: string;
  drug_use?: string;
  invasive_airway_indications?: string;
}

export interface Transport {
  destination?: string;
  in_transport_at?: Date;
  arrive_destination_at?: Date;
  transfer_of_care_at?: Date;
  transferred_to_doctor?: string;
}

export interface MedicationGiven {
  medication_name: string;
  dose?: number;
  unit?: string;
  route?: string;
  is_infusion?: boolean; 
  infusion_rate?: number;
  infusion_rate_unit?: string;
  infusion_stopped_at?: Date;
  given_at: Date;
  given_by?: number;
  ordered_by?: string;
  results?: string;
  complications?: string;
}

export interface WoundCare {
  injury_occurred_at?: Date;
  wound_location?: string;
  wound_type?: string;
  wound_size?: string;
  wound_treatment?: string;
  wound_appearance?: string;
  suture_location?: string;
  suture_date_placed?: Date;
  sutures_removed?: number;
}

// Where the patient's signature image is in file storage. Drafts live on the
// device, so the image is uploaded with the submit; the service puts it in
// storage and passes the key here. The repository creates the attachment
// row inside the chart's transaction, then links this form to it.
// The witness is a typed name plus a drawn signature (always required for
// AMA). The signature image is handled the same way as the patient's.
export interface ConsentForm {
  form_type: "consent" | "ama";
  language: "en" | "es";
  signer_name: string;
  signed_at: Date;
  text_version: number;
  signature_key?: string;
  witness_name?: string;
  witness_signed_at?: Date;
  witness_signature_key?: string;
}

export interface CrewMember {
  user_id: number;
  role_on_call?: string;
}

export interface VehicleAccident {
  type?:
    | "auto_into_object" | "auto_into_auto" | "motorcycle"
    | "atv" | "boat" | "aviation";
  impact?: ("head_on" | "side" | "rear" | "roll_over")[];
  estimated_speed?: number;
  safety_equipment?: (
    | "none" | "seatbelt" | "helmet" | "airbags_deployed"
    | "protective_clothing" | "life_preserver"
  )[];
  ejection?: boolean;
}

export interface ProcedurePerformed {
  procedure_code: string;
  performed_at: Date;
  performed_by: number; // user_id, NOT NULL in the DB
  details?: unknown; // JSON, shape depends on procedure_code
  notes?: string;
}

export interface FluidEntry {
  kind: "bleeding" | "iv fluids" | "oral fluids" | "vomit";
  phase: "pre transport" | "transport";
  amount: number;
}

// One ticked box on the physical exam. A chart can have many
export interface PhysicalExamFinding {
  region:
    | "skin" | "mental" | "neurological" | "head" | "neck" | "chest"
    | "abdomen" | "pelvis" | "back" | "upper_arm" | "lower_arm"
    | "hand_wrist" | "upper_leg" | "lower_leg" | "ankle_foot";
  side?: "none" | "left" | "right"; 
  finding: string;
}

export interface Assessment {
  pulse_strength?: "normal" | "weak" | "absent" | "bounding";
  pulse_rate?: "regular" | "irregular";
  burn_calculation?: number;
  stroke_time?: Date;
  stroke_facial_droop?: boolean;
  stroke_arm_drift?: boolean;
  stroke_abnormal_speech?: boolean;
  extra_findings?: string;
}

// One slot per section. One-row sections are objects, many-row are arrays.
export interface ChartSections {
  chart_patient_info?: ChartPatientInfo;
  vitals?: Vital[];
  medications_given?: MedicationGiven[];
  wound_care?: WoundCare;
  obstetrics?: Obstetrics;
  transport?: Transport;
  consent_forms?: ConsentForm[];
  procedures_performed?: ProcedurePerformed[];
  fluid_intake_output?: FluidEntry[];
  physical_exam?: PhysicalExamFinding[];
  assessments?: Assessment;
  crew?: CrewMember[];
  vehicle_accident?: VehicleAccident; 
}

// ---- Patient ----
// every chart needs a birth date or an estimated age (checked in the service). 
export interface NewPatient {
  first_name?: string;
  last_name?: string;
  estimated_age?: number; 
  phone?: string;
  email?: string;
  home_address?: string;
  birth_date?: Date;
  gender?: string; 
}

// Either an existing patient or data for a new one, so insertSubmitted can
// create the patient inside its own transaction.
export type PatientRef =
  | { patient_id: number }
  | { new_patient: NewPatient };

// ---- The aggregate ----
interface NewChartBase {
  nature_of_call: NatureOfCall;
  encounter_date: Date;
  patient: PatientRef;
  created_by: number;
  narrative: string;
  incident_number?: string;
  trauma_cause_id?: number;
  sections: ChartSections;
  notes?: NewChartNote[];
  attachments?: NewChartAttachment[];
}

export interface NewChartNote {
  note: string;
  reason: string;
}

export interface NewChartAttachment {
  storage_key: string;
  file_type: string;
  original_name?: string;
  size_bytes: number;
}

export interface NewClinicChart extends NewChartBase {
  call_type: "clinic";
  clinic: ClinicVisit;
}

export interface NewAmbulanceChart extends NewChartBase {
  call_type: "ambulance";
  ambulance: AmbulanceCall;
}

export type NewChart = NewClinicChart | NewAmbulanceChart;

// ---- A saved chart, as read back ----
// Same shapes as above, with what the database adds: names joined in for
// display, and the signatures as attachment ids (never the storage key).
// A field nobody filled in is simply absent, never null.

export interface StoredCrewMember extends CrewMember {
  name?: string; // the user's name, for display
}

export interface StoredConsentForm
  extends Omit<ConsentForm, "signature_key" | "witness_signature_key"> {
  signature_attachment_uuid?: string;
  witness_signature_attachment_uuid?: string;
}

export type StoredSections = Omit<ChartSections, "crew" | "consent_forms"> & {
  crew?: StoredCrewMember[];
  consent_forms?: StoredConsentForm[];
};

export interface StoredPatient {
  patient_id: number;
  first_name?: string;
  last_name?: string;
  birth_date?: Date;
  estimated_age?: number;
  gender?: string;
}

export interface ChartDetail {
  chart_id: number;
  chart_uuid?: string;
  call_type: CallType;
  nature_of_call: string; 
  encounter_date: Date;
  narrative?: string;
  incident_number?: string;
  trauma_cause?: { trauma_cause_id: number; code: string; name_en: string; name_es: string };
  created_by?: number;
  created_by_name?: string;
  created_at: Date;
  submitted_at?: Date;
  patient: StoredPatient;
  clinic?: ClinicVisit;
  ambulance?: AmbulanceCall;
  sections: StoredSections;
}

// Fields the database generates. Added when a chart is read back.
export interface StoredFields {
  chart_id: number;
  chart_uuid: string;
  created_at: Date;
  submitted_at: Date | null;
}

// What findByUuid returns.
export type Chart = NewChart & StoredFields;
