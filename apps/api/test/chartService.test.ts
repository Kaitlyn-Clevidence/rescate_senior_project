// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests the rules in ChartService: who may submit, what makes a chart
// invalid, and what is passed on to be saved. The repositories are replaced by
// small in-memory stand-ins that only supply facts (which users exist, which
// trauma causes are active); every assertion is about what the service decides.

import { describe, expect, it } from "vitest";
import type { NewChart } from "../src/domain/Chart.js";
import { ForbiddenError, ValidationError, type Issue } from "../src/services/errors.js";
import {
  createChartService,
  type Actor,
  type ChartSubmission,
} from "../src/services/ChartService.js";

// ---- stand-ins for the data the rules look up ----
const staff = new Map([
  [1, { user_id: 1, name: "Admin", role: "admin" as const, certifications: null, is_active: true }],
  [2, { user_id: 2, name: "Provider A", role: "provider" as const, certifications: null, is_active: true }],
  [3, { user_id: 3, name: "Provider B", role: "provider" as const, certifications: null, is_active: true }],
  [4, { user_id: 4, name: "Trainee", role: "trainee" as const, certifications: null, is_active: true }],
  [5, { user_id: 5, name: "Retired Provider", role: "provider" as const, certifications: null, is_active: false }],
]);
const patients = new Map([
  [10, { patient_id: 10, first_name: "A", last_name: "B", birth_date: new Date("1990-01-01T12:00:00"), estimated_age: null, gender: "F" }],
  [11, { patient_id: 11, first_name: "C", last_name: "D", birth_date: null, estimated_age: 35, gender: null }],
  [12, { patient_id: 12, first_name: "E", last_name: "F", birth_date: null, estimated_age: null, gender: null }],
]);
const causes = new Map([
  [1, { trauma_cause_id: 1, code: "fall", name_en: "Fall", name_es: "Caída", is_active: true }],
  [2, { trauma_cause_id: 2, code: "old", name_en: "Old", name_es: "Vieja", is_active: false }],
]);

function setup() {
  const inserted: NewChart[] = [];
  const service = createChartService({
    charts: {
      insertSubmitted: async (chart) => {
        inserted.push(chart);
        return { chart_id: 500 + inserted.length, chart_uuid: `uuid-${inserted.length}` };
      },
    },
    patients: { getPatientById: async (id) => patients.get(id) },
    users: { findByIds: async (ids) => ids.flatMap((id) => staff.get(id) ?? []) },
    traumaCauses: { findById: async (id) => causes.get(id) },
  });
  return { service, inserted };
}

const provider: Actor = { user_id: 2, role: "provider" };
const admin: Actor = { user_id: 1, role: "admin" };
const trainee: Actor = { user_id: 4, role: "trainee" };
const board: Actor = { user_id: 6, role: "board" };

const when = new Date("2026-11-28T10:00:00");
const consent = [
  { form_type: "consent" as const, language: "es" as const, signer_name: "Maria Lopez", signed_at: when, text_version: 1 },
];
const vitals = [{ recorded_at: when, heart_rate: 72 }];
const patientInfo = { medication_allergies: "none" };

function bpCheck(overrides: Partial<ChartSubmission> = {}): ChartSubmission {
  return {
    call_type: "clinic",
    nature_of_call: "bp_check",
    encounter_date: when,
    narrative: "Patient came in for a blood pressure check.",
    patient: { new_patient: { estimated_age: 40 } },
    clinic: {},
    sections: { crew: [{ user_id: 2 }], vitals, consent_forms: consent },
    ...overrides,
  } as ChartSubmission;
}

function ambulanceTrauma(overrides: Partial<ChartSubmission> = {}): ChartSubmission {
  return {
    call_type: "ambulance",
    nature_of_call: "trauma",
    encounter_date: when,
    narrative: "Two-car collision on the highway.",
    trauma_cause_id: 1,
    patient: { patient_id: 10 },
    ambulance: { call_category: "scene" },
    sections: {
      crew: [{ user_id: 2 }, { user_id: 4 }],
      chart_patient_info: { history_of_present_illness: "neck pain" },
      vitals,
      consent_forms: consent,
    },
    ...overrides,
  } as ChartSubmission;
}

async function issuesFor(submission: ChartSubmission, actor: Actor = provider): Promise<Issue[]> {
  const { service } = setup();
  try {
    await service.submit(actor, submission);
    return [];
  } catch (error) {
    if (error instanceof ValidationError) return error.issues;
    throw error;
  }
}
const fields = (issues: Issue[]) => issues.map((i) => i.field);
const codeAt = (issues: Issue[], field: string) => issues.find((i) => i.field === field)?.code;

describe("who may submit", () => {
  it("saves a provider's chart with the provider as the creator", async () => {
    const { service, inserted } = setup();

    const result = await service.submit(provider, bpCheck());

    expect(result).toEqual({ status: "saved", chart_id: 501, chart_uuid: "uuid-1" });
    expect(inserted).toHaveLength(1);
    expect(inserted[0].created_by).toBe(2);
  });

  it("saves an admin's chart with the admin as the creator", async () => {
    const { service, inserted } = setup();

    await service.submit(admin, bpCheck());

    expect(inserted[0].created_by).toBe(1);
  });

  it("ignores a creator sent in the chart and uses who is logged in", async () => {
    const { service, inserted } = setup();

    await service.submit(provider, { ...bpCheck(), created_by: 999 } as never);

    expect(inserted[0].created_by).toBe(2);
  });

  it("checks a trainee's chart like any other, then throws it away without saving", async () => {
    const { service, inserted } = setup();

    expect(await service.submit(trainee, bpCheck())).toEqual({ status: "practice_discarded" });
    expect(inserted).toEqual([]);
  });

  it("still reports every problem on a trainee's chart", async () => {
    const issues = await issuesFor(bpCheck({ narrative: "  " }), trainee);

    expect(fields(issues)).toContain("narrative");
  });

  it("refuses a board member, even before looking at the chart", async () => {
    const { service, inserted } = setup();

    await expect(service.submit(board, bpCheck())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.submit(board, {} as never)).rejects.toThrow("Board members cannot create charts");
    expect(inserted).toEqual([]);
  });

  it("refuses an unknown role", async () => {
    const { service } = setup();

    await expect(
      service.submit({ user_id: 9, role: "janitor" as never }, bpCheck())
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("does not save anything when the chart has a problem", async () => {
    const { service, inserted } = setup();

    await expect(service.submit(provider, bpCheck({ narrative: "" }))).rejects.toBeInstanceOf(ValidationError);
    expect(inserted).toEqual([]);
  });
});

describe("what is passed on to be saved", () => {
  it("removes the checkboxes and keeps the rest of the chart", async () => {
    const { service, inserted } = setup();

    await service.submit(provider, bpCheck({ options: { full_chart: false } }));

    expect(inserted[0]).not.toHaveProperty("options");
    expect(inserted[0]).toMatchObject({
      call_type: "clinic",
      nature_of_call: "bp_check",
      narrative: "Patient came in for a blood pressure check.",
    });
  });

  it("leaves the history of present illness unset when a short form never collects it", async () => {
    const { service, inserted } = setup();
    const injection = bpCheck({
      nature_of_call: "injection",
      sections: {
        crew: [{ user_id: 2 }],
        chart_patient_info: patientInfo,
        medications_given: [{ medication_name: "ketorolac", given_at: when }],
        consent_forms: consent,
      },
    });

    await service.submit(provider, injection);

    expect(inserted[0].sections.chart_patient_info?.history_of_present_illness).toBeUndefined();
    expect(inserted[0].sections.chart_patient_info?.medication_allergies).toBe("none");
  });

  it("keeps a history of present illness that was entered", async () => {
    const { service, inserted } = setup();

    await service.submit(provider, ambulanceTrauma());

    expect(inserted[0].sections.chart_patient_info?.history_of_present_illness).toBe("neck pain");
  });
});

describe("the narrative, date and call block", () => {
  it.each([undefined, "", "   "])("requires a narrative (%j)", async (narrative) => {
    const issues = await issuesFor(bpCheck({ narrative: narrative as never }));

    expect(codeAt(issues, "narrative")).toBe("required");
  });

  it("requires a valid encounter date", async () => {
    const issues = await issuesFor(bpCheck({ encounter_date: new Date("nope") }));

    expect(codeAt(issues, "encounter_date")).toBe("invalid_date");
  });

  it("rejects a nature that does not exist, and reports only that", async () => {
    const issues = await issuesFor(bpCheck({ nature_of_call: "assault" as never }));

    expect(issues).toHaveLength(1);
    expect(codeAt(issues, "nature_of_call")).toBe("unknown_nature");
  });

  it.each(["bp_check", "injection", "minor_wound", "suture_removal"] as const)(
    "rejects %s on an ambulance chart, and reports only that",
    async (nature) => {
      const issues = await issuesFor(bpCheck({ call_type: "ambulance", nature_of_call: nature }));

      expect(issues).toHaveLength(1);
      expect(codeAt(issues, "nature_of_call")).toBe("not_allowed_for_call_type");
    },
  );

  it("still accepts a both-sides nature on an ambulance chart", async () => {
    const issues = await issuesFor(bpCheck({ call_type: "ambulance", nature_of_call: "cardiac" }));

    expect(issues.some((i) => i.code === "not_allowed_for_call_type")).toBe(false);
  });

  it("rejects a call type that does not exist", async () => {
    const issues = await issuesFor(bpCheck({ call_type: "helicopter" as never }));

    expect(codeAt(issues, "call_type")).toBe("unknown_call_type");
  });

  it("requires the clinic block on a clinic chart", async () => {
    const issues = await issuesFor({ ...bpCheck(), clinic: undefined } as never);

    expect(codeAt(issues, "clinic")).toBe("required");
  });

  it("requires the ambulance block, with a call category, on an ambulance chart", async () => {
    const missing = await issuesFor({ ...ambulanceTrauma(), ambulance: undefined } as never);
    const noCategory = await issuesFor({ ...ambulanceTrauma(), ambulance: {} } as never);

    expect(codeAt(missing, "ambulance")).toBe("required");
    expect(codeAt(noCategory, "ambulance.call_category")).toBe("required");
  });
});

describe("the patient: a birth date or an estimated age is always required", () => {
  it("accepts a new patient with only an estimated age, or only a birth date", async () => {
    expect(await issuesFor(bpCheck({ patient: { new_patient: { estimated_age: 40 } } }))).toEqual([]);
    expect(
      await issuesFor(bpCheck({ patient: { new_patient: { birth_date: new Date("1985-08-20T12:00:00") } } }))
    ).toEqual([]);
  });

  it("accepts a new patient with no name and no gender", async () => {
    expect(await issuesFor(bpCheck({ patient: { new_patient: { estimated_age: 7 } } }))).toEqual([]);
  });

  it("rejects a new patient with neither", async () => {
    const issues = await issuesFor(bpCheck({ patient: { new_patient: { first_name: "Maria" } } }));

    expect(codeAt(issues, "patient")).toBe("age_required");
  });

  it.each([-1, 131, 40.5])("rejects an estimated age of %s", async (age) => {
    const issues = await issuesFor(bpCheck({ patient: { new_patient: { estimated_age: age } } }));

    expect(codeAt(issues, "patient.estimated_age")).toBe("invalid_age");
  });

  it("rejects a birth date in the future", async () => {
    const future = new Date(Date.now() + 86_400_000);
    const issues = await issuesFor(bpCheck({ patient: { new_patient: { birth_date: future } } }));

    expect(codeAt(issues, "patient.birth_date")).toBe("invalid_date");
  });

  it("accepts an existing patient who has a birth date, or only an estimated age", async () => {
    expect(await issuesFor(bpCheck({ patient: { patient_id: 10 } }))).toEqual([]);
    expect(await issuesFor(bpCheck({ patient: { patient_id: 11 } }))).toEqual([]);
  });

  it("rejects an existing patient who has neither on record", async () => {
    const issues = await issuesFor(bpCheck({ patient: { patient_id: 12 } }));

    expect(codeAt(issues, "patient")).toBe("age_required");
  });

  it("rejects an existing patient that does not exist", async () => {
    const issues = await issuesFor(bpCheck({ patient: { patient_id: 999 } }));

    expect(codeAt(issues, "patient.patient_id")).toBe("not_found");
  });

  it("requires a patient at all", async () => {
    const issues = await issuesFor({ ...bpCheck(), patient: undefined } as never);

    expect(codeAt(issues, "patient")).toBe("required");
  });
});

describe("the sections each nature requires", () => {
  it("B/P check short form needs vitals", async () => {
    const issues = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 2 }], consent_forms: consent } })
    );

    expect(codeAt(issues, "sections.vitals")).toBe("required");
    expect(fields(issues)).not.toContain("sections.chart_patient_info");
  });

  it("treats an empty list the same as a missing section", async () => {
    const issues = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 2 }], vitals: [], consent_forms: consent } })
    );

    expect(codeAt(issues, "sections.vitals")).toBe("required");
  });

  it("injection short form needs patient info and a medication", async () => {
    const issues = await issuesFor(
      bpCheck({ nature_of_call: "injection", sections: { crew: [{ user_id: 2 }], consent_forms: consent } })
    );

    expect(fields(issues)).toEqual(
      expect.arrayContaining(["sections.chart_patient_info", "sections.medications_given"])
    );
  });

  it("a nature with no short form needs the full chart, and every missing section is reported at once", async () => {
    const issues = await issuesFor(
      bpCheck({ nature_of_call: "cardiac", sections: { crew: [{ user_id: 2 }], consent_forms: consent } })
    );

    expect(fields(issues)).toEqual(
      expect.arrayContaining(["sections.chart_patient_info", "sections.vitals"])
    );
  });

  it("ticking full chart on a short-form nature requires the full chart", async () => {
    const issues = await issuesFor(bpCheck({ options: { full_chart: true } }));

    expect(codeAt(issues, "sections.chart_patient_info")).toBe("required");
  });

  it("OB requires the obstetrics section, other natures do not", async () => {
    const full = {
      crew: [{ user_id: 2 }],
      chart_patient_info: { history_of_present_illness: "x" },
      vitals,
      consent_forms: consent,
    };

    expect(codeAt(await issuesFor(bpCheck({ nature_of_call: "ob", sections: full })), "sections.obstetrics")).toBe("required");
    expect(fields(await issuesFor(bpCheck({ nature_of_call: "pulmonary", sections: full })))).not.toContain("sections.obstetrics");
  });

  it("always requires a consent or AMA form", async () => {
    const issues = await issuesFor(bpCheck({ sections: { crew: [{ user_id: 2 }], vitals } }));

    expect(codeAt(issues, "sections.consent_forms")).toBe("required");
  });

  it("rejects a section that cannot be on this call type", async () => {
    const issues = await issuesFor(
      bpCheck({
        sections: { crew: [{ user_id: 2 }], vitals, consent_forms: consent, vehicle_accident: { type: "atv" } },
      })
    );

    expect(codeAt(issues, "sections.vehicle_accident")).toBe("not_allowed");
  });

  it("allows a vehicle accident on an ambulance chart", async () => {
    const chart = ambulanceTrauma();
    chart.sections = { ...chart.sections, vehicle_accident: { type: "atv" } };

    expect(await issuesFor(chart)).toEqual([]);
  });

  it("rejects a section name it does not know", async () => {
    const chart = bpCheck();
    (chart.sections as Record<string, unknown>).vitalz = vitals;

    expect(codeAt(await issuesFor(chart), "sections.vitalz")).toBe("not_allowed");
  });
});

describe("consent and AMA", () => {
  it.each(["", "  "])("requires the signer's name (%j)", async (name) => {
    const issues = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 2 }], vitals, consent_forms: [{ ...consent[0], signer_name: name }] } })
    );

    expect(codeAt(issues, "sections.consent_forms.0.signer_name")).toBe("required");
  });

  it("requires a witness on an AMA form", async () => {
    const ama = { ...consent[0], form_type: "ama" as const };
    const issues = await issuesFor(bpCheck({ sections: { consent_forms: [ama] } }));

    expect(codeAt(issues, "sections.consent_forms.0.witness_name")).toBe("witness_required");
  });

  it("needs nothing but the AMA form, with a witness: no vitals, no crew", async () => {
    const { service, inserted } = setup();
    const ama = { ...consent[0], form_type: "ama" as const, witness_name: "Test Witness" };

    const result = await service.submit(provider, bpCheck({ nature_of_call: "cardiac", sections: { consent_forms: [ama] } }));

    expect(result.status).toBe("saved");
    expect(inserted[0].sections.vitals).toBeUndefined();
  });

  it("still needs a narrative and a patient age on an AMA chart", async () => {
    const ama = { ...consent[0], form_type: "ama" as const, witness_name: "W" };
    const issues = await issuesFor(
      bpCheck({ narrative: "", patient: { new_patient: {} }, sections: { consent_forms: [ama] } })
    );

    expect(fields(issues)).toEqual(expect.arrayContaining(["narrative", "patient"]));
  });

  it.each(["medications_given", "procedures_performed", "wound_care", "fluid_intake_output"])(
    "does not allow %s on an AMA chart, since no care is given",
    async (section) => {
      const ama = { ...consent[0], form_type: "ama" as const, witness_name: "W" };
      const sections = { consent_forms: [ama], [section]: section.endsWith("care") ? {} : [{}] };

      const issues = await issuesFor(bpCheck({ sections: sections as never }));

      expect(codeAt(issues, `sections.${section}`)).toBe("not_allowed_with_ama");
    }
  );
});

describe("the crew", () => {
  it("requires a crew on every non-AMA chart", async () => {
    const issues = await issuesFor(bpCheck({ sections: { vitals, consent_forms: consent } }));

    expect(codeAt(issues, "sections.crew")).toBe("required");
  });

  it("a clinic chart needs at least one provider among the crew", async () => {
    const onlyTrainee = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 4 }], vitals, consent_forms: consent } })
    );
    const withProvider = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 4 }, { user_id: 3 }], vitals, consent_forms: consent } })
    );

    expect(codeAt(onlyTrainee, "sections.crew")).toBe("provider_required");
    expect(withProvider).toEqual([]);
  });

  it("an admin counts as a provider, so an admin can complete a clinic chart", async () => {
    const adminAlone = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 1 }], vitals, consent_forms: consent } })
    );
    const adminWithTrainee = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 1 }, { user_id: 4 }], vitals, consent_forms: consent } })
    );

    expect(adminAlone).toEqual([]);
    expect(adminWithTrainee).toEqual([]);
  });

  it("rejects a crew member that is not a system user, naming which one", async () => {
    const issues = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 2 }, { user_id: 999 }], vitals, consent_forms: consent } })
    );

    expect(codeAt(issues, "sections.crew.1.user_id")).toBe("not_found");
    expect(fields(issues)).not.toContain("sections.crew.0.user_id");
  });

  it("rejects an inactive provider, who does not count as the provider", async () => {
    const issues = await issuesFor(
      bpCheck({ sections: { crew: [{ user_id: 5 }], vitals, consent_forms: consent } })
    );

    expect(codeAt(issues, "sections.crew.0.user_id")).toBe("inactive");
    expect(codeAt(issues, "sections.crew")).toBe("provider_required");
  });

  it("still checks crew members that are given on an AMA chart, but does not require a provider", async () => {
    const ama = { ...consent[0], form_type: "ama" as const, witness_name: "W" };

    const unknown = await issuesFor(bpCheck({ sections: { consent_forms: [ama], crew: [{ user_id: 999 }] } }));
    const onlyTrainee = await issuesFor(bpCheck({ sections: { consent_forms: [ama], crew: [{ user_id: 4 }] } }));

    expect(codeAt(unknown, "sections.crew.0.user_id")).toBe("not_found");
    expect(onlyTrainee).toEqual([]);
  });

  it("an ambulance crew may be any active users, with no provider required", async () => {
    const chart = ambulanceTrauma();
    chart.sections = { ...chart.sections, crew: [{ user_id: 4 }] };

    expect(await issuesFor(chart)).toEqual([]);
  });
});

describe("transport", () => {
  const baseSections = { crew: [{ user_id: 2 }], vitals, consent_forms: consent };
  const complete = {
    destination: "Carson Tahoe",
    in_transport_at: when,
    arrive_destination_at: when,
    transfer_of_care_at: when,
    transferred_to_doctor: "Dr. Ruiz",
  };

  it("is not required unless it is ticked", async () => {
    expect(await issuesFor(bpCheck())).toEqual([]);
  });

  it("requires the transport section when the box is ticked", async () => {
    const issues = await issuesFor(bpCheck({ options: { transport: true } }));

    expect(codeAt(issues, "sections.transport")).toBe("required");
  });

  it("requires all five transport fields once there is a transport section", async () => {
    const issues = await issuesFor(
      bpCheck({ sections: { ...baseSections, transport: { destination: "Carson Tahoe" } } })
    );

    expect(fields(issues)).toEqual(
      expect.arrayContaining([
        "sections.transport.in_transport_at",
        "sections.transport.arrive_destination_at",
        "sections.transport.transfer_of_care_at",
        "sections.transport.transferred_to_doctor",
      ])
    );
    expect(fields(issues)).not.toContain("sections.transport.destination");
  });

  it("accepts a complete transport", async () => {
    expect(await issuesFor(bpCheck({ sections: { ...baseSections, transport: complete } }))).toEqual([]);
  });
});

describe("the trauma cause", () => {
  it("a Trauma chart needs one", async () => {
    const issues = await issuesFor(ambulanceTrauma({ trauma_cause_id: undefined }));

    expect(codeAt(issues, "trauma_cause_id")).toBe("required");
  });

  it("a Trauma chart with a real, active cause is accepted", async () => {
    expect(await issuesFor(ambulanceTrauma())).toEqual([]);
  });

  it("rejects a cause that does not exist, or one that was retired", async () => {
    expect(codeAt(await issuesFor(ambulanceTrauma({ trauma_cause_id: 99 })), "trauma_cause_id")).toBe("not_found");
    expect(codeAt(await issuesFor(ambulanceTrauma({ trauma_cause_id: 2 })), "trauma_cause_id")).toBe("inactive");
  });

  it("other natures do not need one, but a cause that is given must exist", async () => {
    expect(await issuesFor(bpCheck())).toEqual([]);
    expect(codeAt(await issuesFor(bpCheck({ trauma_cause_id: 99 })), "trauma_cause_id")).toBe("not_found");
  });
});

describe("medications", () => {
  it("every medication needs a name and an administration time", async () => {
    const chart = bpCheck({
      nature_of_call: "injection",
      sections: {
        crew: [{ user_id: 2 }],
        chart_patient_info: patientInfo,
        medications_given: [{ medication_name: " ", given_at: undefined as never }],
        consent_forms: consent,
      },
    });

    const issues = await issuesFor(chart);

    expect(codeAt(issues, "sections.medications_given.0.medication_name")).toBe("required");
    expect(codeAt(issues, "sections.medications_given.0.given_at")).toBe("required");
  });
});

describe("reporting problems", () => {
  it("reports every problem at once, so the form can show them all", async () => {
    const issues = await issuesFor(
      bpCheck({ narrative: "", patient: { new_patient: {} }, sections: { consent_forms: consent } })
    );

    expect(fields(issues)).toEqual(
      expect.arrayContaining(["narrative", "patient", "sections.vitals", "sections.crew"])
    );
  });

  it("gives each problem a stable code and an English message", async () => {
    const [issue] = await issuesFor(bpCheck({ narrative: "" }));

    expect(issue).toEqual({
      field: "narrative",
      code: "required",
      message: expect.stringContaining("narrative"),
    });
  });
});

describe("incident numbers", () => {
  const pattern = /^RSC-\d{8}-[A-Z2-9]{6}$/;
  const duplicate = Object.assign(new Error("Duplicate entry 'x' for key 'uq_charts_incident_number'"), { errno: 1062, code: "ER_DUP_ENTRY" });

  function flaky(failures: number, error: unknown) {
    const tried: (string | undefined)[] = [];
    const service = createChartService({
      charts: {
        insertSubmitted: async (chart) => {
          tried.push(chart.incident_number);
          if (tried.length <= failures) throw error;
          return { chart_id: 700, chart_uuid: "uuid-700" };
        },
      },
      patients: { getPatientById: async (id) => patients.get(id) },
      users: { findByIds: async (ids) => ids.flatMap((id) => staff.get(id) ?? []) },
      traumaCauses: { findById: async (id) => causes.get(id) },
    });
    return { service, tried };
  }

  it("makes one when the chart has none, and never saves a chart without one", async () => {
    const { service, inserted } = setup();

    await service.submit(provider, bpCheck());

    expect(inserted[0].incident_number).toMatch(pattern);
  });

  it("hands out different numbers", () => {
    const { service } = setup();
    const numbers = new Set(Array.from({ length: 500 }, () => service.newIncidentNumber()));

    expect(numbers.size).toBe(500);
    expect([...numbers].every((n) => pattern.test(n))).toBe(true);
  });

  it("keeps the number the form was given", async () => {
    const { service, inserted } = setup();

    await service.submit(provider, bpCheck({ incident_number: "RSC-20261128-ABCDEF" }));

    expect(inserted[0].incident_number).toBe("RSC-20261128-ABCDEF");
  });

  it.each(["12345", "INC-1", "rsc-20261128-abcdef", "RSC-20261128-ABCDE0"])("refuses a typed-in number: %s", async (typed) => {
    const issues = await issuesFor(bpCheck({ incident_number: typed }));

    expect(codeAt(issues, "incident_number")).toBe("invalid");
  });

  it("makes a new number and saves again when the database reports a clash", async () => {
    const { service, tried } = flaky(2, duplicate);

    const result = await service.submit(provider, bpCheck({ incident_number: "RSC-20261128-ABCDEF" }));

    expect(result).toMatchObject({ status: "saved", chart_id: 700 });
    expect(tried).toHaveLength(3);
    expect(tried[0]).toBe("RSC-20261128-ABCDEF");
    expect(new Set(tried).size).toBe(3);
  });

  it("gives up after a few clashes instead of looping forever", async () => {
    const { service, tried } = flaky(Infinity, duplicate);

    await expect(service.submit(provider, bpCheck())).rejects.toBe(duplicate);
    expect(tried).toHaveLength(5);
  });

  it("does not retry any other database error", async () => {
    const other = Object.assign(new Error("boom"), { errno: 1213 });
    const { service, tried } = flaky(Infinity, other);

    await expect(service.submit(provider, bpCheck())).rejects.toBe(other);
    expect(tried).toHaveLength(1);
  });
});

describe("answering the form's questions", () => {
  const { service } = setup();

  it("lists all 21 natures with both labels and whether each has a short form", () => {
    const natures = service.listNatures();

    expect(natures).toHaveLength(21);
    expect(natures.find((n) => n.code === "bp_check")).toEqual({
      code: "bp_check", label_en: "B/P check", label_es: "Control de presión arterial", has_short_form: true, call_types: ["clinic"],
    });
    expect(natures.find((n) => n.code === "cardiac")?.has_short_form).toBe(false);
    expect(natures.filter((n) => n.call_types.length === 1).map((n) => n.code).sort()).toEqual(
      ["bp_check", "injection", "minor_wound", "suture_removal"],
    );
    expect(natures.find((n) => n.code === "cardiac")?.call_types).toEqual(["clinic", "ambulance"]);
    expect(natures.every((n) => n.label_en && n.label_es)).toBe(true);
  });

  it("describes the short form for B/P check", () => {
    const form = service.describeForm("clinic", "bp_check");

    expect(form).toMatchObject({ uses_full_chart: false, has_short_form: true, requires_trauma_cause: false });
    expect(form.required_sections).toEqual(["clinic", "crew", "vitals", "consent_forms"]);
  });

  it("ticking full chart changes what is required", () => {
    const form = service.describeForm("clinic", "bp_check", { full_chart: true });

    expect(form.uses_full_chart).toBe(true);
    expect(form.required_sections).toContain("chart_patient_info");
  });

  it("a Trauma chart asks for a trauma cause, and an ambulance chart never has a short form", () => {
    const form = service.describeForm("ambulance", "trauma");

    expect(form).toMatchObject({ requires_trauma_cause: true, has_short_form: false, uses_full_chart: true });
    expect(form.allowed_sections).toContain("vehicle_accident");
    expect(service.describeForm("clinic", "trauma").allowed_sections).not.toContain("vehicle_accident");
  });

  it("transport, vehicle accident and AMA change what is required", () => {
    expect(service.describeForm("clinic", "bp_check", { transport: true }).required_sections).toContain("transport");
    expect(service.describeForm("ambulance", "trauma", { vehicle_accident: true }).required_sections).toContain("vehicle_accident");
    expect(service.describeForm("clinic", "cardiac", { ama: true }).required_sections).toEqual(["consent_forms"]);
  });
});
