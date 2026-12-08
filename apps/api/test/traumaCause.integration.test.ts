// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests TraumaCauseRepository against a real MySQL database. makes one
// extra cause (and 1 chart) tagged with a unique marker and deletes only those

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../src/config/index.js";
import { createDb } from "../src/db/index.js";
import { createChartRepository } from "../src/repositories/ChartRepository.js";
import { createTraumaCauseRepository } from "../src/repositories/TraumaCauseRepository.js";

const LEGACY_CAUSES = [
  "assault", "motor_vehicle", "bicycle", "boat", "drowning", "electrical",
  "explosion", "fall", "fire", "gun", "tools", "stabbing", "object_struck",
  "toxic_substance", "other_vehicle",
];
const SPONSOR_ADDED = [
  "industrial_accident", "motorcycle_accident", "atv_accident",
  "aircraft_accident", "pedestrian_struck_by_vehicle",
];

describe.skipIf(!process.env.RUN_DB_TESTS)("trauma causes against MySQL", () => {
  const db = createDb(config.db);
  const causes = createTraumaCauseRepository(db);
  const marker = `cause_test_${randomUUID().slice(0, 8)}`;
  let retiredId = 0;
  let userId = 0;
  const chartIds: number[] = [];

  beforeAll(async () => {
    const retired = await db
      .insertInto("trauma_causes")
      .values({ code: `${marker}_retired`, name_en: "Zzz retired", name_es: "Retirada", is_active: 0 })
      .executeTakeFirstOrThrow();
    retiredId = Number(retired.insertId);
    const user = await db
      .insertInto("users")
      .values({ username: marker, password_hash: "x", email: `${marker}@example.test`, phone: null, name: "Cause Test", certifications: null })
      .executeTakeFirstOrThrow();
    userId = Number(user.insertId);
  });

  afterAll(async () => {
    if (chartIds.length > 0) await db.deleteFrom("charts").where("chart_id", "in", chartIds).execute();
    await db.deleteFrom("patients").where("last_name", "=", marker).execute();
    await db.deleteFrom("trauma_causes").where("code", "like", `${marker}%`).execute();
    // submitting a chart writes an audit row (FR11), and audit_log points at the user
    await db.deleteFrom("audit_log").where("user_id", "in", db.selectFrom("users").select("user_id").where("username", "=", marker)).execute();
    await db.deleteFrom("users").where("username", "=", marker).execute();
    await db.destroy();
  });

  it("migration 0007 loaded the legacy causes and the sponsor's five new ones", async () => {
    const active = await causes.listActive();
    const codes = active.map((c) => c.code);

    for (const code of [...LEGACY_CAUSES, ...SPONSOR_ADDED]) {
      expect(codes, code).toContain(code);
    }
  });

  it("gives every cause an English and a Spanish name", async () => {
    for (const cause of await causes.listActive()) {
      expect(cause.name_en.trim(), cause.code).not.toBe("");
      expect(cause.name_es.trim(), cause.code).not.toBe("");
    }
  });

  it("has no garbled accented letters in any name (the file must load as UTF-8)", async () => {
    for (const cause of await causes.listActive()) {
      // "Ã" and "Â" show up when UTF-8 text is read as latin1: "aviÃ³n"
      expect(cause.name_es, cause.code).not.toMatch(/[ÃÂ]/);
      expect(cause.name_en, cause.code).not.toMatch(/[ÃÂ]/);
    }
  });

  it("uses the sponsor's exact Spanish for the new causes", async () => {
    const byCode = async (code: string) => (await causes.findByCode(code))?.name_es;

    expect(await byCode("industrial_accident")).toBe("Accidente industrial");
    expect(await byCode("motorcycle_accident")).toBe("Accidente de moto");
    expect(await byCode("atv_accident")).toBe("Accidente de ATV / cuatrimoto");
    expect(await byCode("aircraft_accident")).toBe("Accidente de avión");
    expect(await byCode("pedestrian_struck_by_vehicle")).toBe("Peatón atropellado por un vehículo");
  });

  it("lists causes A to Z by English name and leaves out a retired cause", async () => {
    const active = await causes.listActive();
    const names = active.map((c) => c.name_en);

    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(active.some((c) => c.code === `${marker}_retired`)).toBe(false);
    expect(active.every((c) => c.is_active === true)).toBe(true);
  });

  it("still finds a retired cause by id and by code, marked inactive", async () => {
    const byId = await causes.findById(retiredId);
    const byCode = await causes.findByCode(`${marker}_retired`);

    expect(byId).toMatchObject({ code: `${marker}_retired`, is_active: false });
    expect(byCode?.trauma_cause_id).toBe(retiredId);
  });

  it("returns undefined for a cause that does not exist", async () => {
    expect(await causes.findById(99999999)).toBeUndefined();
    expect(await causes.findByCode("no_such_cause")).toBeUndefined();
  });

  it("lets a trauma chart be saved with one of the causes", async () => {
    const motorcycle = await causes.findByCode("motorcycle_accident");
    const saved = await createChartRepository(db).insertSubmitted({
      call_type: "clinic",
      nature_of_call: "trauma",
      encounter_date: new Date("2026-11-28T10:00:00"),
      created_by: userId,
      narrative: "Fell off a motorcycle.",
      trauma_cause_id: motorcycle!.trauma_cause_id,
      patient: { new_patient: { last_name: marker, estimated_age: 30 } },
      clinic: {},
      sections: {},
    });
    chartIds.push(saved.chart_id);

    const chart = await db
      .selectFrom("charts")
      .select(["nature_of_call", "trauma_cause_id"])
      .where("chart_id", "=", saved.chart_id)
      .executeTakeFirstOrThrow();
    expect(chart).toEqual({ nature_of_call: "trauma", trauma_cause_id: motorcycle!.trauma_cause_id });
  });

  it("refuses a chart whose trauma cause does not exist, and saves nothing", async () => {
    await expect(
      createChartRepository(db).insertSubmitted({
        call_type: "clinic",
        nature_of_call: "trauma",
        encounter_date: new Date("2026-11-28T10:00:00"),
        created_by: userId,
        narrative: "x",
        trauma_cause_id: 99999999,
        patient: { new_patient: { last_name: marker, estimated_age: 30 } },
        clinic: {},
        sections: {},
      })
    ).rejects.toThrow();

    const orphans = await db.selectFrom("charts").where("created_by", "=", userId).select("chart_id").execute();
    expect(orphans.map((c) => c.chart_id).sort()).toEqual([...chartIds].sort());
  });
});
