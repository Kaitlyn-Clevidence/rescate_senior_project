// Author(s): Isabel Sullivan, Kaitlyn Clevidence, Sophia Koshy
// Start date: 2026-11-12
// Last updated: 2026-12-09
// P5: MVP
// Purpose: data layer repository for the users and user_tokens tables;
// saves invited users, finds users by email, stores and uses up
// single-use setup/reset tokens (issue #12, FR1, FR3, FR4), and looks up
// staff members for crew/provider selection
// added admin settings to list users, change roles, and change status
// added getSettings functionality

import type { Kysely } from "kysely";
import type { Database, Role } from "../db/types.js";
export type { Role } from "../db/types.js";

export type Language = "en" | "es";
export type TokenPurpose = "setup" | "reset";

export interface User {
    user_id: number;
    email: string;
    name: string | null;
    username: string | null;
    role: Role;
    language_preferred: Language;
    is_active: number;
    password_set_at: Date | null;
}

export interface NewUser {
    email: string;
    role: Role;
    language_preferred: Language;
    invited_by: number | null;
}

export interface SetupDetails {
    name: string;
    username: string | null; 
    phone: string | null;
    password_hash: string;
}

export interface StaffMember {
    user_id: number;
    name: string | null;
    role: Role;
    certifications: string | null;
    is_active: boolean;
}

export interface UserRepository {
    // --- accounts / invites / tokens ---
    findByEmail(email: string): Promise<User | undefined>;
    create(user: NewUser): Promise<number>;
    saveToken(
        userId: number,
        tokenHash: string,
        purpose: TokenPurpose,
        expiresAt: Date
    ): Promise<void>;
    consumeToken(
        tokenHash: string,
        purpose: TokenPurpose,
        now: Date
    ): Promise<number | undefined>;
    completeSetup(userId: number, details: SetupDetails, now: Date): Promise<void>;
    completePasswordReset(userId: number, passwordHash: string, now: Date): Promise<void>;

    // --- staff lookups ---
    findById(userId: number): Promise<StaffMember | undefined>;
    findByIds(userIds: number[]): Promise<StaffMember[]>;
    listActive(role?: Role): Promise<StaffMember[]>;
    listProviders(): Promise<StaffMember[]>;

    // --- account settings ---
    // One account with its email and language (never the password hash), or undefined.
    findAccountById(userId: number): Promise<User | undefined>;

    // --- admin settings ---
    listAll(): Promise<User[]>;
    updateRole(userId: number, role: Role): Promise<void>;
    setActive(userId: number, isActive: boolean): Promise<void>;
}

const userColumns = ["user_id", "email", "name", "username", "role", "language_preferred", "is_active", "password_set_at"] as const;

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
        findByEmail: (email: string) =>
            db
                .selectFrom("users")
                .select(userColumns)
                .where("email", "=", email)
                .executeTakeFirst(),

        create: async (user: NewUser) => {
            const result = await db
                .insertInto("users")
                .values({
                    email: user.email,
                    role: user.role,
                    language_preferred: user.language_preferred,
                    invited_by: user.invited_by
                })
                .executeTakeFirstOrThrow();
            return Number(result.insertId);
        },

        saveToken: async (userId, tokenHash, purpose, expiresAt) => {
            await db
                .insertInto("user_tokens")
                .values({
                    user_id: userId,
                    token_hash: tokenHash,
                    purpose,
                    expires_at: expiresAt,
                })
                .execute();
        },

        consumeToken: async (tokenHash, purpose, now) => {
            const result = await db
                .updateTable("user_tokens")
                .set({ used_at: now })
                .where("token_hash", "=", tokenHash)
                .where("purpose", "=", purpose)
                .where("used_at", "is", null)
                .where("expires_at", ">", now)
                .executeTakeFirst();
            if (Number(result.numUpdatedRows) !== 1) return undefined;

            const token = await db
                .selectFrom("user_tokens")
                .select("user_id")
                .where("token_hash", "=", tokenHash)
                .executeTakeFirst();
            return token?.user_id;
        },

        completeSetup: async (userId, details, now) => {
            await db
                .updateTable("users")
                .set({
                    name: details.name,
                    username: details.username,
                    phone: details.phone,
                    password_hash: details.password_hash,
                    password_set_at: now,
                })
                .where("user_id", "=", userId)
                .execute();
        },

        completePasswordReset: async (userId, passwordHash, now) => {
            await db.transaction().execute(async (trx) => {
                await trx
                    .updateTable("users")
                    .set({
                        password_hash: passwordHash,
                        password_set_at: now,
                        failed_login_attempts: 0,
                        locked_until: null,
                    })
                    .where("user_id", "=", userId)
                    .execute();
                await trx.deleteFrom("sessions").where("user_id", "=", userId).execute();
            });
        },

        findById: async (userId) => {
            const row = await db
                .selectFrom("users")
                .select(STAFF_COLUMNS)
                .where("user_id", "=", userId)
                .executeTakeFirst();
            return row && toStaffMember(row);
        },

        findByIds: async (userIds) => {
            if (userIds.length === 0) return [];
            const rows = await db
                .selectFrom("users")
                .select(STAFF_COLUMNS)
                .where("user_id", "in", userIds)
                .orderBy("user_id")
                .execute();
            return rows.map(toStaffMember);
        },
        findAccountById: (userId) =>
            db
                .selectFrom("users")
                .select(userColumns)
                .where("user_id", "=", userId)
                .executeTakeFirst(),
                
        listActive,
        listProviders: () => listActive("provider"),

        listAll: () =>
            db
                .selectFrom("users")
                .select(userColumns)
                .orderBy("name")
                .orderBy("email")
                .execute(),

        updateRole: async (userId, role) => {
            await db
                .updateTable("users")
                .set({ role })
                .where("user_id", "=", userId)
                .execute();
        },

        setActive: async (userId, isActive) => {
            await db
                .updateTable("users")
                .set({ is_active: isActive ? 1 : 0 })
                .where("user_id", "=", userId)
                .execute();
        },
    };
}
