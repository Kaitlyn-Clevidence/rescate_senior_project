// Author(s): Kaitlyn Clevidence
// Started: 11-16-2026
// Updated: 11-28-2026
// P5: MVP
// Purpose: saves one submitted chart (patient, chart row, call-type block and
// every section) in a single transaction. If any step fails nothing is saved.

import { randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";
import type { NewChart, PatientRef } from "../../domain/Chart.js";
import { allowedSections } from "../../domain/sections.js";
import { insertAttachment } from "../attachmentWriter.js";
import { insertAuditEvent, type AuditOrigin } from "../auditWriter.js";
import { insertedId } from "../helpers.js";
import { insertPatient } from "../patientWriter.js";
import {
  writeAmbulanceCall,
  writeAssessment,
  writeChartPatientInfo,
  writeClinicVisit,
  writeConsentForms,
  writeCrew,
  writeFluidIntakeOutput,
  writeMedicationsGiven,
  writeObstetrics,
  writePhysicalExam,
  writeProceduresPerformed,
  writeTransport,
  writeVehicleAccident,
  writeVitals,
  writeWoundCare,
} from "./sectionWriters.js";

export interface SavedChart {
  chart_id: number;
  chart_uuid: string;
}

function assertWritable(chart: NewChart): void {
  const allowed: string[] = allowedSections(chart.call_type);
  for (const [key, value] of Object.entries(chart.sections)) {
    if (value !== undefined && !allowed.includes(key)) {
      throw new Error(
        `insertSubmitted: section "${key}" is not allowed on a ${chart.call_type} chart`
      );
    }
  }
}

async function resolvePatientId(
  db: Kysely<Database>,
  ref: PatientRef
): Promise<number> {
  if ("patient_id" in ref) return ref.patient_id;
  return insertPatient(db, ref.new_patient);
}

export async function insertSubmittedChart(
  db: Kysely<Database>,
  chart: NewChart,
  origin: AuditOrigin = {}
): Promise<SavedChart> {
  assertWritable(chart);
  const chartUuid = randomUUID();

  const chartId = await db.transaction().execute(async (trx) => {
    const patientId = await resolvePatientId(trx, chart.patient);

    const result = await trx
      .insertInto("charts")
      .values({
        chart_uuid: chartUuid,
        legacy_chart_id: null,
        patient_id: patientId,
        nature_of_call: chart.nature_of_call,
        call_type: chart.call_type,
        encounter_date: chart.encounter_date,
        incident_number: chart.incident_number ?? null,
        trauma_cause_id: chart.trauma_cause_id ?? null,
        created_by: chart.created_by,
        narrative: chart.narrative,
        is_completed: 1,
        submitted_at: new Date(),
      })
      .executeTakeFirstOrThrow();
    const id = insertedId(result);

    // All below has a foreign key to the chart: chart row must exist first. 
    if (chart.call_type === "clinic") {
      await writeClinicVisit(trx, id, chart.clinic);
    } else {
      await writeAmbulanceCall(trx, id, chart.ambulance);
    }

    const s = chart.sections;
    if (s.crew) await writeCrew(trx, id, s.crew);
    if (s.vehicle_accident) await writeVehicleAccident(trx, id, s.vehicle_accident);
    if (s.chart_patient_info) await writeChartPatientInfo(trx, id, s.chart_patient_info);
    if (s.vitals) await writeVitals(trx, id, s.vitals);
    if (s.medications_given) await writeMedicationsGiven(trx, id, s.medications_given);
    if (s.wound_care) await writeWoundCare(trx, id, s.wound_care);
    if (s.obstetrics) await writeObstetrics(trx, id, s.obstetrics);
    if (s.transport) await writeTransport(trx, id, s.transport);
    if (s.procedures_performed) await writeProceduresPerformed(trx, id, s.procedures_performed);
    if (s.fluid_intake_output) await writeFluidIntakeOutput(trx, id, s.fluid_intake_output);
    if (s.physical_exam) await writePhysicalExam(trx, id, s.physical_exam);
    if (s.assessments) await writeAssessment(trx, id, s.assessments);
    if (s.consent_forms) await writeConsentForms(trx, id, s.consent_forms, chart.created_by);

    for (const n of chart.notes ?? []) {
      await trx
        .insertInto("notes")
        .values({ chart_id: id, user_id: chart.created_by, note: n.note, reason: n.reason })
        .execute();
    }
    for (const a of chart.attachments ?? []) {
      await insertAttachment(trx, {
        chart_id: id,
        storage_key: a.storage_key,
        file_type: a.file_type,
        original_name: a.original_name,
        size_bytes: a.size_bytes,
        uploaded_by: chart.created_by,
      });
    }

    // FR11: the audit row is written in this same transaction, so a chart is
    // never saved without its audit row and a rolled-back attempt (such as an
    // incident number clash) leaves no audit row behind. Only counts and ids go
    // in details, never anything from the chart itself.
    await insertAuditEvent(trx, {
      user_id: chart.created_by,
      action: "chart.submit",
      entity: "chart",
      entity_id: id,
      ...origin,
      details: {
        chart_uuid: chartUuid,
        call_type: chart.call_type,
        notes: (chart.notes ?? []).length,
        attachments: (chart.attachments ?? []).length,
      },
    });

    return id;
  });

  return { chart_id: chartId, chart_uuid: chartUuid };
}
