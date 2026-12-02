// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: data layer for login. The only repository that reads password_hash.
// Looks up an account for login, counts failed attempts, locks accounts,
// and records a successful login.

import type { Kysely } from "kysely";
import type { Database, Role } from "../db/types.js";

export interface LoginRecord {
  user_id: number;
  password_hash: string | null;
  role: Role;
  is_active: number;
  password_set_at: Date | null;
  failed_login_attempts: number;
  locked_until: Date | null;
}

export interface AuthRepository {
  findForLogin(email: string): Promise<LoginRecord | undefined>;
  recordFailedAttempt(userId: number): Promise<number>;
  lockAccount(userId: number, until: Date): Promise<void>;
  recordSuccessfulLogin(userId: number, now: Date): Promise<void>;
  // True if an active admin who finished setup exists (someone who can log in)
  hasLoginAdmin(): Promise<boolean>;
}

const loginColumns = [
  "user_id",
  "password_hash",
  "role",
  "is_active",
  "password_set_at",
  "failed_login_attempts",
  "locked_until",
] as const;

export function createAuthRepository(db: Kysely<Database>): AuthRepository {
  return {
    findForLogin: (email) =>
      db
        .selectFrom("users")
        .select(loginColumns)
        .where("email", "=", email)
        .executeTakeFirst(),

    recordFailedAttempt: async (userId) => {
      await db
        .updateTable("users")
        .set((eb) => ({
          failed_login_attempts: eb("failed_login_attempts", "+", 1),
        }))
        .where("user_id", "=", userId)
        .execute();

      const row = await db
        .selectFrom("users")
        .select("failed_login_attempts")
        .where("user_id", "=", userId)
        .executeTakeFirst();
      return row?.failed_login_attempts ?? 0;
    },

    lockAccount: async (userId, until) => {
      await db
        .updateTable("users")
        .set({ locked_until: until, failed_login_attempts: 0 })
        .where("user_id", "=", userId)
        .execute();
    },

    recordSuccessfulLogin: async (userId, now) => {
      await db
        .updateTable("users")
        .set({
          last_login_at: now,
          failed_login_attempts: 0,
          locked_until: null,
        })
        .where("user_id", "=", userId)
        .execute();
    },

    hasLoginAdmin: async () => {
      const row = await db
        .selectFrom("users")
        .select((eb) => eb.fn.countAll().as("total"))
        .where("role", "=", "admin")
        .where("is_active", "=", 1)
        .where("password_set_at", "is not", null)
        .executeTakeFirst();
      return Number(row?.total ?? 0) > 0;
    },
  };
}