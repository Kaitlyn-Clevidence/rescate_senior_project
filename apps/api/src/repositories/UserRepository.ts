// Author(s): Kaitlyn Clevidence
// Start date: 2026-11-16
// Last updated: 2026-11-28
// P5: MVP
// Purpose: data layer repository for the users table: who a staff member is
// and what role they have. Read only, and it never returns a password hash,
// email or phone.
//
// NOTE: Izzy's 12-user-registration branch has its own UserRepository (find by
// email, invites, setup and reset tokens). When that branch merges, keep her
// file and add the methods below to it; they do not overlap with hers.

import type { Kysely } from "kysely";
import type { Database, Role } from "../db/types.js";

export type { Role } from "../db/types.js";

export interface StaffMember {
  user_id: number;
  name: string | null;
  role: Role;
  certifications: string | null;
  is_active: boolean;
}

export interface UserRepository {
  findById(userId: number): Promise<StaffMember | undefined>;
  // The staff members with these ids (any that do not exist are simply missing
  // from the result), so the service can check every crew member is a real user.
  findByIds(userIds: number[]): Promise<StaffMember[]>;
  // Active staff, A to Z by name, optionally only one role.
  listActive(role?: Role): Promise<StaffMember[]>;
  // The users who can be the provider on a clinic chart.
  listProviders(): Promise<StaffMember[]>;
}

const STAFF_COLUMNS = ["user_id", "name", "role", "certifications", "is_active"] as const;

function toStaffMember(row: {
  user_id: number;
  name: string | null;
  role: Role;
  certifications: string | null;
  is_active: number;
}): StaffMember {
  return { ...row, is_active: row.is_active === 1 };
}

export function createUserRepository(db: Kysely<Database>): UserRepository {
  const listActive = async (role?: Role) => {
    let query = db
      .selectFrom("users")
      .select(STAFF_COLUMNS)
      .where("is_active", "=", 1);
    if (role !== undefined) query = query.where("role", "=", role);
    const rows = await query.orderBy("name").orderBy("user_id").execute();
    return rows.map(toStaffMember);
  };

  return {
    findById: async (userId) => {
      const row = await db
        .selectFrom("users")
        .select(STAFF_COLUMNS)
        .where("user_id", "=", userId)
        .executeTakeFirst();
      return row && toStaffMember(row);
    },

    findByIds: async (userIds) => {
      // "in ()" is not valid SQL, so an empty list must not reach the database.
      if (userIds.length === 0) return [];
      const rows = await db
        .selectFrom("users")
        .select(STAFF_COLUMNS)
        .where("user_id", "in", userIds)
        .orderBy("user_id")
        .execute();
      return rows.map(toStaffMember);
    },

    listActive,
    listProviders: () => listActive("provider"),
  };
}
