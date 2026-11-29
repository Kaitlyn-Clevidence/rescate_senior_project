// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests the parser that turns the JSON a form sends into a typed chart:
// that valid input becomes the right typed values (dates included), and that
// every kind of mistake is reported with the field it is on.

import { describe, expect, it } from "vitest";
import { SECTION_REGISTRY } from "../src/domain/sections.js";
import { PARSED_SECTION_KEYS, parseSubmission } from "../src/http/submissionParser.js";
import type { Issue } from "../src/services/errors.js";

function body(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    call_type: "clinic",
    nature_of_call: "bp_check",
    encounter_date: "2026-11-28T10:00:00",
    narrative: "Blood pressure check.",
    patient: { new_patient: { estimated_age: 40 } },
    clinic: { reason_for_visit: "check" },
    sections: {
      crew: [{ user_id: 2 }],
      vitals: [{ recorded_at: "2026-11-28T10:05:00", heart_rate: 72, temperature: 36.8 }],
      consent_forms: [
        { form_type: "consent", language: "es", signer_name: "Maria Lopez", 
          signed_at: "2026-11-28T10:30:00", text_version: 1 },
      ],
    },
    ...overrides,
  };
}

interface Parsed {
  call_type: string;
  encounter_date: Date;
  patient: unknown;
  clinic?: Record<string, unknown>;
  ambulance?: Record<string, unknown>;
  sections: Record<string, { [i: number]: Record<string, unknown> } & Record<string, unknown>>;
}

function issuesOf(input: unknown): Issue[] {
  const result = parseSubmission(input);
  if (result.ok) throw new Error("expected the body to be rejected");
  return result.issues;
}
const codeAt = (issues: Issue[], field: string) => issues.find((i) => i.field === field)?.code;

describe("a valid chart", () => {
  it("becomes a typed chart, with every date string turned into a Date", () => {
    const result = parseSubmission(body());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const chart = result.value as unknown as Parsed;
    expect(chart.call_type).toBe("clinic");
    expect(chart.encounter_date).toEqual(new Date(2026, 10, 28, 10, 0, 0));
    expect(chart.sections.vitals[0].recorded_at).toEqual(new Date(2026, 10, 28, 10, 5, 0));
    expect(chart.sections.vitals[0]).toMatchObject({ heart_rate: 72, temperature: 36.8 });
    expect(chart.sections.consent_forms[0].signed_at).toBeInstanceOf(Date);
    expect(chart.patient).toEqual({ new_patient: { estimated_age: 40 } });
    expect(chart.clinic).toEqual({ reason_for_visit: "check" });
  });

  it("keeps the checkboxes", () => {
    const result = parseSubmission(body({ options: { transport: true, full_chart: false } }));

    expect(result.ok && result.value.options).toEqual({ transport: true, full_chart: false });
  });

  it("treats null as left empty, and leaves it out", () => {
    const result = parseSubmission(
      body({ narrative: "ok", trauma_cause_id: null, incident_number: null, clinic: { reason_for_visit: null } })
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).not.toHaveProperty("trauma_cause_id");
    expect(result.value).not.toHaveProperty("incident_number");
    expect((result.value as unknown as Parsed).clinic).toEqual({});
  });

  it("works with an ambulance chart and its block", () => {
    const result = parseSubmission(
      body({ call_type: "ambulance", clinic: undefined, ambulance: {
         call_category: "scene", dispatch_at: "2026-11-28T09:40:00Z" 
        } })
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((result.value as unknown as Parsed).ambulance?.dispatch_at).toEqual(new Date(Date.UTC(2026, 10, 28, 9, 40, 0)));
  });

  it("works with an existing patient", () => {
    const result = parseSubmission(body({ patient: { patient_id: 12 } }));

    expect(result.ok && result.value.patient).toEqual({ patient_id: 12 });
  });

  it("works with no sections at all", () => {
    const result = parseSubmission(body({ sections: undefined }));

    expect(result.ok && result.value.sections).toEqual({});
  });
});

describe("dates", () => {
  it("reads a date and time with a zone as that exact moment", () => {
    const result = parseSubmission(body({ encounter_date: "2026-11-28T10:30:00Z" }));

    expect(result.ok && result.value.encounter_date).toEqual(new Date(Date.UTC(2026, 10, 28, 10, 30, 0)));
  });

  it("reads a date and time with no zone as local time", () => {
    const result = parseSubmission(body({ encounter_date: "2026-11-28T10:30" }));

    expect(result.ok && result.value.encounter_date).toEqual(new Date(2026, 10, 28, 10, 30, 0));
  });

  it("reads a birth date as noon that day in local time, so no time zone can move it a day", () => {
    const result = parseSubmission(body({ patient: { new_patient: { birth_date: "1985-08-20" } } }));

    const born = (result.ok && (result.value.patient as unknown as { new_patient: { birth_date: Date } }).new_patient.birth_date) as Date;
    expect(born).toEqual(new Date(1985, 7, 20, 12, 0, 0));
    expect(born.getDate()).toBe(20);
  });

  it.each([
    "yesterday", "2026-13-45T10:00:00", "28/11/2026", "", "2026-11-28",
    "11/28/2026 10:00", "Nov 28, 2026 10:00", "2026/11/28 10:00",
  ])(
    "rejects %j as an encounter date (a date and time is required, not just a date)",
    (text) => {
      const issues = issuesOf(body({ encounter_date: text }));

      expect(codeAt(issues, "encounter_date")).toMatch(/invalid_date|required/);
    }
  );

  it("rejects a date that does not exist, like February 31", () => {
    const issues = issuesOf(body({ patient: { new_patient: { birth_date: "2026-02-31" } } }));

    expect(codeAt(issues, "patient.new_patient.birth_date")).toBe("invalid_date");
  });

  it("rejects a number where a date is expected", () => {
    expect(codeAt(issuesOf(body({ encounter_date: 1764324000000 })), "encounter_date")).toBe("invalid_date");
  });
});

describe("mistakes are reported with the field they are on", () => {
  it("rejects a body that is not an object", () => {
    expect(codeAt(issuesOf("a chart"), "body")).toBe("invalid_type");
    expect(codeAt(issuesOf(null), "body")).toBe("invalid_type");
    expect(codeAt(issuesOf([body()]), "body")).toBe("invalid_type");
  });

  it("rejects an unknown top-level field", () => {
    expect(codeAt(issuesOf(body({ nature: "x" })), "nature")).toBe("unknown_field");
  });

  it("rejects created_by, which the server sets", () => {
    expect(codeAt(issuesOf(body({ created_by: 7 })), "created_by")).toBe("not_allowed");
  });

  it("rejects an unknown section, and an unknown field inside a row, naming the row", () => {
    const issues = issuesOf(
      body({
        sections: {
          vitalz: [],
          vitals: [{ recorded_at: "2026-11-28T10:05:00" }, { recorded_at: "2026-11-28T10:10:00", heart_rte: 70 }],
        },
      })
    );

    expect(codeAt(issues, "sections.vitalz")).toBe("unknown_field");
    expect(codeAt(issues, "sections.vitals.1.heart_rte")).toBe("unknown_field");
  });

  it("rejects the wrong type, and names the field", () => {
    const issues = issuesOf(
      body({
        sections: { vitals: [{ recorded_at: "2026-11-28T10:05:00", heart_rate: "72", temperature: "hot" }] },
        narrative: 5,
      })
    );

    expect(codeAt(issues, "sections.vitals.0.heart_rate")).toBe("invalid_type");
    expect(codeAt(issues, "sections.vitals.0.temperature")).toBe("invalid_type");
    expect(codeAt(issues, "narrative")).toBe("invalid_type");
  });

  it("rejects a decimal where a whole number is required", () => {
    const issues = issuesOf(body({ sections: { vitals: [{ recorded_at: "2026-11-28T10:05:00", heart_rate: 72.5 }] } }));

    expect(codeAt(issues, "sections.vitals.0.heart_rate")).toBe("invalid_type");
  });

  it("rejects a number below zero for a column that cannot be negative, but allows a negative RASS", () => {
    const issues = issuesOf(body({ sections: { vitals: [{ recorded_at: "2026-11-28T10:05:00", heart_rate: -5 }] } }));
    const ok = parseSubmission(body({ sections: { vitals: [{ recorded_at: "2026-11-28T10:05:00", rass: -3 }] } }));

    expect(codeAt(issues, "sections.vitals.0.heart_rate")).toBe("out_of_range");
    expect(ok.ok).toBe(true);
  });

  it.each([-6, 5])("rejects a RASS of %s (it goes from -5 to 4)", (rass) => {
    const issues = issuesOf(body({ sections: { vitals: [{ recorded_at: "2026-11-28T10:05:00", rass }] } }));

    expect(codeAt(issues, "sections.vitals.0.rass")).toBe("out_of_range");
  });

  it("rejects a decimal too big for its column", () => {
    const issues = issuesOf(
      body({ sections: { vitals: [{ recorded_at: "2026-11-28T10:05:00", temperature: 1000 }], chart_patient_info: { weight: 10000 } } })
    );

    expect(codeAt(issues, "sections.vitals.0.temperature")).toBe("out_of_range");
    expect(codeAt(issues, "sections.chart_patient_info.weight")).toBe("out_of_range");
  });

  it("rejects text longer than its column, but allows exactly the limit", () => {
    const tooLong = issuesOf(body({ sections: { wound_care: { wound_location: "x".repeat(51) } } }));
    const exact = parseSubmission(body({ sections: { wound_care: { wound_location: "x".repeat(50) } } }));

    expect(codeAt(tooLong, "sections.wound_care.wound_location")).toBe("too_long");
    expect(exact.ok).toBe(true);
  });

  it("rejects a value that is not one of the choices, for a single choice and for a list", () => {
    const issues = issuesOf(
      body({
        call_type: "helicopter",
        sections: { chart_patient_info: { classification: "elderly", history_given_by: ["patient", "neighbor"] } },
      })
    );

    expect(codeAt(issues, "call_type")).toBe("invalid_option");
    expect(codeAt(issues, "sections.chart_patient_info.classification")).toBe("invalid_option");
    expect(codeAt(issues, "sections.chart_patient_info.history_given_by")).toBe("invalid_option");
  });

  it("requires the fields a row needs, naming the row", () => {
    const issues = issuesOf(
      body({ sections: { vitals: [{ heart_rate: 70 }], medications_given: [{ medication_name: "x" }] } })
    );

    expect(codeAt(issues, "sections.vitals.0.recorded_at")).toBe("required");
    expect(codeAt(issues, "sections.medications_given.0.given_at")).toBe("required");
  });

  it("requires a text version of 1 or more on a consent form", () => {
    const form = { form_type: "consent", language: "es", signer_name: "X", signed_at: "2026-11-28T10:30:00" };
    const issues = issuesOf(body({ sections: { consent_forms: [{ ...form, text_version: 0 }] } }));

    expect(codeAt(issues, "sections.consent_forms.0.text_version")).toBe("out_of_range");
    expect(parseSubmission(body({ sections: { consent_forms: [{ ...form, text_version: 1 }] } })).ok).toBe(true);
  });

  it("requires the top-level fields, and treats a blank nature as missing", () => {
    const issues = issuesOf({ sections: {} });

    for (const field of ["call_type", "nature_of_call", "encounter_date", "patient"]) {
      expect(codeAt(issues, field), field).toBe("required");
    }
    expect(codeAt(issuesOf(body({ nature_of_call: "  " })), "nature_of_call")).toBe("required");
  });

  it("expects a list for a many-row section and an object for a one-row section", () => {
    const issues = issuesOf(body({ sections: { vitals: { heart_rate: 70 }, wound_care: [{}] } }));

    expect(codeAt(issues, "sections.vitals")).toBe("invalid_type");
    expect(codeAt(issues, "sections.wound_care")).toBe("invalid_type");
  });

  it("rejects a non-boolean checkbox and an unknown checkbox", () => {
    const issues = issuesOf(body({ options: { transport: "yes", color: "red" } }));

    expect(codeAt(issues, "options.transport")).toBe("invalid_type");
    expect(codeAt(issues, "options.color")).toBe("unknown_field");
  });

  it("reports every problem at once, not just the first", () => {
    const issues = issuesOf(
      body({ narrative: 1, encounter_date: "x", sections: { vitals: [{ recorded_at: "2026-11-28T10:05:00", heart_rate: -1 }] } })
    );

    expect(issues.length).toBeGreaterThanOrEqual(3);
  });

  it("gives each problem a code and an English message", () => {
    const [issue] = issuesOf(body({ created_by: 7 }));

    expect(issue).toEqual({ field: "created_by", code: "not_allowed", message: expect.stringContaining("server") });
  });
});

describe("the patient", () => {
  it("rejects a patient with neither an id nor a new patient", () => {
    expect(codeAt(issuesOf(body({ patient: {} })), "patient")).toBe("invalid_type");
    expect(codeAt(issuesOf(body({ patient: "Maria" })), "patient")).toBe("required");
  });

  it("rejects a patient id of 0 or a decimal", () => {
    expect(codeAt(issuesOf(body({ patient: { patient_id: 0 } })), "patient.patient_id")).toBe("out_of_range");
    expect(codeAt(issuesOf(body({ patient: { patient_id: 1.5 } })), "patient.patient_id")).toBe("invalid_type");
  });

  it("does not allow new patient details next to a patient id", () => {
    const issues = issuesOf(body({ patient: { patient_id: 3, new_patient: { estimated_age: 5 } } }));

    expect(codeAt(issues, "patient.new_patient")).toBe("unknown_field");
  });

  it("checks the new patient's fields", () => {
    const issues = issuesOf(
      body({ patient: { new_patient: { estimated_age: 131, gender: "MF", email: 5, middle_name: "x" } } })
    );

    expect(codeAt(issues, "patient.new_patient.estimated_age")).toBe("out_of_range");
    expect(codeAt(issues, "patient.new_patient.gender")).toBe("too_long");
    expect(codeAt(issues, "patient.new_patient.email")).toBe("invalid_type");
    expect(codeAt(issues, "patient.new_patient.middle_name")).toBe("unknown_field");
  });

  it("accepts a new patient with nothing filled in (the service decides if that is enough)", () => {
    expect(parseSubmission(body({ patient: { new_patient: {} } })).ok).toBe(true);
  });
});

describe("coverage", () => {
  it("knows every section the registry has (except the two call-type blocks)", () => {
    const registrySections = Object.keys(SECTION_REGISTRY).filter((k) => k !== "clinic" && k !== "ambulance");

    expect([...PARSED_SECTION_KEYS].sort()).toEqual(registrySections.sort());
  });

  it("accepts every section, filled in, with a valid row", () => {
    const rows: Record<string, unknown> = {
      crew: [{ user_id: 2, role_on_call: "driver" }],
      vehicle_accident: { type: "atv", impact: ["side"], estimated_speed: 20, safety_equipment: ["helmet"], ejection: false },
      chart_patient_info: { weight: 70.5, classification: "adult", braslow_color: "Blue", history_given_by: ["patient"], history_of_present_illness: "x" },
      vitals: [{ recorded_at: "2026-11-28T10:05:00", rass: -1, blood_glucose: 95 }],
      medications_given: [{ medication_name: "x", given_at: "2026-11-28T10:05:00", is_infusion: true, infusion_rate: 2.5 }],
      wound_care: { wound_location: "hand", sutures_removed: 4 },
      obstetrics: { gravida: 2, due_date: "2026-12-25", vaginal_bleeding: false, baby_sex: "F", born: "alive" },
      transport: { destination: "Carson Tahoe", in_transport_at: "2026-11-28T10:30:00" },
      procedures_performed: [{ procedure_code: "oxygen", performed_at: "2026-11-28T10:05:00", performed_by: 2, details: { lpm: 4 } }],
      fluid_intake_output: [{ kind: "iv fluids", phase: "transport", amount: 500 }],
      physical_exam: [{ region: "abdomen", finding: "tender" }, { region: "lower_arm", side: "left", finding: "swollen" }],
      assessments: { pulse_strength: "weak", burn_calculation: 18.5, stroke_facial_droop: true },
      consent_forms: [{ form_type: "ama", language: "es", signer_name: "X", signed_at: "2026-11-28T10:30:00", text_version: 2, witness_name: "W", witness_signed_at: "2026-11-28T10:31:00" }],
    };

    const result = parseSubmission(body({ sections: rows }));

    expect(result.ok, JSON.stringify(!result.ok && result.issues)).toBe(true);
    if (!result.ok) return;
    const sections = result.value.sections as unknown as Record<string, Record<string, unknown> & { [i: number]: Record<string, unknown> }>;
    expect(Object.keys(sections).sort()).toEqual(Object.keys(rows).sort());
    expect(sections.obstetrics.due_date).toEqual(new Date(2026, 11, 25, 12, 0, 0));
    expect(sections.procedures_performed[0].details).toEqual({ lpm: 4 });
    expect(sections.vehicle_accident.impact).toEqual(["side"]);
  });
});
