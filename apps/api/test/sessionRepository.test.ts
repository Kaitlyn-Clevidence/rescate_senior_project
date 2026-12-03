// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: tests SessionRepository with a fake database: the SQL it sends, that
// the session lookup never reads a password, and that every delete is
// filtered so it cannot wipe the whole table.

import { describe, expect, it } from "vitest";
import { createSessionRepository } from "../src/repositories/SessionRepository.js";
import { makeDb, makeDbReturning } from "./support/fakeDb.js";

const NOW = new Date("2026-12-01T12:00:00Z");
const LATER = new Date("2026-12-02T00:00:00Z");

describe("SessionRepository", () => {
  it("stores the token hash with the times the service gives it", async () => {
    const { db, queries } = makeDb();

    await createSessionRepository(db).create(5, "hash", NOW, LATER);

    expect(queries[0].sql).toContain(
      "insert into `sessions` (`user_id`, `token_hash`, `created_at`, `last_used_at`, `expires_at`)"
    );
    expect(queries[0].parameters).toEqual([5, "hash", NOW, NOW, LATER]);
  });

  it("finds a session and its user in one query, by token hash", async () => {
    const { db, queries } = makeDb();

    await createSessionRepository(db).findByTokenHash("hash");

    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain(
      "inner join `users` on `users`.`user_id` = `sessions`.`user_id` where `sessions`.`token_hash` = ?"
    );
    expect(queries[0].parameters).toEqual(["hash"]);
  });

  it("never selects a password or uses *", async () => {
    const { db, queries } = makeDb();

    await createSessionRepository(db).findByTokenHash("hash");

    expect(queries[0].sql).not.toContain("password");
    expect(queries[0].sql).not.toContain("*");
  });

  it("returns the session row as the database gave it", async () => {
    const row = {
      session_id: 9,
      user_id: 5,
      created_at: NOW,
      expires_at: LATER,
      last_used_at: NOW,
      role: "provider",
      is_active: 1,
      name: "Demo Provider",
      email: "p@example.test",
      language_preferred: "en",
    };
    const db = makeDbReturning([row]);

    expect(await createSessionRepository(db).findByTokenHash("hash")).toEqual(row);
  });

  it("returns undefined when no session matches", async () => {
    const { db } = makeDb();

    expect(await createSessionRepository(db).findByTokenHash("nope")).toBeUndefined();
  });

  it("refreshes last_used_at for one session", async () => {
    const { db, queries } = makeDb();

    await createSessionRepository(db).touch(9, NOW);

    expect(queries[0].sql).toContain("set `last_used_at` = ? where `session_id` = ?");
    expect(queries[0].parameters).toEqual([NOW, 9]);
  });

  it("deletes one session by token hash", async () => {
    const { db, queries } = makeDb();

    await createSessionRepository(db).deleteByTokenHash("hash");

    expect(queries[0].sql).toContain("delete from `sessions` where `token_hash` = ?");
    expect(queries[0].parameters).toEqual(["hash"]);
  });

  it("deletes every session of one user", async () => {
    const { db, queries } = makeDb();

    await createSessionRepository(db).deleteAllForUser(5);

    expect(queries[0].sql).toContain("delete from `sessions` where `user_id` = ?");
    expect(queries[0].parameters).toEqual([5]);
  });

  it("deletes only sessions past their absolute expiry", async () => {
    const { db, queries } = makeDb();

    await createSessionRepository(db).deleteExpired(NOW);

    expect(queries[0].sql).toContain("delete from `sessions` where `expires_at` < ?");
    expect(queries[0].parameters).toEqual([NOW]);
  });

  it("offers only these session methods", () => {
    const { db } = makeDb();

    expect(Object.keys(createSessionRepository(db)).sort()).toEqual([
      "create", "deleteAllForUser", "deleteByTokenHash", "deleteExpired",
      "findByTokenHash", "touch",
    ]);
  });
});
