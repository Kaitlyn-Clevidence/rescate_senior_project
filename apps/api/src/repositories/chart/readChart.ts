// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: reads a saved chart back from all the tables it was written to and
// puts it together as one ChartDetail. The mirror image of insertSubmitted.

import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";
import type {
  AmbulanceCall,
  ChartDetail,
  ClinicVisit,
  StoredCrewMember,
  StoredConsentForm,
  StoredSections,
} from "../../domain/Chart.js";

export type ChartKey = { chart_id: number } | { chart_uuid: string };

interface RowOptions {
  decimals?: string[]; 
  flags?: string[]; 
  sets?: string[]; 
}

function fromRow<T>(row: Record<string, unknown>, keep: readonly string[], options: RowOptions = {}): T {
  const out: Record<string, unknown> = {};
  for (const key of keep) {
    const value = row[key];
    if (value === null || value === undefined) continue;
    if (options.decimals?.includes(key)) out[key] = Number(value);
    else if (options.flags?.includes(key)) out[key] = value === 1 || value === true;
    else if (options.sets?.includes(key)) out[key] = value === "" ? [] : String(value).split(",");
    else out[key] = value;
  }
  return out as T;
}

const rowsOrNothing = <T>(rows: T[]): T[] | undefined => (rows.length > 0 ? rows : undefined);

export async function readChart(db: Kysely<Database>, key: ChartKey): Promise<ChartDetail | undefined> {
  let headQuery = db
    .selectFrom("charts")
    .innerJoin("patients", "patients.patient_id", "charts.patient_id")
    .leftJoin("users", "users.user_id", "charts.created_by")
    .leftJoin("trauma_causes", "trauma_causes.trauma_cause_id", "charts.trauma_cause_id")
    .select([
      "charts.chart_id", "charts.chart_uuid", "charts.call_type", "charts.nature_of_call",
      "charts.encounter_date", "charts.narrative", "charts.incident_number",
      "charts.created_by", "charts.created_at", "charts.submitted_at",
      "users.name as created_by_name",
      "trauma_causes.trauma_cause_id as cause_id", "trauma_causes.code as cause_code",
      "trauma_causes.name_en as cause_name_en", "trauma_causes.name_es as cause_name_es",
      "patients.patient_id", "patients.first_name", "patients.last_name",
      "patients.birth_date", "patients.estimated_age", "patients.gender",
    ]);
  headQuery =
    "chart_id" in key
      ? headQuery.where("charts.chart_id", "=", key.chart_id)
      : headQuery.where("charts.chart_uuid", "=", key.chart_uuid);
  const head = await headQuery.executeTakeFirst();
  if (!head) return undefined;

  const id = head.chart_id;
  const [
    clinic, ambulance, crew, vehicleAccident, patientInfo, vitals, medications, woundCare,
    obstetrics, transport, procedures, fluids, physicalExam, assessments, forms,
  ] = await Promise.all([
    db.selectFrom("clinic_visits").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db.selectFrom("ambulance_calls").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db
      .selectFrom("chart_crew")
      .leftJoin("users", "users.user_id", "chart_crew.user_id")
      .select(["chart_crew.user_id", "chart_crew.role_on_call", "users.name"])
      .where("chart_crew.chart_id", "=", id)
      .orderBy("chart_crew.crew_member_id")
      .execute(),
    db.selectFrom("vehicle_accident").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db.selectFrom("chart_patient_info").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db.selectFrom("vitals").selectAll().where("chart_id", "=", id).orderBy("recorded_at").orderBy("vital_id").execute(),
    db.selectFrom("medications_given").selectAll().where("chart_id", "=", id).orderBy("given_at").orderBy("medication_given_id").execute(),
    db.selectFrom("wound_care").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db.selectFrom("obstetrics").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db.selectFrom("transports").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db.selectFrom("procedures_performed").selectAll().where("chart_id", "=", id).orderBy("performed_at").orderBy("procedure_performed_id").execute(),
    db.selectFrom("fluid_intake_output").selectAll().where("chart_id", "=", id).orderBy("fluid_entry_id").execute(),
    db.selectFrom("physical_exam").selectAll().where("chart_id", "=", id).orderBy("physical_exam_id").execute(),
    db.selectFrom("assessments").selectAll().where("chart_id", "=", id).executeTakeFirst(),
    db
      .selectFrom("chart_forms")
      .leftJoin("attachments as sig", "sig.attachment_id", "chart_forms.signature_attachment_id")
      .leftJoin("attachments as wit", "wit.attachment_id", "chart_forms.witness_signature_attachment_id")
      .select([
        "chart_forms.chart_form_id", "chart_forms.form_type", "chart_forms.language",
        "chart_forms.signer_name", "chart_forms.signed_at", "chart_forms.text_version",
        "chart_forms.witness_name", "chart_forms.witness_signed_at",
        "sig.attachment_uuid as signature_attachment_uuid",
        "wit.attachment_uuid as witness_signature_attachment_uuid",
      ])
      .where("chart_forms.chart_id", "=", id)
      .orderBy("chart_forms.chart_form_id")
      .execute(),
  ]);

  const sections: StoredSections = {};
  const crewRows = rowsOrNothing(crew.map((r) => fromRow<StoredCrewMember>(r, ["user_id", "role_on_call", "name"])));
  if (crewRows) sections.crew = crewRows;
  if (vehicleAccident) {
    sections.vehicle_accident = fromRow(vehicleAccident, ["type", "impact", "estimated_speed", "safety_equipment", "ejection"], {
      flags: ["ejection"], sets: ["impact", "safety_equipment"],
    });
  }
  if (patientInfo) {
    sections.chart_patient_info = fromRow(patientInfo, [
      "weight", "classification", "braslow_color", "history_given_by", "history_of_present_illness",
      "medication_allergies", "immunizations", "past_medical_history", "regular_medicines",
      "alcohol_use", "drug_use", "invasive_airway_indications",
    ], { decimals: ["weight"], sets: ["history_given_by"] });
  }
  const vitalRows = rowsOrNothing(vitals.map((r) => fromRow(r, [
    "recorded_at", "heart_rate", "respiratory_rate", "systolic_bp", "diastolic_bp", "spo2", "etco2",
    "gcs_eyes", "gcs_motor", "gcs_verbal", "temperature", "pain", "responsiveness", "rass",
    "mean_arterial_pressure", "bp_method", "heart_rate_method", "ecg", "blood_glucose",
  ], { decimals: ["temperature"] })));
  if (vitalRows) sections.vitals = vitalRows as never;
  const medicationRows = rowsOrNothing(medications.map((r) => fromRow(r, [
    "medication_name", "dose", "unit", "route", "is_infusion", "infusion_rate", "infusion_rate_unit",
    "infusion_stopped_at", "given_at", "given_by", "ordered_by", "results", "complications",
  ], { decimals: ["dose", "infusion_rate"], flags: ["is_infusion"] })));
  if (medicationRows) sections.medications_given = medicationRows as never;
  if (woundCare) {
    sections.wound_care = fromRow(woundCare, [
      "injury_occurred_at", "wound_location", "wound_type", "wound_size", "wound_treatment",
      "wound_appearance", "suture_location", "suture_date_placed", "sutures_removed",
    ]);
  }
  if (obstetrics) {
    sections.obstetrics = fromRow(obstetrics, [
      "gravida", "para", "abortion", "due_date", "gestation", "vaginal_bleeding", "contraction_onset",
      "frequency", "duration", "bag_of_water_ruptured", "feels_baby_moving", "delivery_time",
      "placenta_delivered", "baby_sex", "born", "apgar_1min", "apgar_5min", "apgar_10min",
    ], { flags: ["vaginal_bleeding", "bag_of_water_ruptured", "feels_baby_moving", "placenta_delivered"] });
  }
  if (transport) {
    sections.transport = fromRow(transport, [
      "destination", "in_transport_at", "arrive_destination_at", "transfer_of_care_at", "transferred_to_doctor",
    ]);
  }
  const procedureRows = rowsOrNothing(procedures.map((r) => fromRow(r, ["procedure_code", "performed_at", "performed_by", "details", "notes"])));
  if (procedureRows) sections.procedures_performed = procedureRows as never;
  const fluidRows = rowsOrNothing(fluids.map((r) => fromRow(r, ["kind", "phase", "amount"])));
  if (fluidRows) sections.fluid_intake_output = fluidRows as never;
  const examRows = rowsOrNothing(physicalExam.map((r) => fromRow(r, ["region", "side", "finding"])));
  if (examRows) sections.physical_exam = examRows as never;
  if (assessments) {
    sections.assessments = fromRow(assessments, [
      "pulse_strength", "pulse_rate", "burn_calculation", "stroke_time", "stroke_facial_droop",
      "stroke_arm_drift", "stroke_abnormal_speech", "extra_findings",
    ], { decimals: ["burn_calculation"], flags: ["stroke_facial_droop", "stroke_arm_drift", "stroke_abnormal_speech"] });
  }
  const formRows = rowsOrNothing(forms.map((r) => fromRow<StoredConsentForm>(r, [
    "form_type", "language", "signer_name", "signed_at", "text_version", "witness_name",
    "witness_signed_at", "signature_attachment_uuid", "witness_signature_attachment_uuid",
  ])));
  if (formRows) sections.consent_forms = formRows;

  const detail: ChartDetail = {
    ...fromRow<Pick<ChartDetail, "chart_uuid" | "narrative" | "incident_number" | "created_by" | "created_by_name" | "submitted_at">>(
      head,
      ["chart_uuid", "narrative", "incident_number", "created_by", "created_by_name", "submitted_at"]
    ),
    chart_id: id,
    call_type: head.call_type,
    nature_of_call: head.nature_of_call,
    encounter_date: head.encounter_date,
    created_at: head.created_at,
    patient: fromRow(head, ["patient_id", "first_name", "last_name", "birth_date", "estimated_age", "gender"]),
    sections,
  };
  if (head.cause_id !== null) {
    detail.trauma_cause = {
      trauma_cause_id: head.cause_id,
      code: head.cause_code as string,
      name_en: head.cause_name_en as string,
      name_es: head.cause_name_es as string,
    };
  }
  if (clinic) {
    detail.clinic = fromRow<ClinicVisit>(clinic, ["intake_time", "discharge_time", "reason_for_visit", "discharge_instructions"]);
  }
  if (ambulance) {
    detail.ambulance = fromRow<AmbulanceCall>(ambulance, [
      "call_category", "incident_location", "incident_location_type", "incident_address",
      "mass_casualty_incident", "patient_count", "agencies", "disposition", "unit_number",
      "triage_color", "care_level", "dispatch_at", "enroute_at", "arrive_scene_at",
      "patient_contact_at", "depart_scene_at",
    ], { flags: ["mass_casualty_incident"] });
  }
  return detail;
}
