// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: tests UserRepository with a fake database: the SQL it sends, the
// guard for an empty id list, and how it converts what the driver hands back.

import type { CompiledQuery } from "kysely";
import { describe, expect, it } from "vitest";
import { createUserRepository } from "../src/repositories/UserRepository.js";
import { makeDb, makeDbReturning } from "./support/fakeDb.js";

describe("UserRepository", () => {
  it("never selects a password hash, email or phone", async () => {
    const { db, queries } = makeDb();
    const repo = createUserRepository(db);

    await repo.findById(1);
    await repo.findByIds([1, 2]);
    await repo.listActive();

    for (const { sql } of queries) {
      for (const hidden of ["password", "email", "phone", "username", "*"]) {
        expect(sql, hidden).not.toContain(hidden);
      }
    }
  });

  it("looks up by id with the value as a parameter", async () => {
    const { db, queries } = makeDb();

    await createUserRepository(db).findById(7);

    expect(queries[0].sql).toContain("where `user_id` = ?");
    expect(queries[0].parameters).toEqual([7]);
  });

  it("looks up several ids in one query", async () => {
    const { db, queries } = makeDb();

    await createUserRepository(db).findByIds([3, 5, 9]);

    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain("where `user_id` in (?, ?, ?)");
    expect(queries[0].parameters).toEqual([3, 5, 9]);
  });

  it("sends no query for an empty id list, since 'in ()' is not valid SQL", async () => {
    const { db, queries } = makeDb();

    expect(await createUserRepository(db).findByIds([])).toEqual([]);
    expect(queries).toEqual([]);
  });

  it("lists only active staff, A to Z by name", async () => {
    const { db, queries } = makeDb();

    await createUserRepository(db).listActive();

    expect(queries[0].sql).toContain("where `is_active` = ?");
    expect(queries[0].sql).toContain("order by `name`, `user_id`");
    expect(queries[0].sql).not.toContain("`role` = ?");
    expect(queries[0].parameters).toEqual([1]);
  });

  it("lists providers by filtering on the provider role", async () => {
    const { db, queries } = makeDb();

    await createUserRepository(db).listProviders();

    expect(queries[0].sql).toContain("`role` = ?");
    expect(queries[0].parameters).toEqual([1, "provider"]);
  });

  it("turns MySQL's 0 and 1 into false and true", async () => {
    const db = makeDbReturning([
      { user_id: 1, name: "A", role: "provider", certifications: null, is_active: 1 },
      { user_id: 2, name: "B", role: "trainee", certifications: "EMT", is_active: 0 },
    ]);

    const staff = await createUserRepository(db).listActive();

    expect(staff.map((s) => s.is_active)).toEqual([true, false]);
    expect(staff[1]).toEqual({
      user_id: 2, name: "B", role: "trainee", certifications: "EMT", is_active: false,
    });
  });

  it("offers account and staff methods without general user deletion or editing", () => {
    const { db } = makeDb();

    // Password reset is the only method that edits an account outside of setup.
    expect(Object.keys(createUserRepository(db)).sort()).toEqual([
      "completePasswordReset", "completeSetup", "consumeToken", "create", "findAccountById", "findByEmail", "findById", "findByIds",
      "listActive", "listAll", "listProviders", "saveToken", "setActive", "updateRole",
    ]);
  });

  it("updates the password and revokes existing sessions as one operation", async () => {
    const queries: CompiledQuery[] = [];
    const db = makeDbReturning([], queries);

    await expect(createUserRepository(db).completePasswordReset(7, "password-hash", new Date())).resolves.toBeUndefined();
    expect(queries).toHaveLength(2);
    expect(queries[0].sql).toContain("update `users`");
    expect(queries[0].sql).toContain("`password_hash` = ?");
    expect(queries[0].parameters[0]).toBe("password-hash");
    expect(queries[1].sql).toContain("delete from `sessions`");
    expect(queries[1].parameters).toEqual([7]);
  });
});
