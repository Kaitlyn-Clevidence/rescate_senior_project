// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: tests the login routes with a fake AuthService: the cookie that is
// set (and its flags), what each answer looks like, the permissions the web app
// is told about, the login rate limit, and that logout and "who am I" behave
// for every kind of session.

import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/http/app.js";
import { ROLE_PERMISSIONS } from "../src/http/permissions.js";
import { SESSION_COOKIE } from "../src/http/routes/auth.js";
import type { AuthenticatedUser, AuthService, LoginRequest } from "../src/services/AuthService.js";

const provider: AuthenticatedUser = {
  user_id: 2, email: "p@example.test", name: "Pat Provider", role: "provider", language_preferred: "en",
};
const EXPIRES = new Date("2026-12-02T09:00:00Z");

function makeApp() {
  const logins: LoginRequest[] = [];
  const logouts: string[] = [];
  const auth: AuthService = {
    login: async (request) => {
      logins.push(request);
      return request.password === "right"
        ? { ok: true, token: "TOKEN123", user: provider, expiresAt: EXPIRES }
        : { ok: false, error: "invalid_credentials" };
    },
    authenticate: async (token) => (token === "TOKEN123" ? provider : undefined),
    logout: async (token) => { logouts.push(token); },
  };
  const unused = async () => { throw new Error("unused"); };
  const app = buildApp(
    {
      charts: { listCharts: async () => [], searchCharts: async () => ({ items: [], total: 0 }), getChartById: async () => undefined, listChartsByPatientId: async () => [], insertSubmitted: unused, findById: async () => undefined, findByUuid: async () => undefined, findNatureOfCallByDateRange: async () => [], findAmbulanceRunsByDateRange: async () => [], findClinicVisitsByDateRange: async () => [] },
      patients: { getPatientById: async () => undefined, create: unused, findCandidates: async () => [], searchByName: async () => [] },
    },
    { auth }
  );
  apps.push(app);
  return { app, logins, logouts };
}

const apps: { close: () => Promise<unknown> }[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const login = (app: ReturnType<typeof makeApp>["app"], password = "right", extra = {}) =>
  app.inject({ method: "POST", url: "/auth/login", payload: { email: "p@example.test", password }, ...extra });

describe("POST /auth/login", () => {
  it("answers 200 with the user and what they may do", async () => {
    const { app } = makeApp();

    const res = await login(app);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ user: provider, permissions: [...ROLE_PERMISSIONS.provider] });
  });

  it("sets a session cookie that scripts cannot read, with the session's own expiry", async () => {
    const { app } = makeApp();

    const res = await login(app);

    const cookie = res.cookies.find((c) => c.name === SESSION_COOKIE);
    expect(cookie).toMatchObject({ value: "TOKEN123", httpOnly: true, sameSite: "Lax", path: "/" });
    expect(cookie?.expires).toEqual(EXPIRES);
    // Secure is off outside production so plain http://localhost works
    expect(cookie?.secure).toBeFalsy();
  });

  it("never puts the session id or the password in the body", async () => {
    const { app } = makeApp();

    const res = await login(app);

    expect(res.body).not.toContain("TOKEN123");
    expect(res.body).not.toContain("right");
  });

  it("passes the address and browser to the service for the audit log", async () => {
    const { app, logins } = makeApp();

    await login(app, "right", { headers: { "user-agent": "vitest-browser" } });

    expect(logins[0]).toMatchObject({ email: "p@example.test", ip: "127.0.0.1", userAgent: "vitest-browser" });
  });

  it("answers 401 with the one generic error and sets no cookie", async () => {
    const { app } = makeApp();

    const res = await login(app, "wrong");

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "invalid_credentials" });
    expect(res.cookies).toEqual([]);
  });

  it.each([
    ["an email that is not an email", { email: "nope", password: "x" }],
    ["a missing password", { email: "p@example.test" }],
    ["an empty password", { email: "p@example.test", password: "" }],
    ["a password over 200 characters", { email: "p@example.test", password: "x".repeat(201) }],
  ])("answers 400 for %s, without calling the service", async (_name, payload) => {
    const { app, logins } = makeApp();

    const res = await app.inject({ method: "POST", url: "/auth/login", payload });

    expect(res.statusCode).toBe(400);
    expect(logins).toEqual([]);
  });

  it("ends an older session this browser still holds", async () => {
    const { app, logouts } = makeApp();

    await login(app, "right", { cookies: { [SESSION_COOKIE]: "OLDER" } });

    expect(logouts).toEqual(["OLDER"]);
  });

  it("is never cached", async () => {
    const { app } = makeApp();

    expect((await login(app)).headers["cache-control"]).toBe("no-store");
  });

  it("answers 429 after 10 tries in a minute, even for a right password", async () => {
    const { app } = makeApp();

    for (let i = 0; i < 10; i++) await login(app, "wrong");
    const res = await login(app, "right");

    expect(res.statusCode).toBe(429);
    expect(res.cookies).toEqual([]);
  });
});

describe("POST /auth/logout", () => {
  it("ends the session, clears the cookie and answers 204", async () => {
    const { app, logouts } = makeApp();

    const res = await app.inject({ method: "POST", url: "/auth/logout", cookies: { [SESSION_COOKIE]: "TOKEN123" } });

    expect(res.statusCode).toBe(204);
    expect(logouts).toEqual(["TOKEN123"]);
    expect(res.cookies.find((c) => c.name === SESSION_COOKIE)).toMatchObject({ value: "", path: "/" });
  });

  it("answers 204 without calling the service when there is no cookie", async () => {
    const { app, logouts } = makeApp();

    const res = await app.inject({ method: "POST", url: "/auth/logout" });

    expect(res.statusCode).toBe(204);
    expect(logouts).toEqual([]);
  });
});

describe("GET /auth/me", () => {
  it("returns the user and permissions for a live session", async () => {
    const { app } = makeApp();

    const res = await app.inject({ method: "GET", url: "/auth/me", cookies: { [SESSION_COOKIE]: "TOKEN123" } });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ user: provider, permissions: [...ROLE_PERMISSIONS.provider] });
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("answers 401 when there is no cookie", async () => {
    const { app } = makeApp();

    const res = await app.inject({ method: "GET", url: "/auth/me" });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "unauthenticated" });
  });

  it("answers 401 and clears the cookie when the session is dead", async () => {
    const { app } = makeApp();

    const res = await app.inject({ method: "GET", url: "/auth/me", cookies: { [SESSION_COOKIE]: "EXPIRED" } });

    expect(res.statusCode).toBe(401);
    expect(res.cookies.find((c) => c.name === SESSION_COOKIE)).toMatchObject({ value: "" });
  });
});
