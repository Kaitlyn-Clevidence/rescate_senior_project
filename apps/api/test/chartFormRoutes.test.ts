// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests the chart form's HTTP routes end to end through Fastify, with
// the real parser and the real ChartService. tests the statuses, bodies and 
// rules a form will see. 

import { afterEach, describe, expect, it } from "vitest";
import type { ChartDetail, NewChart } from "../src/domain/Chart.js";
import { PARSED_SECTION_KEYS } from "../src/http/submissionParser.js";
import { buildApp } from "../src/http/app.js";
import { SESSION_COOKIE } from "../src/http/routes/auth.js";
import type { AuthService } from "../src/services/AuthService.js";
import type { ChartService } from "../src/services/ChartService.js";
import { createChartService } from "../src/services/ChartService.js";

const staff = [
  { user_id: 1, name: "Demo Admin", role: "admin" as const, certifications: null, is_active: true },
  { user_id: 2, name: "Demo Provider One", role: "provider" as const, certifications: "EMT-P", is_active: true },
  { user_id: 3, name: "Demo Provider Two", role: "provider" as const, certifications: null, is_active: true },
  { user_id: 5, name: "Demo Trainee", role: "trainee" as const, certifications: null, is_active: true },
  { user_id: 6, name: "Demo Board", role: "board" as const, certifications: null, is_active: true },
  { user_id: 7, name: "Retired", role: "provider" as const, certifications: null, is_active: false },
];
const causes = [
  { trauma_cause_id: 1, code: "fall", name_en: "Fall", name_es: "Caída", is_active: true },
  { trauma_cause_id: 2, code: "old", name_en: "Old", name_es: "Vieja", is_active: false },
];

// A fake login: the session token "u<id>" is the active staff member with that id,
// so a test says who it is by sending that cookie. Anything else is not logged in.
const auth: AuthService = {
  login: async () => ({ ok: false, error: "invalid_credentials" }),
  authenticate: async (token) => {
    const id = /^u(\d+)$/.exec(token)?.[1];
    const member = staff.find((s) => s.user_id === Number(id) && s.is_active);
    return member && {
      user_id: member.user_id, email: `u${member.user_id}@example.test`, name: member.name,
      role: member.role, language_preferred: "en" as const,
    };
  },
  logout: async () => {},
};
const asUser = (id: number | string) => ({ [SESSION_COOKIE]: `u${id}` });
const asAdmin = { cookies: asUser(1) };

function setup(options: { service?: ChartService; insertFails?: boolean } = {}) {
  const inserted: NewChart[] = [];
  const files = new Map<string, Buffer>(); // the fake attachment storage
  const stored = new Map<number, ChartDetail>();
  const users = {
    findById: async (id: number) => staff.find((s) => s.user_id === id),
    findByIds: async (ids: number[]) => staff.filter((s) => ids.includes(s.user_id)),
    listActive: async (role?: string) => staff.filter((s) => s.is_active && (!role || s.role === role)),
  };
  const traumaCauses = {
    findById: async (id: number) => causes.find((c) => c.trauma_cause_id === id),
    listActive: async () => causes.filter((c) => c.is_active),
  };
  const chartService =
    options.service ??
    createChartService({
      charts: {
        insertSubmitted: async (chart) => {
          if (options.insertFails) throw new Error("database down");
          inserted.push(chart);
          return { chart_id: 700 + inserted.length, chart_uuid: `uuid-${inserted.length}` };
        },
      },
      patients: { getPatientById: async () => undefined },
      users,
      traumaCauses,
      storage: {
        save: async (key, data) => { files.set(key, data); },
        remove: async (key) => { files.delete(key); },
      },
    });
  const app = buildApp(
    {
      charts: { 
        listCharts: async () => [], searchCharts: async () => ({ items: [], total: 0 }), 
        getChartById: async () => undefined, 
        listChartsByPatientId: async () => [], 
        insertSubmitted: async () => ({ chart_id: 0, chart_uuid: "" }), 
        findById: async () => undefined, findByUuid: async () => undefined, 
        findNatureOfCallByDateRange: async () => [],
        findAmbulanceRunsByDateRange: async () => [],
        findClinicVisitsByDateRange: async () => [],
      },
      patients: {
        getPatientById: async () => undefined, 
        create: async () => { throw new Error("unused"); }, 
        findCandidates: async () => [], searchByName: async () => [] 
      },
    },
    { auth },
    { chartService, 
      charts: { findById: async (id: number) => stored.get(id) }, 
      users, 
      traumaCauses,
    }
  );
  return { app, inserted, stored, files };
}

const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});
function start(options: Parameters<typeof setup>[0] = {}) {
  const made = setup(options);
  apps.push(made.app);
  return made;
}

const validBpCheck = {
  call_type: "clinic",
  nature_of_call: "bp_check",
  encounter_date: "2026-11-28T10:00:00",
  narrative: "Blood pressure check.",
  patient: { new_patient: { estimated_age: 40 } },
  clinic: {},
  sections: {
    crew: [{ user_id: 2 }],
    vitals: [{ recorded_at: "2026-11-28T10:05:00", heart_rate: 72 }],
    consent_forms: [
      { form_type: "consent", 
        language: "es", 
        signer_name: "Maria Lopez", 
        signed_at: "2026-11-28T10:30:00", 
        text_version: 1 
      },
    ],
  },
};

const post = (app: ReturnType<typeof buildApp>, payload: unknown, user?: string) =>
  app.inject({ method: "POST", url: "/charts", payload: payload as never,
    cookies: user ? asUser(user) : {} });

describe("GET /form/incident-number", () => {
  it("gives a fresh server-made incident number each time", async () => {
    const { app } = start();

    const first = await app.inject({ ...asAdmin, method: "GET", url: "/form/incident-number" });
    const second = await app.inject({ ...asAdmin, method: "GET", url: "/form/incident-number" });

    expect(first.statusCode).toBe(200);
    expect(first.json().incident_number).toMatch(/^RSC-\d{8}-[A-Z2-9]{6}$/);
    expect(second.json().incident_number).not.toBe(first.json().incident_number);
  });
});

describe("GET /form/natures", () => {
  it("lists all 21 natures with both labels and the short-form flag", async () => {
    const { app } = start();

    const res = await app.inject({ ...asAdmin, method: "GET", url: "/form/natures" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveLength(21);
    expect(res.json().find((n: { code: string }) => n.code === "bp_check")).toEqual({
      code: "bp_check", label_en: "B/P check", label_es: "Control de presión arterial", has_short_form: true, call_types: ["clinic"],
    });
  });
});

describe("GET /form/definition", () => {
  const get = (app: ReturnType<typeof buildApp>, query: string) =>
    app.inject({ ...asAdmin, method: "GET", url: `/form/definition?${query}` });

  it("returns the short form for B/P check", async () => {
    const { app } = start();

    const res = await get(app, "call_type=clinic&nature=bp_check");

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      uses_full_chart: false,
      has_short_form: true,
      required_sections: ["clinic", "crew", "vitals", "consent_forms"],
      requires_trauma_cause: false,
    });
  });

  it("changes with the checkboxes", async () => {
    const { app } = start();

    const full = (await get(app, "call_type=clinic&nature=bp_check&full_chart=true")).json();
    const transport = (await get(app, "call_type=clinic&nature=bp_check&transport=true")).json();
    const ama = (await get(app, "call_type=clinic&nature=cardiac&ama=true")).json();

    expect(full.required_sections).toContain("chart_patient_info");
    expect(transport.required_sections).toContain("transport");
    expect(ama.required_sections).toEqual(["consent_forms"]);
  });

  it("tells the form a Trauma chart needs a cause, on an ambulance chart too", async () => {
    const { app } = start();

    const res = await get(app, "call_type=ambulance&nature=trauma&vehicle_accident=true");

    expect(res.json()).toMatchObject({ requires_trauma_cause: true, uses_full_chart: true });
    expect(res.json().required_sections).toContain("vehicle_accident");
  });

  it.each([
    ["a missing call type", "nature=bp_check", "call_type"],
    ["a call type that does not exist", "call_type=helicopter&nature=bp_check", "call_type"],
    ["a nature that does not exist", "call_type=clinic&nature=assault", "nature"],
    ["a missing nature", "call_type=clinic", "nature"],
    ["a checkbox that is not true or false", "call_type=clinic&nature=bp_check&transport=maybe", "transport"],
  ])("rejects %s with 400 and names the field", async (_name, query, field) => {
    const { app } = start();

    const res = await get(app, query);

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("invalid_request");
    expect(res.json().issues.map((i: { field: string }) => i.field)).toContain(field);
  });
});

describe("GET /form/fields", () => {
  it("describes every section, with whether it is a list of rows or one object", async () => {
    const { app } = start();

    const res = await app.inject({ ...asAdmin, method: "GET", url: "/form/fields" });

    expect(res.statusCode).toBe(200);
    const fields = res.json();
    expect(Object.keys(fields.sections).sort()).toEqual([...PARSED_SECTION_KEYS].sort());
    expect(fields.sections.vitals.many).toBe(true);
    expect(fields.sections.wound_care.many).toBe(false);
  });

  it("gives each field its type, choices, whether it is required, and its limits", async () => {
    const { app } = start();

    const { sections, ambulance, new_patient } = (await app.inject({ ...asAdmin, method: "GET", url: "/form/fields" })).json();

    expect(sections.vitals.fields.recorded_at).toEqual({ type: "datetime", required: true });
    expect(sections.vitals.fields.heart_rate).toMatchObject({ type: "uint", required: false, min: 0 });
    expect(sections.vitals.fields.rass).toMatchObject({ type: "int", min: -5, max: 4 });
    expect(sections.vitals.fields.temperature).toMatchObject({ type: "number", max: 999.9 });
    expect(sections.wound_care.fields.wound_location).toMatchObject({ type: "string", max_length: 50 });
    expect(sections.consent_forms.fields.text_version).toMatchObject({ type: "uint", required: true, min: 1 });
    expect(ambulance.call_category).toEqual({ type: "choice", values: ["scene", "transfer"], required: true });
    expect(sections.chart_patient_info.fields.history_given_by).toMatchObject({ type: "choices", values: ["patient", "family", "other"] });
    expect(new_patient.birth_date).toMatchObject({ type: "date" });
    expect(sections.chart_patient_info.fields.alcohol_use).toMatchObject({ type: "string", max_length: 20000 });
  });
});

describe("GET /form/trauma-causes", () => {
  it("lists the causes the form should offer, leaving out a retired one", async () => {
    const { app } = start();

    const res = await app.inject({ ...asAdmin, method: "GET", url: "/form/trauma-causes" });

    expect(res.statusCode).toBe(200);
    expect(res.json().map((c: { code: string }) => c.code)).toEqual(["fall"]);
    expect(res.json()[0]).toMatchObject({ name_en: "Fall", name_es: "Caída" });
  });
});

describe("GET /form/staff", () => {
  it("lists active staff, and only one role when asked", async () => {
    const { app } = start();

    const all = await app.inject({ ...asAdmin, method: "GET", url: "/form/staff" });
    const providers = await app.inject({ ...asAdmin, method: "GET", url: "/form/staff?role=provider" });

    expect(all.statusCode).toBe(200);
    expect(all.json().map((s: { user_id: number }) => s.user_id)).toEqual([1, 2, 3, 5, 6]);
    expect(providers.json().map((s: { user_id: number }) => s.user_id)).toEqual([2, 3]);
  });

  it("never shows a password, email or phone", async () => {
    const { app } = start();

    const [first] = (await app.inject({ ...asAdmin, method: "GET", url: "/form/staff" })).json();

    expect(Object.keys(first).sort()).toEqual(["certifications", "is_active", "name", "role", "user_id"]);
  });

  it("rejects a role that does not exist", async () => {
    const { app } = start();

    expect((await app.inject({ ...asAdmin, method: "GET", url: "/form/staff?role=janitor" })).statusCode).toBe(400);
  });
});

describe("POST /charts: who is submitting", () => {

  it("answers 401 when nobody is logged in", async () => {
    const { app, inserted } = start();

    const res = await post(app, validBpCheck);

    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe("unauthenticated");
    expect(inserted).toEqual([]);
  });

  it.each(["abc", "0", "-1", "1.5", "2 ", "1e1", ""])(
    "answers 401 for the malformed session %j",
    async (value) => {
      const { app } = start();

      const res = await post(app, validBpCheck, value);

      expect(res.statusCode).toBe(401);
      expect(res.json().error).toBe("unauthenticated");
    }
  );

  it("answers 401 for a session of a user that does not exist, or one that is not active", async () => {
    const { app } = start();

    const unknown = await post(app, validBpCheck, "99");
    const inactive = await post(app, validBpCheck, "7");

    expect(unknown.statusCode).toBe(401);
    expect(unknown.json().error).toBe("unauthenticated");
    expect(inactive.statusCode).toBe(401);
  });

  it("answers 403 for a board member, and saves nothing", async () => {
    const { app, inserted } = start();

    const res = await post(app, validBpCheck, "6");

    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("forbidden");
    expect(inserted).toEqual([]);
  });
});

describe("POST /charts: saving", () => {
  it("saves a provider's chart, answers 201 with the new ids, and sets the creator from the session", async () => {
    const { app, inserted } = start();

    const res = await post(app, validBpCheck, "2");

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({ status: "saved", chart_id: 701, chart_uuid: "uuid-1" });
    expect(inserted).toHaveLength(1);
    expect(inserted[0].created_by).toBe(2);
  });

  it("hands the repository real Date objects, not date strings", async () => {
    const { app, inserted } = start();

    await post(app, validBpCheck, "3");

    expect(inserted[0].encounter_date).toEqual(new Date(2026, 10, 28, 10, 0, 0));
    expect(inserted[0].sections.vitals?.[0].recorded_at).toEqual(new Date(2026, 10, 28, 10, 5, 0));
    expect(inserted[0].sections.consent_forms?.[0].signed_at).toBeInstanceOf(Date);
  });

  it("saves an admin's chart with the admin as the creator", async () => {
    const { app, inserted } = start();

    await post(app, validBpCheck, "1");

    expect(inserted[0].created_by).toBe(1);
  });

  it("checks a trainee's chart, answers 200 practice_discarded, and saves nothing", async () => {
    const { app, inserted } = start();

    const res = await post(app, validBpCheck, "5");

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "practice_discarded" });
    expect(inserted).toEqual([]);
  });

  it("saves an ambulance trauma chart with its cause", async () => {
    const { app, inserted } = start();

    const res = await post(
      app,
      {
        call_type: "ambulance",
        nature_of_call: "trauma",
        encounter_date: "2026-11-28T09:50:00",
        narrative: "Two-car collision.",
        trauma_cause_id: 1,
        patient: { new_patient: { estimated_age: 30 } },
        ambulance: { call_category: "scene", dispatch_at: "2026-11-28T09:40:00" },
        sections: {
          crew: [{ user_id: 2 }, { user_id: 3 }],
          chart_patient_info: { history_of_present_illness: "neck pain" },
          vitals: [{ recorded_at: "2026-11-28T10:00:00", heart_rate: 100 }],
          consent_forms: [{ form_type: "consent", language: "en", 
            signer_name: "A Patient", signed_at: "2026-11-28T10:20:00", 
            text_version: 1 }],
        },
      },
      "2"
    );

    expect(res.statusCode).toBe(201);
    expect(inserted[0]).toMatchObject({ call_type: "ambulance", 
      nature_of_call: "trauma", trauma_cause_id: 1 });
  });
});

describe("POST /charts: problems", () => {
  const issuesOf = (res: { json: () => unknown }) => (res.json() as 
    { issues: { field: string; code: string; message: string }[] }).issues;

  it("answers 422 with the rule problems, each with a field, a code and a message", async () => {
    const { app, inserted } = start();

    const res = await post(app, { ...validBpCheck, narrative: "  ", sections: 
      { consent_forms: validBpCheck.sections.consent_forms } }, "2");

    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("validation_failed");
    const fields = issuesOf(res).map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(["narrative", 
      "sections.vitals", "sections.crew"]));
    expect(issuesOf(res)[0]).toEqual({ 
      field: expect.any(String), 
      code: expect.any(String), 
      message: expect.any(String) 
    });
    expect(inserted).toEqual([]);
  });

  it("answers 422 in the same format for a badly formed chart", async () => {
    const { app, inserted } = start();

    const res = await post(app, { ...validBpCheck, encounter_date: "tomorrow", 
      created_by: 9, vitals: [] }, "2");

    expect(res.statusCode).toBe(422);
    expect(issuesOf(res).map((i) => i.field)).toEqual(expect.arrayContaining
      (["encounter_date", "created_by", "vitals"]));
    expect(inserted).toEqual([]);
  });

  it("reports both kinds of problem on a trainee's chart too", async () => {
    const { app } = start();

    const res = await post(app, { ...validBpCheck, narrative: "" }, "5");

    expect(res.statusCode).toBe(422);
  });

  it("answers 400 for a body that is not JSON", async () => {
    const { app } = start();

    const res = await app.inject({
      method: "POST", url: "/charts", payload: "{not json", 
      cookies: asUser(2), headers: { "content-type": "application/json" },
    });

    expect(res.statusCode).toBe(400);
  });

  it("answers 422 for a body that is not an object", async () => {
    const { app } = start();

    const res = await post(app, [validBpCheck], "2");

    expect(res.statusCode).toBe(422);
  });
});

describe("POST /charts: failures the checks let through", () => {
  const failing = (error: unknown): ChartService => ({
    submit: async () => { throw error; },
    listNatures: () => [],
    newIncidentNumber: () => "RSC-20261128-AAAAAA",
    describeForm: () => { throw new Error("unused"); },
  });

  it("turns a MySQL 'value rejected' error into a clear 422 without leaking any SQL", async () => {
    const error = Object.assign(new Error("Out of range value for column 'heart_rate' at row 1 [insert into `vitals` ...]"), { errno: 1264 });
    const { app } = start({ service: failing(error) });

    const res = await post(app, validBpCheck, "2");

    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("database_rejected_value");
    expect(res.body).not.toContain("insert into");
    expect(res.body).not.toContain("heart_rate");
  });

  it("turns any other crash into a plain 500 that says nothing about the cause", async () => {
    const { app } = start({ service: failing(new Error("ECONNREFUSED 10.0.0.5:3306 password=hunter2")) });

    const res = await post(app, validBpCheck, "2");

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: "internal_error", message: "The chart could not be saved" });
    expect(res.body).not.toContain("hunter2");
    expect(res.body).not.toContain("ECONNREFUSED");
  });
});

describe("GET /charts/:id/detail", () => {
  const detail: ChartDetail = {
    chart_id: 42,
    call_type: "clinic",
    nature_of_call: "bp_check",
    encounter_date: new Date("2026-11-28T10:00:00Z"),
    created_at: new Date("2026-11-28T10:31:00Z"),
    patient: { patient_id: 3, estimated_age: 40 },
    narrative: "Blood pressure check.",
    sections: { vitals: [{ recorded_at: new Date("2026-11-28T10:05:00Z"), heart_rate: 72 }] },
  };

  it("returns a saved chart with its sections, dates as ISO text", async () => {
    const { app, stored } = start();
    stored.set(42, detail);

    const res = await app.inject({ ...asAdmin, method: "GET", url: "/charts/42/detail" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      chart_id: 42,
      nature_of_call: "bp_check",
      encounter_date: "2026-11-28T10:00:00.000Z",
      patient: { patient_id: 3, estimated_age: 40 },
      sections: { vitals: [{ heart_rate: 72, recorded_at: "2026-11-28T10:05:00.000Z" }] },
    });
  });

  it("answers 404 for a chart that does not exist", async () => {
    const { app } = start();

    const res = await app.inject({ ...asAdmin, method: "GET", url: "/charts/999/detail" });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "Chart not found" });
  });

  it.each(["abc", "0", "-5", "1.5"])("rejects the bad id %s with 400", async (id) => {
    const { app } = start();

    expect((await app.inject({ ...asAdmin, method: "GET", url: `/charts/${id}/detail` })).statusCode).toBe(400);
  });
});

describe("the existing read-only routes still work", () => {
  it("still serves GET /charts", async () => {
    const { app } = start();

    expect((await app.inject({ ...asAdmin, method: "GET", url: "/charts" })).statusCode).toBe(200);
  });
});

// ---- notes and files written with the chart ----
const PDF = Buffer.from("%PDF-1.4 test");
function multipartBody(chart: unknown, files: { name: string; data: Buffer }[]) {
  const boundary = "----rescate";
  const parts: Buffer[] = [
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="chart"\r\n\r\n${JSON.stringify(chart)}\r\n`),
  ];
  for (const f of files) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="${f.name}"\r\nContent-Type: application/octet-stream\r\n\r\n`));
    parts.push(f.data, Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}
const postMultipart = (app: ReturnType<typeof buildApp>, chart: unknown, files: { name: string; data: Buffer }[], user = "2") =>
  app.inject({ method: "POST", url: "/charts", cookies: asUser(user), ...multipartBody(chart, files) });

describe("POST /charts: notes and files with the chart", () => {
  it("saves notes (JSON) with the chart in the one insert", async () => {
    const { app, inserted } = start();
    const res = await post(app, { ...validBpCheck, notes: ["  Family at bedside "] }, "2");
    expect(res.statusCode).toBe(201);
    expect(inserted[0].notes).toEqual([{ note: "Family at bedside", reason: "Entered with the chart" }]);
    expect(inserted[0].attachments).toEqual([]);
  });

  it("saves notes and files from a multipart request in the one insert", async () => {
    const { app, inserted, files } = start();
    const res = await postMultipart(app, { ...validBpCheck, notes: ["a note"] }, [{ name: "xray.pdf", data: PDF }]);
    expect(res.statusCode).toBe(201);
    expect(inserted).toHaveLength(1);
    expect(inserted[0].notes).toHaveLength(1);
    expect(inserted[0].attachments).toHaveLength(1);
    expect(inserted[0].attachments![0]).toMatchObject({ file_type: "application/pdf", original_name: "xray.pdf", size_bytes: PDF.length });
    expect([...files.keys()]).toEqual([inserted[0].attachments![0].storage_key]);
  });

  it("refuses a file that is not a real JPEG, PNG, HEIC or PDF, and saves and stores nothing", async () => {
    const { app, inserted, files } = start();
    const res = await postMultipart(app, validBpCheck, [{ name: "evil.pdf", data: Buffer.from("MZ not a pdf") }]);
    expect(res.statusCode).toBe(422);
    expect(res.json().issues).toEqual([expect.objectContaining({ field: "attachments.0", code: "unsupported_file_type" })]);
    expect(inserted).toHaveLength(0);
    expect(files.size).toBe(0);
  });

  it("removes the stored files again when the chart could not be saved", async () => {
    const { app, files } = start({ insertFails: true });
    const res = await postMultipart(app, validBpCheck, [{ name: "xray.pdf", data: PDF }]);
    expect(res.statusCode).toBe(500);
    expect(files.size).toBe(0);
  });

  it("rejects notes that are not a list of text, and blank notes", async () => {
    const { app, inserted } = start();
    const bad = await post(app, { ...validBpCheck, notes: "hello" }, "2");
    const blank = await post(app, { ...validBpCheck, notes: ["  "] }, "2");
    expect(bad.statusCode).toBe(422);
    expect(blank.statusCode).toBe(422);
    expect(blank.json().issues[0]).toMatchObject({ field: "notes.0", code: "required" });
    expect(inserted).toHaveLength(0);
  });

  it("checks a trainee's notes and files, then discards them with the chart", async () => {
    const { app, inserted, files } = start();
    const res = await postMultipart(app, { ...validBpCheck, notes: ["practice"] }, [{ name: "x.pdf", data: PDF }], "5");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "practice_discarded" });
    expect(inserted).toHaveLength(0);
    expect(files.size).toBe(0);
  });
});
