// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests reading a saved chart back (ChartRepository.findById and
// findByUuid) against a real MySQL database. 

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../src/config/index.js";
import { createDb } from "../src/db/index.js";
import type { ChartSections, NewAmbulanceChart, NewClinicChart } from "../src/domain/Chart.js";
import { createAttachmentRepository } from "../src/repositories/AttachmentRepository.js";
import { createChartRepository } from "../src/repositories/ChartRepository.js";

describe.skipIf(!process.env.RUN_DB_TESTS)("reading a saved chart back from MySQL", () => {
  const db = createDb(config.db);
  const charts = createChartRepository(db);
  const marker = `ReadTest-${randomUUID().slice(0, 8)}`;
  const chartIds: number[] = [];
  let providerId = 0;
  let crewUserId = 0;
  let causeId = 0;

  const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00`);
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

  beforeAll(async () => {
    const makeUser = async (username: string, name: string) => {
      const result = await db
        .insertInto("users")
        .values({ username, password_hash: "x", email: `${username}@example.test`, phone: null, name, certifications: null })
        .executeTakeFirstOrThrow();
      return Number(result.insertId);
    };
    providerId = await makeUser(marker, `Read Test Provider`);
    crewUserId = await makeUser(`${marker}-crew`, `Read Test Crew`);
    const cause = await db.selectFrom("trauma_causes").select("trauma_cause_id").where("code", "=", "motorcycle_accident").executeTakeFirstOrThrow();
    causeId = cause.trauma_cause_id;
  });

  afterAll(async () => {
    if (chartIds.length > 0) {
      await db.deleteFrom("chart_forms").where("chart_id", "in", chartIds).execute();
      await db.deleteFrom("charts").where("chart_id", "in", chartIds).execute();
    }
    await db.deleteFrom("patients").where("last_name", "like", `${marker}%`).execute();
    // submitting a chart writes an audit row (FR11), and audit_log points at the user
    await db.deleteFrom("audit_log").where("user_id", "in", db.selectFrom("users").select("user_id").where("username", "like", `${marker}%`)).execute();
    await db.deleteFrom("users").where("username", "like", `${marker}%`).execute();
    await db.destroy();
  });

  function everySection(): ChartSections {
    return {
      vehicle_accident: {
        type: "auto_into_auto", impact: ["side", "roll_over"], estimated_speed: 45,
        safety_equipment: ["seatbelt", "airbags_deployed"], ejection: false,
      },
      chart_patient_info: {
        weight: 70.5, classification: "adult", braslow_color: "Blue", history_given_by: ["patient", "family"],
        history_of_present_illness: "chest pain for two hours", medication_allergies: "penicillin",
        immunizations: "tetanus 2020", past_medical_history: "hypertension", regular_medicines: "lisinopril",
        alcohol_use: "weekly", drug_use: "none", invasive_airway_indications: "GCS below 8",
      },
      vitals: [
        {
          recorded_at: at("10:00"), heart_rate: 88, respiratory_rate: 16, systolic_bp: 120, diastolic_bp: 80,
          spo2: 97, etco2: 35, gcs_eyes: 4, gcs_motor: 6, gcs_verbal: 5, temperature: 36.8, pain: 3,
          responsiveness: "alert", rass: -2, mean_arterial_pressure: 93, bp_method: "manual",
          heart_rate_method: "palpated", ecg: "sinus rhythm", blood_glucose: 95,
        },
        { recorded_at: at("10:15"), heart_rate: 80 },
      ],
      medications_given: [
        {
          medication_name: "norepinephrine", dose: 5, unit: "mcg/min", route: "IV", is_infusion: true,
          infusion_rate: 2.5, infusion_rate_unit: "mL/h", infusion_stopped_at: at("10:30"), given_at: at("10:05"),
          given_by: providerId, ordered_by: "Dr. Ruiz", results: "BP improved", complications: "none",
        },
        { medication_name: "saline", is_infusion: false, given_at: at("10:20") },
      ],
      wound_care: {
        injury_occurred_at: at("09:30"), wound_location: "left hand", wound_type: "laceration", wound_size: "3 cm",
        wound_treatment: "sutured", wound_appearance: "clean", suture_location: "left hand",
        suture_date_placed: at("10:10"), sutures_removed: 4,
      },
      obstetrics: {
        gravida: 3, para: 2, abortion: 1, due_date: day(2026, 12, 25), gestation: 38, vaginal_bleeding: true,
        contraction_onset: at("09:00"), frequency: 5, duration: 60, bag_of_water_ruptured: false,
        feels_baby_moving: true, delivery_time: at("10:45"), placenta_delivered: false, baby_sex: "F",
        born: "alive", apgar_1min: 7, apgar_5min: 9, apgar_10min: 10,
      },
      transport: {
        destination: "Carson Tahoe", in_transport_at: at("11:00"), arrive_destination_at: at("11:20"),
        transfer_of_care_at: at("11:30"), transferred_to_doctor: "Dr. Ruiz",
      },
      procedures_performed: [
        { procedure_code: "oxygen", performed_at: at("10:10"), performed_by: providerId, details: { liters_per_minute: 4, mask: "nasal" }, notes: "nasal cannula" },
        { procedure_code: "splint", performed_at: at("10:25"), performed_by: providerId },
      ],
      fluid_intake_output: [
        { kind: "iv fluids", phase: "transport", amount: 500 },
        { kind: "bleeding", phase: "pre transport", amount: 120 },
      ],
      physical_exam: [
        { region: "abdomen", side: "none", finding: "tender" },
        { region: "lower_arm", side: "left", finding: "swollen" },
      ],
      assessments: {
        pulse_strength: "weak", pulse_rate: "irregular", burn_calculation: 18.5, stroke_time: at("09:45"),
        stroke_facial_droop: true, stroke_arm_drift: false, stroke_abnormal_speech: true, extra_findings: "slurred speech",
      },
      crew: [{ user_id: crewUserId, role_on_call: "driver" }],
      consent_forms: [
        {
          form_type: "ama", language: "es", signer_name: "Test Person", signed_at: at("10:40"), text_version: 2,
          witness_name: "Test Witness", witness_signed_at: at("10:41"),
        },
      ],
    };
  }

  const ambulanceBlock = () => ({
    call_category: "transfer" as const, incident_location: "Hwy 50", incident_location_type: "street_highway" as const,
    incident_address: "Mile 14", mass_casualty_incident: true, patient_count: 2, agencies: "fire, sheriff",
    disposition: "transported", unit_number: "A-12", triage_color: "red", care_level: "ALS",
    dispatch_at: at("09:40"), enroute_at: at("09:42"), arrive_scene_at: at("09:50"),
    patient_contact_at: at("09:55"), depart_scene_at: at("10:50"),
  });

  let numbers = 0;
  const nextIncidentNumber = () => `INC-${marker}-${(numbers += 1)}`;

  function ambulanceChart(overrides: Partial<NewAmbulanceChart> = {}): NewAmbulanceChart {
    return {
      call_type: "ambulance", nature_of_call: "trauma", encounter_date: at("09:40"), created_by: providerId,
      narrative: "Two-car collision on the highway.", incident_number: nextIncidentNumber(), trauma_cause_id: causeId,
      patient: { new_patient: { first_name: "Maria", last_name: marker, gender: "F", birth_date: day(1985, 8, 20), estimated_age: 40 } },
      ambulance: ambulanceBlock(), sections: everySection(), ...overrides,
    };
  }

  function clinicChart(overrides: Partial<NewClinicChart> = {}): NewClinicChart {
    return {
      call_type: "clinic", nature_of_call: "bp_check", encounter_date: at("09:00"), created_by: providerId,
      narrative: "Blood pressure check.", patient: { new_patient: { last_name: marker, estimated_age: 55 } },
      clinic: { intake_time: at("09:00"), discharge_time: at("09:30"), reason_for_visit: "check", discharge_instructions: "rest" },
      sections: { crew: [{ user_id: providerId }], vitals: [{ recorded_at: at("09:05"), heart_rate: 72 }] }, ...overrides,
    };
  }

  const save = async (chart: NewAmbulanceChart | NewClinicChart) => {
    const saved = await charts.insertSubmitted(chart);
    chartIds.push(saved.chart_id);
    return saved;
  };

  const hasNull = (value: unknown): boolean =>
    value === null ||
    (Array.isArray(value) && value.some(hasNull)) ||
    (typeof value === "object" && value !== null && !(value instanceof Date) && Object.values(value).some(hasNull));

  it("gives back every field of every section exactly as it was saved (ambulance chart)", async () => {
    const input = ambulanceChart();
    const saved = await save(input);

    const detail = await charts.findById(saved.chart_id);

    expect(detail).toBeDefined();
    const { crew, consent_forms, ...rest } = input.sections;
    expect(detail!.sections).toMatchObject(rest);
    // nothing extra comes back either
    expect(Object.keys(detail!.sections).sort()).toEqual(Object.keys(input.sections).sort());
    expect(detail!.sections.vehicle_accident).toEqual(rest.vehicle_accident);
    expect(detail!.sections.chart_patient_info).toEqual(rest.chart_patient_info);
    expect(detail!.sections.vitals).toEqual(rest.vitals);
    expect(detail!.sections.medications_given).toEqual(rest.medications_given);
    expect(detail!.sections.wound_care).toEqual(rest.wound_care);
    expect(detail!.sections.obstetrics).toEqual(rest.obstetrics);
    expect(detail!.sections.transport).toEqual(rest.transport);
    expect(detail!.sections.procedures_performed).toEqual(rest.procedures_performed);
    expect(detail!.sections.fluid_intake_output).toEqual(rest.fluid_intake_output);
    expect(detail!.sections.physical_exam).toEqual(rest.physical_exam);
    expect(detail!.sections.assessments).toEqual(rest.assessments);
    expect(detail!.sections.crew).toEqual([{ user_id: crewUserId, role_on_call: "driver", name: "Read Test Crew" }]);
    expect(detail!.sections.consent_forms).toEqual([
      {
        form_type: "ama", language: "es", signer_name: "Test Person", signed_at: at("10:40"), text_version: 2,
        witness_name: "Test Witness", witness_signed_at: at("10:41"),
      },
    ]);
    expect(consent_forms).toBeDefined();
    expect(crew).toBeDefined();
  });

  it("gives back the chart's own fields, the call block, the cause, the creator and the patient", async () => {
    const input = ambulanceChart();
    const saved = await save(input);

    const detail = await charts.findById(saved.chart_id);

    expect(detail).toMatchObject({
      chart_id: saved.chart_id,
      chart_uuid: saved.chart_uuid,
      call_type: "ambulance",
      nature_of_call: "trauma",
      narrative: "Two-car collision on the highway.",
      incident_number: input.incident_number,
      created_by: providerId,
      created_by_name: "Read Test Provider",
      trauma_cause: { trauma_cause_id: causeId, code: "motorcycle_accident", name_en: "Motorcycle accident", name_es: "Accidente de moto" },
      patient: { first_name: "Maria", last_name: marker, gender: "F", estimated_age: 40, birth_date: day(1985, 8, 20) },
    });
    expect(detail!.encounter_date).toEqual(at("09:40"));
    expect(detail!.submitted_at).toBeInstanceOf(Date);
    expect(detail!.created_at).toBeInstanceOf(Date);
    expect(detail!.ambulance).toEqual(ambulanceBlock());
    expect(detail).not.toHaveProperty("clinic");
  });

  it("gives back a clinic chart with its clinic block and no ambulance block", async () => {
    const input = clinicChart();
    const saved = await save(input);

    const detail = await charts.findById(saved.chart_id);

    expect(detail!.clinic).toEqual(input.clinic);
    expect(detail).not.toHaveProperty("ambulance");
    expect(detail).not.toHaveProperty("trauma_cause");
    expect(detail!.sections.vitals).toEqual(input.sections.vitals);
  });

  it("leaves out anything nobody filled in, so no NULL ever comes back", async () => {
    const saved = await save(clinicChart({ clinic: {}, patient: { new_patient: { estimated_age: 9 } } }));

    const detail = await charts.findById(saved.chart_id);

    expect(hasNull(detail)).toBe(false);
    expect(detail!.clinic).toEqual({});
    expect(detail!.patient).toEqual({ patient_id: expect.any(Number), estimated_age: 9 });
    expect(Object.keys(detail!.sections).sort()).toEqual(["crew", "vitals"]);
    expect(detail).not.toHaveProperty("incident_number");
  });

  it("gives back no NULL anywhere in a full chart either", async () => {
    const saved = await save(ambulanceChart());

    expect(hasNull(await charts.findById(saved.chart_id))).toBe(false);
  });

  it("keeps a many-row section that is an empty list, and an empty SET, as nothing at all", async () => {
    const saved = await save(clinicChart({ sections: { crew: [{ user_id: providerId }], vitals: [], chart_patient_info: { history_given_by: [], history_of_present_illness: "x" } } }));

    const detail = await charts.findById(saved.chart_id);

    expect(detail!.sections).not.toHaveProperty("vitals");
    expect(detail!.sections.chart_patient_info).toEqual({ history_given_by: [], history_of_present_illness: "x" });
  });

  it("puts many-row sections in time order, whatever order they were saved in", async () => {
    const saved = await save(
      clinicChart({
        sections: {
          crew: [{ user_id: providerId }],
          vitals: [{ recorded_at: at("09:50"), heart_rate: 3 }, { recorded_at: at("09:10"), heart_rate: 1 }, { recorded_at: at("09:30"), heart_rate: 2 }],
          medications_given: [{ medication_name: "late", given_at: at("09:40"), is_infusion: false }, { medication_name: "early", given_at: at("09:15"), is_infusion: false }],
        },
      })
    );

    const detail = await charts.findById(saved.chart_id);

    expect(detail!.sections.vitals!.map((v) => v.heart_rate)).toEqual([1, 2, 3]);
    expect(detail!.sections.medications_given!.map((m) => m.medication_name)).toEqual(["early", "late"]);
  });

  it("links a consent form's signatures to their attachments by uuid, never the storage key", async () => {
    const saved = await save(
      clinicChart({
        sections: {
          crew: [{ user_id: providerId }],
          consent_forms: [
            { form_type: "ama", language: "es", signer_name: "P", signed_at: at("10:00"), text_version: 1, witness_name: "W",
              signature_key: `uploads/${marker}/patient.png`, witness_signature_key: `uploads/${marker}/witness.png` },
          ],
        },
      })
    );

    const detail = await charts.findById(saved.chart_id);
    const attachments = await createAttachmentRepository(db).listByChart(saved.chart_id);

    const [form] = detail!.sections.consent_forms!;
    expect(form.signature_attachment_uuid).toBe(attachments[0].attachment_uuid);
    expect(form.witness_signature_attachment_uuid).toBe(attachments[1].attachment_uuid);
    expect(JSON.stringify(detail)).not.toContain("uploads/");
    expect(form).not.toHaveProperty("signature_key");
  });

  it("finds a chart by its uuid, the same as by its id", async () => {
    const saved = await save(ambulanceChart());

    expect(await charts.findByUuid(saved.chart_uuid)).toEqual(await charts.findById(saved.chart_id));
  });

  it("returns undefined for a chart that does not exist", async () => {
    expect(await charts.findById(99999999)).toBeUndefined();
    expect(await charts.findByUuid(randomUUID())).toBeUndefined();
  });

  it("reads a chart from the old seed data, which has no uuid, creator or narrative", async (context) => {
    const old = await db.selectFrom("charts").select("chart_id").where("created_by", "is", null).where("chart_uuid", "is", null).limit(1).executeTakeFirst();
    if (!old) return context.skip();

    const detail = await charts.findById(old.chart_id);

    expect(detail).toBeDefined();
    expect(detail).not.toHaveProperty("chart_uuid");
    expect(detail).not.toHaveProperty("created_by");
    expect(detail).not.toHaveProperty("narrative");
    // an old label such as "B/P check"
    expect(typeof detail!.nature_of_call).toBe("string"); 
    expect(detail!.sections).toEqual({});
    expect(hasNull(detail)).toBe(false);
  });
});
