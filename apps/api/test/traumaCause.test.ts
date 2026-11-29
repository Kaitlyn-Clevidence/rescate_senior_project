// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests TraumaCauseRepository with a fake database: the SQL it sends
// and how it converts what the driver hands back. 

import { describe, expect, it } from "vitest";
import { createTraumaCauseRepository } from "../src/repositories/TraumaCauseRepository.js";
import { makeDb, makeDbReturning } from "./support/fakeDb.js";

describe("TraumaCauseRepository", () => {
  it("lists only active causes, A to Z by English name", async () => {
    const { db, queries } = makeDb();

    await createTraumaCauseRepository(db).listActive();

    const { sql, parameters } = queries[0];
    expect(sql).toContain("where `is_active` = ?");
    expect(sql).toContain("order by `name_en`");
    expect(parameters).toEqual([1]);
  });

  it("looks up by id and by code with the value as a parameter", async () => {
    const { db, queries } = makeDb();
    const repo = createTraumaCauseRepository(db);

    await repo.findById(7);
    await repo.findByCode("fall");

    expect(queries[0].sql).toContain("where `trauma_cause_id` = ?");
    expect(queries[0].parameters).toEqual([7]);
    expect(queries[1].sql).toContain("where `code` = ?");
    expect(queries[1].parameters).toEqual(["fall"]);
  });

  it("turns MySQL's 0 and 1 into false and true", async () => {
    const db = makeDbReturning([
      { trauma_cause_id: 1, code: "fall", name_en: "Fall", name_es: "Caída", is_active: 1 },
      { trauma_cause_id: 2, code: "old", name_en: "Old", name_es: "Viejo", is_active: 0 },
    ]);

    const repo = createTraumaCauseRepository(db);

    expect((await repo.listActive()).map((c) => c.is_active)).toEqual([true, false]);
    expect(await repo.findByCode("fall")).toEqual({
      trauma_cause_id: 1,
      code: "fall",
      name_en: "Fall",
      name_es: "Caída",
      is_active: true,
    });
  });

  it("never puts hostile input into the SQL text", async () => {
    const { db, queries } = makeDb();

    await createTraumaCauseRepository(db).findByCode("x'; DROP TABLE trauma_causes; --");

    expect(queries[0].sql).not.toContain("DROP");
  });

  it("has no way to change or remove a cause", () => {
    const { db } = makeDb();

    expect(Object.keys(createTraumaCauseRepository(db)).sort()).toEqual([
      "findByCode",
      "findById",
      "listActive",
    ]);
  });
});
