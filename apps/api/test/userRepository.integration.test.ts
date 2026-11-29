// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests UserRepository against a real MySQL database. It makes its own
//  users tagged with a unique marker and deletes only those.

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../src/config/index.js";
import { createDb } from "../src/db/index.js";
import { createUserRepository } from "../src/repositories/UserRepository.js";

describe.skipIf(!process.env.RUN_DB_TESTS)("UserRepository against MySQL", () => {
  const db = createDb(config.db);
  const users = createUserRepository(db);
  const marker = `UserTest-${randomUUID().slice(0, 8)}`;
  const ids: Record<string, number> = {};

  beforeAll(async () => {
    const make = async (key: string, role: "admin" | "provider" | "board" | "trainee", name: string, active: boolean) => {
      const result = await db
        .insertInto("users")
        .values({
          username: `${marker}-${key}`,
          password_hash: "secret-hash-value",
          email: `${marker}-${key}@example.test`,
          phone: "775-555-0199",
          name,
          role,
          certifications: key === "p1" ? "EMT-Paramedic" : null,
          is_active: active ? 1 : 0,
        })
        .executeTakeFirstOrThrow();
      ids[key] = Number(result.insertId);
    };
    await make("p1", "provider", `Zed ${marker} Provider`, true);
    await make("p2", "provider", `Amy ${marker} Provider`, true);
    await make("gone", "provider", `Old ${marker} Provider`, false);
    await make("admin", "admin", `Bob ${marker} Admin`, true);
  });

  afterAll(async () => {
    await db.deleteFrom("users").where("username", "like", `${marker}%`).execute();
    await db.destroy();
  });

  it("finds a user by id, with the role and certifications but no secrets", async () => {
    const found = await users.findById(ids.p1);

    expect(found).toEqual({
      user_id: ids.p1,
      name: `Zed ${marker} Provider`,
      role: "provider",
      certifications: "EMT-Paramedic",
      is_active: true,
    });
    expect(found).not.toHaveProperty("password_hash");
    expect(found).not.toHaveProperty("email");
    expect(found).not.toHaveProperty("phone");
  });

  it("returns undefined for a user that does not exist", async () => {
    expect(await users.findById(99999999)).toBeUndefined();
  });

  it("finds several users at once, and leaves out ids that do not exist", async () => {
    const found = await users.findByIds([ids.p2, ids.admin, 99999999]);

    expect(found.map((u) => u.user_id)).toEqual([ids.p2, ids.admin].sort((a, b) => a - b));
  });

  it("still finds an inactive user by id (so the service can say 'retired')", async () => {
    expect((await users.findById(ids.gone))?.is_active).toBe(false);
    expect((await users.findByIds([ids.gone]))[0].is_active).toBe(false);
  });

  it("lists active staff and leaves out inactive ones", async () => {
    const mine = (await users.listActive()).filter((u) => u.name?.includes(marker));

    expect(mine.map((u) => u.user_id).sort()).toEqual([ids.p1, ids.p2, ids.admin].sort());
  });

  it("lists only providers, A to Z by name", async () => {
    const mine = (await users.listProviders()).filter((u) => u.name?.includes(marker));

    expect(mine.map((u) => u.name)).toEqual([`Amy ${marker} Provider`, `Zed ${marker} Provider`]);
    expect(mine.every((u) => u.role === "provider" && u.is_active)).toBe(true);
  });
});
