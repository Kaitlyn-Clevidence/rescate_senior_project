// Author(s): Isabel Sullivan, Aidan Madonna, Sophia Koshy
// Start date: 2026-11-14
// Last updated: 2026-12-8
// P5: MVP
// Purpose: invite account setup and email-based password resets with
// single-use links and hashed passwords
// added admin settings to list users, change roles, and terminate accounts (issue #13, FR5, FR6, FR7)

import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { MailService } from "./MailService.js";
import type { Language, Role, User, UserRepository } from "../repositories/UserRepository.js";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_BYTES = 72;

export const BCRYPT_COST = 12;

export const ASSIGNABLE_ROLES = ["trainee", "provider", "admin", "board"] as const satisfies readonly Role[];

export interface AccountOptions {
    appUrl: string; 
    setupLinkMinutes: number; 
    resetLinkMinutes: number;
    now?: () => Date; 
}

export interface InviteRequest {
    email: string;
    role: Role;
    language: Language;
}

export type InviteResult = | { ok: true; userId: number; resent: boolean }
    | { ok: false, error: "email_taken" };

export interface SetupRequest {
    token: string;
    name: string;
    username: string | null;
    phone: string | null;
    password: string;
}

export type SetupResult = | { ok: true } | { ok: false; error: "weak_password" | "invalid_or_expired_link" };

// --- admin settings -------------------------------------------------------

export type UserStatus = "active" | "invited" | "terminated";

export interface AdminUser {
    user_id: number;
    name: string | null;
    email: string;
    role: Role;
    status: UserStatus;
}

export type AdminError = "forbidden" | "not_found" | "cannot_modify_self";

export type ListUsersResult = | { ok: true; users: AdminUser[] } | { ok: false; error: "forbidden" };
export type AdminActionResult = | { ok: true } | { ok: false; error: AdminError };

// --- admin settings ----------------
export interface UserSettings {
    email: string;
    name: string | null;
    role: Role;
    language: Language; // users.language_preferred
}

export type SettingsResult = | { ok: true; settings: UserSettings } | { ok: false; error: "not_found" };

export interface CompletePasswordResetRequest {
    token: string;
    password: string;
}

export type PasswordResetResult = | { ok: true } | { ok: false; error: "weak_password" | "invalid_or_expired_link" };

export interface AccountService {
    invite(invitedBy: number | null, request: InviteRequest): Promise<InviteResult>;
    completeSetup(request: SetupRequest): Promise<SetupResult>;
    getSettings(userId: number): Promise<SettingsResult>;

    // Admin only. 
    listUsers(actorId: number): Promise<ListUsersResult>;
    changeRole(actorId: number, userId: number, role: Role): Promise<AdminActionResult>;
    // Accounts are never deleted. Removing one marks it terminated 
    removeUser(actorId: number, userId: number): Promise<AdminActionResult>;
    requestPasswordReset(email: string): Promise<void>;
    completePasswordReset(request: CompletePasswordResetRequest): Promise<PasswordResetResult>;
}

export function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export function statusOf(user: Pick<User, "is_active" | "password_set_at">): UserStatus {
    if (user.is_active !== 1) return "terminated";
    if (!user.password_set_at) return "invited";
    return "active";
}

function toAdminUser(user: User): AdminUser {
    return {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: statusOf(user),
    };
}

export function createAccountService(
    users: UserRepository,
    mail: MailService,
    options: AccountOptions
): AccountService {
    const now = options.now ?? (() => new Date());

    async function sendSetupLink(userId: number, email: string, language: Language) {
        const token = randomBytes(32).toString("base64url");
        const expiresAt = new Date(now().getTime() + options.setupLinkMinutes * 60_000);
        await users.saveToken(userId, hashToken(token), "setup", expiresAt);

        const link = `${options.appUrl}/setup?token=${token}`;
        await mail.sendSetup(email, link, language, options.setupLinkMinutes);

    }
     async function actorIsAdmin(actorId: number): Promise<boolean> {
        const actor = await users.findById(actorId);
        return actor !== undefined && actor.is_active && actor.role === "admin";
    }

    // Checks shared by changing or removing someone's account.
    // An admin may not touch their own account, so the system can never be left
    // without an active admin (the actor is always one).
    async function checkTarget(actorId: number, userId: number): Promise<AdminError | undefined> {
        if (!(await actorIsAdmin(actorId))) return "forbidden";
        if (actorId === userId) return "cannot_modify_self";
        if ((await users.findById(userId)) === undefined) return "not_found";
        return undefined;
    }
    async function sendPasswordResetLink(userId: number, email: string, language: Language) {
        const token = randomBytes(32).toString("base64url");
        const expiresAt = new Date(now().getTime() + options.resetLinkMinutes * 60_000);
        await users.saveToken(userId, hashToken(token), "reset", expiresAt);

        const link = `${options.appUrl}/reset-password?token=${token}`;
        await mail.sendReset(email, link, language, options.resetLinkMinutes);
    }

    return {
        async invite(invitedBy, request) {
            const email = request.email.trim().toLowerCase();
            const existing = await users.findByEmail(email);

            if (existing?.password_set_at) return { ok: false, error: "email_taken" };

            if (existing) {
                await sendSetupLink(existing.user_id, email, existing.language_preferred);
                return {
                    ok: true, userId: existing.user_id, resent: true
                }
            }
            const userId = await users.create({ email, role: request.role, language_preferred: request.language, invited_by: invitedBy });
            await sendSetupLink(userId, email, request.language);
            return { ok: true, userId, resent: false };
        },

        async completeSetup(request) {
            const bytes = Buffer.byteLength(request.password, "utf8");
            if (request.password.length < MIN_PASSWORD_LENGTH || bytes > MAX_PASSWORD_BYTES) {
                return { ok: false, error: "weak_password" };
            }

            const userId = await users.consumeToken(hashToken(request.token), "setup", now());
            if (userId === undefined) {
                return { ok: false, error: "invalid_or_expired_link" };
            }
            const passwordHash = await bcrypt.hash(request.password, BCRYPT_COST);
            await users.completeSetup(userId, { name: request.name.trim(), username: request.username?.trim() || null, phone: request.phone?.trim() || null, password_hash: passwordHash, }, now());
            return { ok: true };
        },
        async getSettings(userId) {
            const account = await users.findAccountById(userId);
            // A terminated account has no settings page: it can no longer sign in
            if (!account || account.is_active !== 1) return { ok: false, error: "not_found" };
            return {
                ok: true,
                settings: {
                    email: account.email,
                    name: account.name,
                    role: account.role,
                    language: account.language_preferred,
                },
            };
        },
        async listUsers(actorId) {
            if (!(await actorIsAdmin(actorId))) return { ok: false, error: "forbidden" };
            const rows = await users.listAll();
            return { ok: true, users: rows.map(toAdminUser) };
        },

        async changeRole(actorId, userId, role) {
            const error = await checkTarget(actorId, userId);
            if (error) return { ok: false, error };
            await users.updateRole(userId, role);
            return { ok: true };
        },

        async removeUser(actorId, userId) {
            const error = await checkTarget(actorId, userId);
            if (error) return { ok: false, error };
            await users.setActive(userId, false);
            return { ok: true };
        },

        async requestPasswordReset(email) {
            const user = await users.findByEmail(email.trim().toLowerCase());
            if (!user || user.is_active !== 1 || user.password_set_at === null) return;

            await sendPasswordResetLink(user.user_id, user.email, user.language_preferred);
        },

        async completePasswordReset(request) {
            const bytes = Buffer.byteLength(request.password, "utf8");
            if (request.password.length < MIN_PASSWORD_LENGTH || bytes > MAX_PASSWORD_BYTES) {
                return { ok: false, error: "weak_password" };
            }

            const userId = await users.consumeToken(hashToken(request.token), "reset", now());
            if (userId === undefined) {
                return { ok: false, error: "invalid_or_expired_link" };
            }
            const passwordHash = await bcrypt.hash(request.password, BCRYPT_COST);
            await users.completePasswordReset(userId, passwordHash, now());
            return { ok: true };
        },
    }
};

