// Author(s): Sophia Koshy
// Start date: 2026-12-09
// Last updated: 2026-12-09
// P5: MVP
// Purpose:

import Fastify from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { createAccountService, type AccountService } from "../src/services/AccountService.js";
import type { MailService } from "../src/services/MailService.js";
import type { User, UserRepository } from "../src/repositories/UserRepository.js";
import { registerAccountSettingsRoutes } from "../src/http/routes/settings.js";

const SETUP_DONE = new Date("2026-01-01T00:00:00Z");

function user(overrides: Partial<User> & Pick<User, "user_id" | "email">): User {
  return {
    name: "Someone",
    username: null,
    role: "provider",
    language_preferred: "en",
    is_active: 1,
    password_set_at: SETUP_DONE,
    ...overrides,
  };
}

/** A UserRepository backed by an array. Only the lookup the settings page uses is real. */
function makeService(initial: User[]) {
  const unused = async (): Promise<never> => {
    throw new Error("not used by the settings page");
  };
  const users: UserRepository = {
    findByEmail: unused,
    create: unused,
    saveToken: unused,
    consumeToken: unused,
    completeSetup: unused,
    completePasswordReset: unused,
    findById: unused,
    findByIds: unused,
    listActive: unused,
    listProviders: unused,
    listAll: unused,
    updateRole: unused,
    setActive: unused,
    findAccountById: async (id) => initial.find((u) => u.user_id === id),
  };
  return createAccountService(users, {} as MailService, { appUrl: "http://localhost:5173", setupLinkMinutes: 60, resetLinkMinutes: 60 });
}

const nina = user({ user_id: 2, email: "nina@x.org", name: "Nina Nurse", language_preferred: "es" });
const trainee = user({ user_id: 5, email: "tom@x.org", name: null, role: "trainee" });
const gone = user({ user_id: 4, email: "gone@x.org", name: "Gus Gone", is_active: 0 });

describe("AccountService.getSettings", () => {
  const accounts = makeService([nina, trainee, gone]);

  it("returns the person's own email, name, role and saved language", async () => {
    expect(await accounts.getSettings(2)).toEqual({
      ok: true,
      settings: { email: "nina@x.org", name: "Nina Nurse", role: "provider", language: "es" },
    });
  });

  it("works for someone who has no name yet", async () => {
    const result = await accounts.getSettings(5);

    expect(result).toEqual({
      ok: true,
      settings: { email: "tom@x.org", name: null, role: "trainee", language: "en" },
    });
  });

  it("says not_found for an id that does not exist", async () => {
    expect(await accounts.getSettings(99)).toEqual({ ok: false, error: "not_found" });
  });

  it("says not_found for a terminated account", async () => {
    expect(await accounts.getSettings(4)).toEqual({ ok: false, error: "not_found" });
  });

  it("never includes the username, phone or password fields", async () => {
    const result = await makeService([user({ user_id: 7, email: "u@x.org", username: "secret-name" })]).getSettings(7);

    expect(result.ok && Object.keys(result.settings).sort()).toEqual(["email", "language", "name", "role"]);
  });
});

describe("GET /account/settings", () => {
  const apps: { close: () => Promise<unknown> }[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  function buildApp(actorId: number | undefined, accounts: AccountService = makeService([nina, gone])) {
    const app = Fastify();
    apps.push(app);
    registerAccountSettingsRoutes(app, { accounts, getActorId: () => actorId });
    return app;
  }

  it("returns the logged-in user's settings", async () => {
    const res = await buildApp(2).inject({ method: "GET", url: "/account/settings" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      settings: { email: "nina@x.org", name: "Nina Nurse", role: "provider", language: "es" },
    });
  });

  it("answers 401 when nobody is logged in", async () => {
    const res = await buildApp(undefined).inject({ method: "GET", url: "/account/settings" });

    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe("unauthorized");
  });

  it("answers 404 when the account no longer exists or is terminated", async () => {
    expect((await buildApp(99).inject({ method: "GET", url: "/account/settings" })).statusCode).toBe(404);
    expect((await buildApp(4).inject({ method: "GET", url: "/account/settings" })).statusCode).toBe(404);
  });

  it("ignores a user id in the query: a person can only read their own account", async () => {
    const res = await buildApp(2).inject({ method: "GET", url: "/account/settings?userId=5" });

    expect(res.json().settings.email).toBe("nina@x.org");
  });
});
