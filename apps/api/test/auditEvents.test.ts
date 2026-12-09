// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: tests that chart submits, note additions, attachment uploads and
// attachment downloads write an audit row (FR11), using fakes. The repository
// tests check the audit row is written in the same transaction as the action
// and holds ids only, never patient information. The route tests check the
// IP address and browser reach the services, and the service tests check the
// origin is passed down to the repository.

import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type Repositories } from "../src/http/app.js";
import type { NewClinicChart } from "../src/domain/Chart.js";
import { createAddendumRepository } from "../src/repositories/AddendumRepository.js";
import { createAttachmentRepository } from "../src/repositories/AttachmentRepository.js";
import { createChartRepository } from "../src/repositories/ChartRepository.js";
import { createAddendumService } from "../src/services/AddendumService.js";
import type { AddendumService } from "../src/services/AddendumService.js";
import type { AttachmentService } from "../src/services/AttachmentService.js";
import { createChartService } from "../src/services/ChartService.js";
import { makeDbWithInsertIds, rowOf } from "./support/fakeDb.js";

const origin = { ip_address: "10.0.0.5", user_agent: "TestBrowser/1.0" };
const isAudit = (q: { sql: string }) => q.sql.startsWith("insert into `audit_log`");

// What the audit row says, with the JSON details read back into an object
function auditRow(query: Parameters<typeof rowOf>[0]) {
  const row = rowOf(query);
  return { ...row, details: JSON.parse(row.details as string) };
}

const clinicChart: NewClinicChart = {
  call_type: "clinic",
  nature_of_call: "bp_check",
  encounter_date: new Date("2026-12-08T10:00:00Z"),
  created_by: 7,
  narrative: "Narrative that must never reach the audit log.",
  patient: { patient_id: 1 },
  clinic: {},
  sections: {},
  notes: [{ note: "Secret patient note", reason: "Entered with the chart" }],
  attachments: [{ storage_key: "k.jpg", file_type: "image/jpeg", size_bytes: 10 }],
};

describe("chart submit audit row", () => {
  it("is written last, in the same transaction, with the chart id and the request origin", async () => {
    const { db, queries } = makeDbWithInsertIds(100);

    const saved = await createChartRepository(db).insertSubmitted(clinicChart, origin);

    const audits = queries.filter(isAudit);
    expect(audits).toHaveLength(1);
    expect(queries.at(-1)).toBe(audits[0]);
    expect(auditRow(audits[0])).toMatchObject({
      user_id: 7,
      action: "chart.submit",
      entity: "chart",
      entity_id: String(saved.chart_id),
      ip_address: "10.0.0.5",
      user_agent: "TestBrowser/1.0",
      details: { chart_uuid: saved.chart_uuid, call_type: "clinic", notes: 1, attachments: 1 },
    });
  });

  it("still writes a row when no origin is given", async () => {
    const { db, queries } = makeDbWithInsertIds(100);

    await createChartRepository(db).insertSubmitted(clinicChart);

    expect(rowOf(queries.filter(isAudit)[0])).toMatchObject({ ip_address: null, user_agent: null });
  });

  it("keeps the narrative and note text out of the audit row", async () => {
    const { db, queries } = makeDbWithInsertIds(100);

    await createChartRepository(db).insertSubmitted(clinicChart, origin);

    const audit = queries.filter(isAudit)[0];
    expect(JSON.stringify(audit.parameters)).not.toContain("Narrative that must never");
    expect(JSON.stringify(audit.parameters)).not.toContain("Secret patient note");
  });
});

describe("ChartService passes the origin on", () => {
  it("gives the repository the origin the route found", async () => {
    const seen: unknown[] = [];
    const service = createChartService({
      charts: {
        insertSubmitted: async (_chart, o) => {
          seen.push(o);
          return { chart_id: 1, chart_uuid: "u" };
        },
      },
      patients: { getPatientById: async () => undefined },
      users: { findByIds: async (ids) => ids.map((id) => ({ user_id: id, name: "A", role: "provider" as const, certifications: null, is_active: true })) },
      traumaCauses: { findById: async () => undefined },
    });

    await service.submit(
      { user_id: 2, role: "provider" },
      {
        call_type: "clinic",
        nature_of_call: "bp_check",
        encounter_date: new Date("2026-11-28T10:00:00"),
        narrative: "Patient came in for a blood pressure check.",
        patient: { new_patient: { estimated_age: 40 } },
        clinic: {},
        sections: {
          crew: [{ user_id: 2 }],
          vitals: [{ recorded_at: new Date("2026-11-28T10:00:00"), heart_rate: 72 }],
          consent_forms: [{ form_type: "consent", language: "es", signer_name: "Maria Lopez", signed_at: new Date("2026-11-28T10:00:00"), text_version: 1 }],
        },
      },
      { origin }
    );

    expect(seen).toEqual([origin]);
  });
});

describe("note audit row", () => {
  it("is written in the same transaction, with the note id but not the note text", async () => {
    const { db, queries } = makeDbWithInsertIds(40);

    const noteId = await createAddendumRepository(db).addNote(
      { chart_id: 4, user_id: 7, note: "Secret patient note", reason: "Private reason" },
      origin
    );

    const audits = queries.filter(isAudit);
    expect(audits).toHaveLength(1);
    expect(queries.indexOf(audits[0])).toBe(queries.length - 1);
    expect(auditRow(audits[0])).toMatchObject({
      user_id: 7,
      action: "chart.note_added",
      entity: "chart",
      entity_id: "4",
      ip_address: "10.0.0.5",
      details: { note_id: noteId },
    });
    expect(JSON.stringify(audits[0].parameters)).not.toContain("Secret patient note");
    expect(JSON.stringify(audits[0].parameters)).not.toContain("Private reason");
  });

  it("is passed the origin by AddendumService", async () => {
    const seen: unknown[] = [];
    const service = createAddendumService({
      findChart: async () => ({ submitted_at: new Date() }),
      addNote: async (_note, o) => {
        seen.push(o);
        return 1;
      },
      listNotes: async () => [],
    });

    await service.addNote(1, 7, { note: "n", reason: "r" }, origin);

    expect(seen).toEqual([origin]);
  });
});

describe("attachment upload audit row", () => {
  it("is written in the same transaction, with the file's uuid but not its name", async () => {
    const { db, queries } = makeDbWithInsertIds(60);

    const saved = await createAttachmentRepository(db)
      .insert({ chart_id: 4, storage_key: "k.jpg", file_type: "image/jpeg", original_name: "patient-name.jpg", uploaded_by: 7 }, origin)
      .catch(() => undefined);

    const audits = queries.filter(isAudit);
    expect(audits).toHaveLength(1);
    expect(auditRow(audits[0])).toMatchObject({
      user_id: 7,
      action: "chart.attachment_added",
      entity: "chart",
      entity_id: "4",
      ip_address: "10.0.0.5",
      details: { file_type: "image/jpeg" },
    });
    expect(JSON.stringify(audits[0].parameters)).not.toContain("patient-name.jpg");
    expect(saved).toBeUndefined(); // the fake database has no row to read back, which is fine here
  });
});

describe("routes hand the request origin to the services", () => {
  const unused = async () => {
    throw new Error("unused");
  };
  const repositories: Repositories = {
    charts: { listCharts: async () => [], searchCharts: async () => ({ items: [], total: 0 }), getChartById: async () => undefined, listChartsByPatientId: async () => [], insertSubmitted: unused, findById: async () => undefined, findByUuid: async () => undefined, findNatureOfCallByDateRange: async () => [], findAmbulanceRunsByDateRange: async () => [], findClinicVisitsByDateRange: async () => [] },
    patients: { getPatientById: async () => undefined, create: unused, findCandidates: async () => [], searchByName: async () => [] },
  };
  const apps: { close: () => Promise<unknown> }[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  it("for a note", async () => {
    const seen: unknown[] = [];
    const addenda: AddendumService = {
      addNote: async (_c, _u, _r, o) => {
        seen.push(o);
        return { ok: true, noteId: 1 };
      },
      listNotes: async () => ({ ok: true, notes: [] }),
    };
    const app = buildApp(repositories, { addenda });
    apps.push(app);

    await app.inject({ method: "POST", url: "/charts/1/notes", payload: { note: "n", reason: "r" }, headers: { "user-agent": "TestBrowser/1.0" }, remoteAddress: "10.0.0.5" });

    expect(seen).toEqual([origin]);
  });

  it("for a download, so the audit row can say who fetched the file", async () => {
    const seen: unknown[] = [];
    const attachments: AttachmentService = {
      upload: async () => ({ ok: false, error: "chart_not_found" }),
      list: async () => ({ ok: true, attachments: [] }),
      download: async (_uuid, downloader) => {
        seen.push(downloader);
        return { ok: false, error: "attachment_not_found" };
      },
    };
    const app = buildApp(repositories, { attachments });
    apps.push(app);

    await app.inject({ method: "GET", url: "/attachments/0b9e3c51-2f4a-4c8e-9d7b-1a2b3c4d5e6f", headers: { "user-agent": "TestBrowser/1.0" }, remoteAddress: "10.0.0.5" });

    expect(seen).toEqual([{ userId: null, origin }]);
  });
});
