// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: tests AuthRepository with a fake database: the SQL it sends, that
// the failed-login count goes up inside MySQL, and which columns each login
// update touches.

import { describe, expect, it } from "vitest";
import { createAuthRepository } from "../src/repositories/AuthRepository.js";
import { makeDb, makeDbReturning } from "./support/fakeDb.js";

const NOW = new Date("2026-12-01T12:00:00Z");

describe("AuthRepository", () => {
  it("finds an account by email, with the email as a parameter", async () => {
    const { db, queries } = makeDb();

    await createAuthRepository(db).findForLogin("a@example.test");

    expect(queries[0].sql).toContain("from `users` where `email` = ?");
    expect(queries[0].parameters).toEqual(["a@example.test"]);
    expect(queries[0].sql).toContain("`password_hash`");
  });

  it("adds 1 to the failed count inside MySQL, not in code", async () => {
    const { db, queries } = makeDb();

    await createAuthRepository(db).recordFailedAttempt(5);

    expect(queries[0].sql).toContain(
      "set `failed_login_attempts` = `failed_login_attempts` + ?"
    );
    expect(queries[0].parameters).toEqual([1, 5]);
  });

  it("returns 0 when the user row cannot be read back", async () => {
    const { db } = makeDb();

    expect(await createAuthRepository(db).recordFailedAttempt(5)).toBe(0);
  });

  it("locks the account and resets the counter", async () => {
    const { db, queries } = makeDb();

    await createAuthRepository(db).lockAccount(5, NOW);

    expect(queries[0].sql).toContain("`locked_until` = ?");
    expect(queries[0].sql).toContain("`failed_login_attempts` = ?");
    expect(queries[0].parameters).toEqual([NOW, 0, 5]);
  });

  it("records a login without touching password_set_at", async () => {
    const { db, queries } = makeDb();

    await createAuthRepository(db).recordSuccessfulLogin(5, NOW);

    expect(queries[0].sql).toContain("`last_login_at` = ?");
    expect(queries[0].sql).not.toContain("password_set_at");
    expect(queries[0].parameters).toEqual([NOW, 0, null, 5]);
  });

  it("counts only active admins who finished setup", async () => {
    const { db, queries } = makeDb();

    await createAuthRepository(db).hasLoginAdmin();

    expect(queries[0].sql).toContain("`role` = ?");
    expect(queries[0].sql).toContain("`is_active` = ?");
    expect(queries[0].sql).toContain("`password_set_at` is not null");
    expect(queries[0].parameters).toEqual(["admin", 1]);
  });

  it("says whether any such admin exists", async () => {
    expect(await createAuthRepository(makeDbReturning([{ total: 1 }])).hasLoginAdmin()).toBe(true);
    expect(await createAuthRepository(makeDbReturning([{ total: "2" }])).hasLoginAdmin()).toBe(true);
    expect(await createAuthRepository(makeDbReturning([{ total: 0 }])).hasLoginAdmin()).toBe(false);
    expect(await createAuthRepository(makeDbReturning([])).hasLoginAdmin()).toBe(false);
  });
});
