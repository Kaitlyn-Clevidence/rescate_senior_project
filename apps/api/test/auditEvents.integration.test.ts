// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: tests against a real MySQL database that chart submits, notes and
// attachment uploads write their audit row in the same transaction as the
// action (FR11): a chart that fails to save leaves no audit row, and a saved
// one has exactly one. Runs only when RUN_DB_TESTS is set. It makes its own
// user and chart, tagged with a unique marker, and deletes only those rows.

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../src/config/index.js";
import { createDb } from "../src/db/index.js";
import type { NewClinicChart } from "../src/domain/Chart.js";
import { createAddendumRepository } from "../src/repositories/AddendumRepository.js";
import { createAttachmentRepository } from "../src/repositories/AttachmentRepository.js";
import { createAuditRepository } from "../src/repositories/AuditRepository.js";
import { createChartRepository } from "../src/repositories/ChartRepository.js";

describe.skipIf(!process.env.RUN_DB_TESTS)("audit rows for chart actions against MySQL", () => {
  const db = createDb(config.db);
  const charts = createChartRepository(db);
  const audit = createAuditRepository(db);
  const marker = `AuditEv-${randomUUID().slice(0, 8)}`;
  const origin = { ip_address: "10.9.8.7", user_agent: "AuditTest/1.0" };
  let userId = 0;

  const chart = (incident_number?: string): NewClinicChart => ({
    call_type: "clinic",
    nature_of_call: "bp_check",
    encounter_date: new Date("2026-12-08T10:00:00Z"),
    created_by: userId,
    narrative: `Narrative for ${marker}`,
    patient: { new_patient: { first_name: "Test", last_name: marker, gender: "F" } },
    clinic: {},
    sections: {},
    ...(incident_number && { incident_number }),
  });

  const rowsFor = () => audit.query({ user_id: userId }, { limit: 200 });

  beforeAll(async () => {
    const user = await db
      .insertInto("users")
      .values({
        username: marker,
        password_hash: "not-a-real-hash",
        email: `${marker}@example.test`,
        phone: null,
        name: "Audit Test Provider",
        certifications: null,
      })
      .executeTakeFirstOrThrow();
    userId = Number(user.insertId);
  });

  afterAll(async () => {
    await db.deleteFrom("audit_log").where("user_id", "=", userId).execute();
    await db.deleteFrom("charts").where("created_by", "=", userId).execute();
    await db.deleteFrom("patients").where("last_name", "=", marker).execute();
    await db.deleteFrom("users").where("user_id", "=", userId).execute();
    await db.destroy();
  });

  it("writes one chart.submit row for a saved chart, with its origin and no chart text", async () => {
    const saved = await charts.insertSubmitted(chart(), origin);

    const rows = (await rowsFor()).filter((r) => r.action === "chart.submit");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: userId,
      user_name: "Audit Test Provider",
      entity: "chart",
      entity_id: String(saved.chart_id),
      ip_address: "10.9.8.7",
      user_agent: "AuditTest/1.0",
      details: { chart_uuid: saved.chart_uuid, call_type: "clinic", notes: 0, attachments: 0 },
    });
    expect(JSON.stringify(rows[0].details)).not.toContain(marker);
  });

  it("leaves no audit row when the chart is not saved", async () => {
    const before = (await rowsFor()).length;
    const number = `RD-AUDIT-${randomUUID().slice(0, 6)}`;
    await charts.insertSubmitted(chart(number), origin);

    // The same incident number again: the database refuses and rolls everything back.
    await expect(charts.insertSubmitted(chart(number), origin)).rejects.toThrow();

    expect((await rowsFor()).length).toBe(before + 1);
  });

  it("writes chart.note_added and chart.attachment_added rows against the chart", async () => {
    const saved = await charts.insertSubmitted(chart(), origin);

    const noteId = await createAddendumRepository(db).addNote(
      { chart_id: saved.chart_id, user_id: userId, note: "Secret note", reason: "Secret reason" },
      origin
    );
    const attachment = await createAttachmentRepository(db).insert(
      { chart_id: saved.chart_id, storage_key: `${marker}.jpg`, file_type: "image/jpeg", uploaded_by: userId },
      origin
    );

    const rows = await audit.query({ user_id: userId, entity: "chart", entity_id: saved.chart_id }, { limit: 200 });
    expect(rows.map((r) => r.action).sort()).toEqual(["chart.attachment_added", "chart.note_added", "chart.submit"]);
    expect(rows.find((r) => r.action === "chart.note_added")?.details).toEqual({ note_id: noteId });
    expect(rows.find((r) => r.action === "chart.attachment_added")?.details).toEqual({
      attachment_uuid: attachment.attachment_uuid,
      file_type: "image/jpeg",
    });
    expect(JSON.stringify(rows.map((r) => r.details))).not.toContain("Secret");
  });
});
