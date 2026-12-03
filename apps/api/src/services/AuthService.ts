// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: login, logout and session checks. Login looks the account up,
// compares the password, counts failures and locks the account after too
// many, and starts a session. authenticate() is what every protected request
// calls: it enforces the idle and absolute session timeouts.

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { BCRYPT_COST, hashToken } from "./AccountService.js";
import type { Role } from "../db/types.js";

import type { AuthRepository } from "../repositories/AuthRepository.js";
import type { SessionRepository } from "../repositories/SessionRepository.js";
import type { AuditRepository } from "../repositories/AuditRepository.js";

export interface AuthenticatedUser {
  user_id: number;
  email: string;
  name: string | null;
  role: Role;
  language_preferred: "en" | "es";
}

export interface LoginRequest {
  email: string;
  password: string;
  ip?: string;
  userAgent?: string;
}

export type LoginResult =
  | { ok: true; token: string; user: AuthenticatedUser; expiresAt: Date }
  | { ok: false; error: "invalid_credentials" };

export interface AuthServiceDeps {
  auth: AuthRepository;
  sessions: SessionRepository;
  audit: Pick<AuditRepository, "record">;
}

export interface AuthServiceOptions {
  idleMinutes: number;
  absoluteHours: number;
  maxFailedAttempts: number;
  lockMinutes: number;
  now?: () => Date; 
}

export interface AuthService {
  login(request: LoginRequest): Promise<LoginResult>;
  authenticate(token: string): Promise<AuthenticatedUser | undefined>;
  logout(token: string): Promise<void>;
}

export function createAuthService(
  deps: AuthServiceDeps,
  options: AuthServiceOptions
): AuthService {
  const { auth, sessions, audit } = deps;
  const now = options.now ?? (() => new Date());

  let dummyHash: Promise<string> | undefined;
  const getDummyHash = () =>
    (dummyHash ??= bcrypt.hash("not-a-real-password", BCRYPT_COST));

  function origin(request: LoginRequest) {
    return {
      ...(request.ip !== undefined && { ip_address: request.ip }),
      ...(request.userAgent !== undefined && { user_agent: request.userAgent }),
    };
  }

  async function failLogin(
    request: LoginRequest,
    userId: number | null,
    reason: string
  ): Promise<LoginResult> {
    await audit.record({
      user_id: userId,
      action: "auth.login_failed",
      entity: "user",
      ...(userId !== null && { entity_id: userId }),
      ...origin(request),
      details: { reason },
    });
    return { ok: false, error: "invalid_credentials" };
  }

  return {
    login: async (request) => {
      const email = request.email.trim().toLowerCase();
      const record = await auth.findForLogin(email);

      const usable =
        record !== undefined &&
        record.password_hash !== null &&
        record.password_set_at !== null &&
        record.is_active === 1;

      const matches = await bcrypt.compare(
        request.password,
        usable ? record.password_hash! : await getDummyHash()
      );

      if (!usable) {
        return failLogin(request, record?.user_id ?? null, "unusable_account");
      }

      if (record.locked_until !== null && record.locked_until > now()) {
        return failLogin(request, record.user_id, "locked");
      }

      if (!matches) {
        const failures = await auth.recordFailedAttempt(record.user_id);
        if (failures >= options.maxFailedAttempts) {
          const until = new Date(now().getTime() + options.lockMinutes * 60_000);
          await auth.lockAccount(record.user_id, until);
          await audit.record({
            user_id: record.user_id,
            action: "auth.account_locked",
            entity: "user",
            entity_id: record.user_id,
            ...origin(request),
            details: { failures, lockMinutes: options.lockMinutes },
          });
        }
        return failLogin(request, record.user_id, "bad_password");
      }

      const token = randomBytes(32).toString("base64url");
      const tokenHash = hashToken(token);
      const loggedInAt = now();
      const expiresAt = new Date(
        loggedInAt.getTime() + options.absoluteHours * 3_600_000
      );

      await sessions.create(record.user_id, tokenHash, loggedInAt, expiresAt);
      await auth.recordSuccessfulLogin(record.user_id, loggedInAt);

      const session = await sessions.findByTokenHash(tokenHash);
      if (!session) throw new Error("login: the session just created was not found");

      await audit.record({
        user_id: record.user_id,
        action: "auth.login",
        entity: "user",
        entity_id: record.user_id,
        ...origin(request),
      });

      return {
        ok: true,
        token,
        expiresAt,
        user: {
          user_id: session.user_id,
          email: session.email,
          name: session.name,
          role: session.role,
          language_preferred: session.language_preferred,
        },
      };
    },

    authenticate: async (token) => {
      const tokenHash = hashToken(token);
      const session = await sessions.findByTokenHash(tokenHash);
      if (!session) return undefined;

      const current = now();
      const idleLimit = options.idleMinutes * 60_000;
      const dead =
        session.is_active !== 1 || 
        current >= session.expires_at || 
        current.getTime() - session.last_used_at.getTime() > idleLimit;

      if (dead) {
        await sessions.deleteByTokenHash(tokenHash);
        return undefined;
      }

      await sessions.touch(session.session_id, current);
      return {
        user_id: session.user_id,
        email: session.email,
        name: session.name,
        role: session.role,
        language_preferred: session.language_preferred,
      };
    },

    logout: async (token) => {
      const tokenHash = hashToken(token);
      const session = await sessions.findByTokenHash(tokenHash);
      if (!session) return;

      await sessions.deleteByTokenHash(tokenHash);
      await audit.record({
        user_id: session.user_id,
        action: "auth.logout",
        entity: "user",
        entity_id: session.user_id,
      });
    },
  };
}
