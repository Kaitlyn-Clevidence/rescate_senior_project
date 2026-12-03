// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: data layer for login sessions. Only a hash of the session id is
// stored. Creates, finds, refreshes and deletes sessions. Expiry rules are
// applied by the AuthService, not here.

import type { Kysely } from "kysely";
import type { Database, Role } from "../db/types.js";

// A session joined to its user, so one query gives everything a request needs
export interface ActiveSession {
  session_id: number;
  user_id: number;
  created_at: Date;
  expires_at: Date;
  last_used_at: Date;
  role: Role;
  is_active: number; // 0 or 1
  name: string | null;
  email: string;
  language_preferred: "en" | "es";
}

export interface SessionRepository {
  create(userId: number, tokenHash: string, now: Date, expiresAt: Date): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<ActiveSession | undefined>;
  touch(sessionId: number, now: Date): Promise<void>;
  deleteByTokenHash(tokenHash: string): Promise<void>;
  deleteAllForUser(userId: number): Promise<void>;
  deleteExpired(now: Date): Promise<void>;
}

export function createSessionRepository(db: Kysely<Database>): SessionRepository {
  return {
    create: async (userId, tokenHash, now, expiresAt) => {
      await db
        .insertInto("sessions")
        .values({
          user_id: userId,
          token_hash: tokenHash,
          created_at: now,
          last_used_at: now,
          expires_at: expiresAt,
        })
        .execute();
    },

    findByTokenHash: (tokenHash) =>
      db
        .selectFrom("sessions")
        .innerJoin("users", "users.user_id", "sessions.user_id")
        .select([
          "sessions.session_id as session_id",
          "sessions.user_id",
          "sessions.created_at",
          "sessions.expires_at",
          "sessions.last_used_at",
          "users.role",
          "users.is_active",
          "users.name",
          "users.email",
          "users.language_preferred",
        ])
        .where("sessions.token_hash", "=", tokenHash)
        .executeTakeFirst(),

    touch: async (sessionId, now) => {
      await db
        .updateTable("sessions")
        .set({ last_used_at: now })
        .where("session_id", "=", sessionId)
        .execute();
    },

    deleteByTokenHash: async (tokenHash) => {
      await db.deleteFrom("sessions").where("token_hash", "=", tokenHash).execute();
    },

    deleteAllForUser: async (userId) => {
      await db.deleteFrom("sessions").where("user_id", "=", userId).execute();
    },

    deleteExpired: async (now) => {
      await db.deleteFrom("sessions").where("expires_at", "<", now).execute();
    },
  };
}