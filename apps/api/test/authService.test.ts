// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: tests AuthService with in-memory repositories, a fake audit log and
// a clock the tests move by hand, so no database is needed. Covers login,
// lockout, the idle and absolute session timeouts, and logout.

import bcrypt from "bcryptjs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthRepository, LoginRecord } from "../src/repositories/AuthRepository.js";
import type { ActiveSession, SessionRepository } from "../src/repositories/SessionRepository.js";
import type { AuditEvent } from "../src/repositories/AuditRepository.js";
import { createAuthService } from "../src/services/AuthService.js";
import { hashToken } from "../src/services/AccountService.js";

const PASSWORD = "correct horse battery";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const START = new Date("2026-12-01T09:00:00Z");

interface Account extends LoginRecord {
  email: string;
  name: string | null;
  language_preferred: "en" | "es";
}

let passwordHash: string;
beforeAll(async () => {
  // Low cost keeps the tests fast; the service only needs a valid bcrypt hash
  passwordHash = await bcrypt.hash(PASSWORD, 4);
});

function makeWorld() {
  let current = new Date(START);
  const accounts: Account[] = [];
  const stored: (ActiveSession & { token_hash: string })[] = [];
  const events: AuditEvent[] = [];
  let nextSessionId = 1;

  const find = (id: number) => accounts.find((a) => a.user_id === id)!;

  const auth: AuthRepository = {
    findForLogin: async (email) => {
      const a = accounts.find((x) => x.email === email);
      if (!a) return undefined;
      const { email: _e, name: _n, language_preferred: _l, ...record } = a;
      return { ...record };
    },
    recordFailedAttempt: async (id) => ++find(id).failed_login_attempts,
    lockAccount: async (id, until) => {
      const a = find(id);
      a.locked_until = until;
      a.failed_login_attempts = 0;
    },
    recordSuccessfulLogin: async (id) => {
      const a = find(id);
      a.failed_login_attempts = 0;
      a.locked_until = null;
    },
    hasLoginAdmin: async () =>
      accounts.some((a) => a.role === "admin" && a.is_active === 1 && a.password_set_at !== null),
  };

  const sessions: SessionRepository = {
    create: async (userId, tokenHash, now, expiresAt) => {
      const a = find(userId);
      stored.push({
        token_hash: tokenHash,
        session_id: nextSessionId++,
        user_id: userId,
        created_at: now,
        expires_at: expiresAt,
        last_used_at: now,
        role: a.role,
        is_active: a.is_active,
        name: a.name,
        email: a.email,
        language_preferred: a.language_preferred,
      });
    },
    // Reads the user's current is_active, like the real join does
    findByTokenHash: async (tokenHash) => {
      const s = stored.find((x) => x.token_hash === tokenHash);
      if (!s) return undefined;
      const { token_hash: _t, ...session } = s;
      return { ...session, is_active: find(s.user_id).is_active };
    },
    touch: async (sessionId, now) => {
      stored.find((x) => x.session_id === sessionId)!.last_used_at = now;
    },
    deleteByTokenHash: async (tokenHash) => {
      const i = stored.findIndex((x) => x.token_hash === tokenHash);
      if (i >= 0) stored.splice(i, 1);
    },
    deleteAllForUser: async (userId) => {
      for (let i = stored.length - 1; i >= 0; i--) {
        if (stored[i].user_id === userId) stored.splice(i, 1);
      }
    },
    deleteExpired: async () => {},
  };

  const service = createAuthService(
    { auth, sessions, audit: { record: async (e) => void events.push(e) } },
    {
      idleMinutes: 120,
      absoluteHours: 12,
      maxFailedAttempts: 5,
      lockMinutes: 15,
      now: () => current,
    }
  );

  function addAccount(overrides: Partial<Account> = {}): Account {
    const account: Account = {
      user_id: accounts.length + 1,
      email: "provider@example.test",
      name: "Demo Provider",
      language_preferred: "en",
      password_hash: passwordHash,
      role: "provider",
      is_active: 1,
      password_set_at: new Date("2026-11-01T00:00:00Z"),
      failed_login_attempts: 0,
      locked_until: null,
      ...overrides,
    };
    accounts.push(account);
    return account;
  }

  return {
    service,
    accounts,
    stored,
    events,
    addAccount,
    advance: (ms: number) => void (current = new Date(current.getTime() + ms)),
    login: (password = PASSWORD, email = "provider@example.test") =>
      service.login({ email, password, ip: "10.0.0.1", userAgent: "vitest" }),
  };
}

let world: ReturnType<typeof makeWorld>;
beforeEach(() => {
  world = makeWorld();
});

describe("login", () => {
  it("starts a session and audits it when the password is right", async () => {
    const account = world.addAccount();
    const result = await world.login();

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.user).toEqual({
      user_id: account.user_id,
      email: "provider@example.test",
      name: "Demo Provider",
      role: "provider",
      language_preferred: "en",
    });
    expect(result.expiresAt).toEqual(new Date(START.getTime() + 12 * HOUR));
    expect(world.events.map((e) => e.action)).toEqual(["auth.login"]);
    expect(world.events[0]).toMatchObject({
      user_id: account.user_id,
      ip_address: "10.0.0.1",
      user_agent: "vitest",
    });
  });

  it("stores only a hash of the session id", async () => {
    world.addAccount();
    const result = await world.login();

    if (!result.ok) throw new Error("login failed");
    expect(world.stored).toHaveLength(1);
    expect(world.stored[0].token_hash).toBe(hashToken(result.token));
    expect(world.stored[0].token_hash).not.toBe(result.token);
  });

  it("gives every login a different session id", async () => {
    world.addAccount();
    const a = await world.login();
    const b = await world.login();

    if (!a.ok || !b.ok) throw new Error("login failed");
    expect(a.token).not.toBe(b.token);
    expect(world.stored).toHaveLength(2);
  });

  it("ignores case and spaces in the email", async () => {
    world.addAccount();

    const result = await world.login(PASSWORD, "  Provider@Example.TEST ");

    expect(result.ok).toBe(true);
  });

  it("refuses a wrong password, counts it, and audits it", async () => {
    const account = world.addAccount();

    const result = await world.login("wrong password here");

    expect(result).toEqual({ ok: false, error: "invalid_credentials" });
    expect(account.failed_login_attempts).toBe(1);
    expect(world.stored).toEqual([]);
    expect(world.events).toHaveLength(1);
    expect(world.events[0]).toMatchObject({
      user_id: account.user_id,
      action: "auth.login_failed",
      details: { reason: "bad_password" },
    });
  });

  it("gives the same answer for an unknown email, without counting", async () => {
    const account = world.addAccount();

    const result = await world.login(PASSWORD, "nobody@example.test");

    expect(result).toEqual({ ok: false, error: "invalid_credentials" });
    expect(account.failed_login_attempts).toBe(0);
    expect(world.events[0]).toMatchObject({
      user_id: null,
      action: "auth.login_failed",
      details: { reason: "unusable_account" },
    });
  });

  it("refuses an inactive account or one that never set a password, without counting", async () => {
    const inactive = world.addAccount({ email: "off@example.test", is_active: 0 });
    const invited = world.addAccount({
      email: "new@example.test",
      password_hash: null,
      password_set_at: null,
    });

    const a = await world.login(PASSWORD, "off@example.test");
    const b = await world.login(PASSWORD, "new@example.test");

    expect(a).toEqual({ ok: false, error: "invalid_credentials" });
    expect(b).toEqual({ ok: false, error: "invalid_credentials" });
    expect(inactive.failed_login_attempts).toBe(0);
    expect(invited.failed_login_attempts).toBe(0);
  });

  it("refuses an account whose password_set_at is null even with the right password", async () => {
    world.addAccount({ password_set_at: null });

    expect(await world.login()).toEqual({ ok: false, error: "invalid_credentials" });
  });

  it("locks the account on the 5th failure and audits the lock", async () => {
    const account = world.addAccount();

    for (let i = 0; i < 4; i++) await world.login("wrong password here");
    expect(account.locked_until).toBeNull();
    await world.login("wrong password here");

    expect(account.locked_until).toEqual(new Date(START.getTime() + 15 * MINUTE));
    expect(account.failed_login_attempts).toBe(0);
    expect(world.events.map((e) => e.action)).toContain("auth.account_locked");
  });

  it("refuses even the right password while locked, and doesn't extend the lock", async () => {
    const account = world.addAccount();
    for (let i = 0; i < 5; i++) await world.login("wrong password here");
    const lockedUntil = account.locked_until;

    world.advance(5 * MINUTE);
    const right = await world.login();
    const wrong = await world.login("wrong password here");

    expect(right).toEqual({ ok: false, error: "invalid_credentials" });
    expect(wrong).toEqual({ ok: false, error: "invalid_credentials" });
    expect(account.locked_until).toEqual(lockedUntil);
    expect(account.failed_login_attempts).toBe(0);
    expect(world.events.at(-1)).toMatchObject({ details: { reason: "locked" } });
  });

  it("lets the user in again once the lock has ended", async () => {
    world.addAccount();
    for (let i = 0; i < 5; i++) await world.login("wrong password here");

    world.advance(15 * MINUTE + 1);

    expect((await world.login()).ok).toBe(true);
  });

  it("clears the failure count on a successful login", async () => {
    const account = world.addAccount();
    await world.login("wrong password here");
    await world.login("wrong password here");
    expect(account.failed_login_attempts).toBe(2);

    await world.login();

    expect(account.failed_login_attempts).toBe(0);
  });

  it("never puts the password or the email in the audit log", async () => {
    world.addAccount();
    await world.login("wrong password here");
    await world.login();
    await world.login(PASSWORD, "nobody@example.test");

    const text = JSON.stringify(world.events);
    expect(text).not.toContain("wrong password here");
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("example.test");
  });
});

describe("authenticate", () => {
  async function loggedIn() {
    world.addAccount();
    const result = await world.login();
    if (!result.ok) throw new Error("login failed");
    return result.token;
  }

  it("returns the user for a live session and refreshes last use", async () => {
    const token = await loggedIn();
    world.advance(30 * MINUTE);

    const user = await world.service.authenticate(token);

    expect(user).toMatchObject({ email: "provider@example.test", role: "provider" });
    expect(world.stored[0].last_used_at).toEqual(new Date(START.getTime() + 30 * MINUTE));
  });

  it("returns nothing for a token it has never seen", async () => {
    expect(await world.service.authenticate("not-a-real-token")).toBeUndefined();
  });

  it("ends a session after 2 hours idle, but not one minute short", async () => {
    const token = await loggedIn();

    world.advance(2 * HOUR - MINUTE);
    expect(await world.service.authenticate(token)).toBeDefined();

    world.advance(2 * HOUR + MINUTE);
    expect(await world.service.authenticate(token)).toBeUndefined();
    expect(world.stored).toEqual([]);
  });

  it("keeps a busy session alive past 2 hours of total time", async () => {
    const token = await loggedIn();

    for (let i = 0; i < 4; i++) {
      world.advance(90 * MINUTE);
      expect(await world.service.authenticate(token)).toBeDefined();
    }
  });

  it("ends a session at 12 hours however active it is", async () => {
    const token = await loggedIn();

    for (let i = 0; i < 7; i++) {
      world.advance(100 * MINUTE);
      expect(await world.service.authenticate(token)).toBeDefined();
    }
    // 700 minutes in; 12 hours is 720
    world.advance(19 * MINUTE);
    expect(await world.service.authenticate(token)).toBeDefined();
    world.advance(MINUTE);
    expect(await world.service.authenticate(token)).toBeUndefined();
  });

  it("ends the session of a user who has been deactivated", async () => {
    const token = await loggedIn();
    world.accounts[0].is_active = 0;

    expect(await world.service.authenticate(token)).toBeUndefined();
    expect(world.stored).toEqual([]);
  });
});

describe("logout", () => {
  it("ends the session and audits it", async () => {
    world.addAccount();
    const result = await world.login();
    if (!result.ok) throw new Error("login failed");

    await world.service.logout(result.token);

    expect(await world.service.authenticate(result.token)).toBeUndefined();
    expect(world.events.at(-1)).toMatchObject({ action: "auth.logout", user_id: 1 });
  });

  it("is harmless to call twice or with an unknown token", async () => {
    world.addAccount();
    const result = await world.login();
    if (!result.ok) throw new Error("login failed");

    await world.service.logout(result.token);
    await expect(world.service.logout(result.token)).resolves.toBeUndefined();
    await expect(world.service.logout("unknown")).resolves.toBeUndefined();
    expect(world.events.filter((e) => e.action === "auth.logout")).toHaveLength(1);
  });
});
