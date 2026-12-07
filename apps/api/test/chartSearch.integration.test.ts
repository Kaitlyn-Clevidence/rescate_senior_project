// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// Purpose: tests ChartRepository.searchCharts against a real MySQL database
// (needs RUN_DB_TESTS). The fuzzy matching, age and paging live in SQL, so the
// fake-database tests cannot prove they work.

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../src/config/index.js";
import { createDb } from "../src/db/index.js";
import { createChartRepository, type ChartSearch } from "../src/repositories/ChartRepository.js";

describe.skipIf(!process.env.RUN_DB_TESTS)("searching charts in MySQL", () => {
  const db = createDb(config.db);
  const charts = createChartRepository(db);
  // Every row of this test has this last name and a date in 2031, so the
  // searches below see only these rows, whatever else is in the database.
  const marker = `Zq${randomUUID().slice(0, 6)}`;
  const patientIds: number[] = [];
  const ids: Record<string, number> = {};

  const search = (change: Partial<ChartSearch>) =>
    charts.searchCharts({ tokens: [], from: "2031-03-01", to: "2031-03-31", sort: "date-desc", limit: 25, offset: 0, ...change });
  const named = async (change: Partial<ChartSearch>) =>
    (await search(change)).items.map((row) => row.patient_name.split(" ")[0]);

  async function add(key: string, first: string, nature: string, day: string, age: { birth?: Date; estimated?: number }) {
    const patient = await db
      .insertInto("patients")
      .values({ first_name: first, last_name: marker, gender: "F", birth_date: age.birth ?? null, estimated_age: age.estimated ?? null })
      .executeTakeFirstOrThrow();
    const patientId = Number(patient.insertId);
    patientIds.push(patientId);
    const chart = await db
      .insertInto("charts")
      .values({
        patient_id: patientId, nature_of_call: nature, call_type: "clinic",
        encounter_date: new Date(`${day}T12:00:00`), submitted_at: new Date(`${day}T13:00:00`),
      })
      .executeTakeFirstOrThrow();
    ids[key] = Number(chart.insertId);
  }

  beforeAll(async () => {
    const yearsAgo = (years: number) => new Date(new Date().getFullYear() - years, 0, 1);
    await add("jose", "José", "Medical", "2031-03-05", { birth: yearsAgo(40) });
    await add("ana", "Ana", "Trauma", "2031-03-10", { estimated: 8 });
    await add("beto", "Beto", "Vehicle Accident", "2031-03-31", { estimated: 40 });
  });

  afterAll(async () => {
    await db.deleteFrom("charts").where("chart_id", "in", Object.values(ids)).execute();
    await db.deleteFrom("patients").where("patient_id", "in", patientIds).execute();
    await db.destroy();
  });

  it("sorts by date both ways", async () => {
    expect(await named({ sort: "date-desc" })).toEqual(["Beto", "Ana", "José"]);
    expect(await named({ sort: "date-asc" })).toEqual(["José", "Ana", "Beto"]);
  });

  it("sorts by patient name, using first name when last names tie", async () => {
    expect(await named({ sort: "name-asc" })).toEqual(["Ana", "Beto", "José"]);
    expect(await named({ sort: "name-desc" })).toEqual(["José", "Beto", "Ana"]);
  });

  it("keeps both ends of the date range", async () => {
    expect(await named({ from: "2031-03-10", to: "2031-03-31" })).toEqual(["Beto", "Ana"]);
    expect(await named({ from: "2031-03-06", to: "2031-03-09" })).toEqual([]);
  });

  it("finds names ignoring accents and capitals, and tolerates a typo", async () => {
    expect(await named({ tokens: ["jose"] })).toEqual(["José"]);
    expect(await named({ tokens: ["ANA"] })).toEqual(["Ana"]);
    expect(await named({ tokens: ["xylophone"] })).toEqual([]); // nothing like any name here
    expect(await named({ tokens: ["bet"] })).toEqual(["Beto"]);
  });

  it("finds by nature of call, and all words must match", async () => {
    expect(await named({ tokens: ["trauma"] })).toEqual(["Ana"]);
    expect(await named({ tokens: ["ana", "trauma"] })).toEqual(["Ana"]);
    expect(await named({ tokens: ["ana", "medical"] })).toEqual([]);
  });

  it("finds by age, from the birth date or the estimate", async () => {
    expect(await named({ tokens: ["40"], sort: "name-asc" })).toEqual(["Beto", "José"]);
    expect(await named({ tokens: ["8"] })).toEqual(["Ana"]);
  });

  it("gives an anonymous patient an empty name, never null", async () => {
    const patient = await db
      .insertInto("patients")
      .values({ first_name: null, last_name: null, gender: "F", birth_date: null, estimated_age: 77 })
      .executeTakeFirstOrThrow();
    patientIds.push(Number(patient.insertId));
    const chart = await db
      .insertInto("charts")
      .values({
        patient_id: Number(patient.insertId), nature_of_call: "Anonymous test", call_type: "clinic",
        encounter_date: new Date("2031-04-15T12:00:00"), submitted_at: new Date("2031-04-15T13:00:00"),
      })
      .executeTakeFirstOrThrow();
    ids.anonymous = Number(chart.insertId);

    const result = await search({ tokens: ["anonymous"], from: "2031-04-01", to: "2031-04-30" }); // its own month, so the other tests do not see it

    expect(result.items.map((row) => row.patient_name)).toEqual([""]);
  });

  it("returns the incident number, and finds a chart by it", async () => {
    const incident = `RSC-T${marker}`;
    await db.updateTable("charts").set({ incident_number: incident }).where("chart_id", "=", ids.ana).execute();

    const result = await search({ tokens: [incident.toLowerCase()] });

    expect(result.items.map((row) => [row.patient_name.split(" ")[0], row.incident_number])).toEqual([["Ana", incident]]);
  });

  it("treats % and _ in the search as plain characters", async () => {
    expect((await search({ tokens: ["%"] })).total).toBe(0);
    expect((await search({ tokens: ["_"] })).total).toBe(0);
  });

  it("pages without repeats or gaps, and reports the full total", async () => {
    const first = await search({ limit: 2, offset: 0 });
    const second = await search({ limit: 2, offset: 2 });

    expect(first.total).toBe(3);
    expect(second.total).toBe(3);
    expect([...first.items, ...second.items].map((row) => row.chart_id)).toEqual(
      [ids.beto, ids.ana, ids.jose],
    );
  });
});
