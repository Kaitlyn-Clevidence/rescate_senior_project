// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: tests that the audit log can be read by an admin and nobody else
// (FR11). AuditService is tested with a fake repository. GET /audit is tested
// through the real guard with one session per role, with a fake AuditService
// behind it, so the checks are the guard's own and not a copy of them.

import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type Repositories } from "../src/http/app.js";
import { SESSION_COOKIE } from "../src/http/routes/auth.js";
import type { AuditEntry, AuditFilters, AuditPage } from "../src/repositories/AuditRepository.js";
import { createAuditService, type AuditService } from "../src/services/AuditService.js";
import type { AuthenticatedUser, AuthService } from "../src/services/AuthService.js";
import { ForbiddenError } from "../src/services/errors.js";

const entry: AuditEntry = {
  audit_id: 3,
  user_id: 2,
  user_name: "Pat Provider",
  action: "chart.submit",
  entity: "chart",
  entity_id: "9",
  ip_address: "10.0.0.5",
  user_agent: "TestBrowser/1.0",
  details: { notes: 0 },
  created_at: new Date("2026-12-08T10:00:00Z"),
};

describe("AuditService", () => {
  function setup() {
    const calls: { filters?: AuditFilters; page?: AuditPage }[] = [];
    const service = createAuditService({
      query: async (filters, page) => {
        calls.push({ filters, page });
        return [entry];
      },
    });
    return { service, calls };
  }

  it("lets an admin read the log, passing the filters and page through", async () => {
    const { service, calls } = setup();

    expect(await service.list({ role: "admin" }, { action: "chart.submit" }, { limit: 10 })).toEqual([entry]);
    expect(calls).toEqual([{ filters: { action: "chart.submit" }, page: { limit: 10 } }]);
  });

  it.each(["provider", "board", "trainee"] as const)("refuses a %s and never reads the table", async (role) => {
    const { service, calls } = setup();

    await expect(service.list({ role })).rejects.toBeInstanceOf(ForbiddenError);
    expect(calls).toEqual([]);
  });
});

describe("GET /audit", () => {
  const sessions: Record<string, AuthenticatedUser> = {
    "admin-token": { user_id: 1, email: "a@x.test", name: "Admin", role: "admin", language_preferred: "en" },
    "provider-token": { user_id: 2, email: "p@x.test", name: "Provider", role: "provider", language_preferred: "en" },
    "board-token": { user_id: 6, email: "b@x.test", name: "Board", role: "board", language_preferred: "en" },
    "trainee-token": { user_id: 5, email: "t@x.test", name: "Trainee", role: "trainee", language_preferred: "en" },
  };
  const unused = async () => {
    throw new Error("unused");
  };
  const repositories: Repositories = {
    charts: { listCharts: async () => [], searchCharts: async () => ({ items: [], total: 0 }), getChartById: async () => undefined, listChartsByPatientId: async () => [], insertSubmitted: unused, findById: async () => undefined, findByUuid: async () => undefined, findNatureOfCallByDateRange: async () => [], findAmbulanceRunsByDateRange: async () => [], findClinicVisitsByDateRange: async () => [] },
    patients: { getPatientById: async () => undefined, create: unused, findCandidates: async () => [], searchByName: async () => [] },
  };
  const apps: { close: () => Promise<unknown> }[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  function makeApp() {
    const calls: { role: string; filters?: AuditFilters; page?: AuditPage }[] = [];
    const auth: AuthService = {
      login: async () => ({ ok: false, error: "invalid_credentials" }),
      authenticate: async (token) => sessions[token],
      logout: async () => {},
    };
    // The real service over a fake table, so the role check in the service runs too
    const audit: AuditService = createAuditService({
      query: async (filters, page) => {
        calls.push({ role: "admin", filters, page });
        return [entry];
      },
    });
    const app = buildApp(repositories, { auth, audit });
    apps.push(app);
    return { app, calls };
  }
  const get = (app: ReturnType<typeof makeApp>["app"], url: string, token?: string) =>
    app.inject({ method: "GET", url, ...(token && { cookies: { [SESSION_COOKIE]: token } }) });

  it("shows an admin the entries, newest first as the repository returns them", async () => {
    const { app } = makeApp();

    const res = await get(app, "/audit", "admin-token");

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(JSON.parse(JSON.stringify([entry])));
  });

  it.each(["provider", "board", "trainee"])("refuses a %s with 403 and reads nothing", async (role) => {
    const { app, calls } = makeApp();

    const res = await get(app, "/audit", `${role}-token`);

    expect(res.statusCode).toBe(403);
    expect(calls).toEqual([]);
  });

  it("refuses someone who is not logged in with 401", async () => {
    const { app, calls } = makeApp();

    expect((await get(app, "/audit")).statusCode).toBe(401);
    expect((await get(app, "/audit", "no-such-token")).statusCode).toBe(401);
    expect(calls).toEqual([]);
  });

  it("turns the query string into filters and a page", async () => {
    const { app, calls } = makeApp();

    const res = await get(
      app,
      "/audit?user_id=2&action=chart.submit&entity=chart&entity_id=9&from=2026-12-01T00:00:00.000Z&to=2026-12-09T00:00:00.000Z&limit=20&offset=40",
      "admin-token"
    );

    expect(res.statusCode).toBe(200);
    expect(calls[0].filters).toEqual({
      user_id: 2,
      action: "chart.submit",
      entity: "chart",
      entity_id: "9",
      from: new Date("2026-12-01T00:00:00.000Z"),
      to: new Date("2026-12-09T00:00:00.000Z"),
    });
    expect(calls[0].page).toEqual({ limit: 20, offset: 40 });
  });

  it("uses a page of 50 when none is asked for", async () => {
    const { app, calls } = makeApp();

    await get(app, "/audit", "admin-token");

    expect(calls[0].page).toEqual({ limit: 50, offset: 0 });
  });

  it("ignores a filter it does not know instead of passing it on", async () => {
    const { app, calls } = makeApp();

    const res = await get(app, "/audit?password=x", "admin-token");

    expect(res.statusCode).toBe(200);
    expect(calls[0].filters).toEqual({});
  });

  it.each([
    ["a page size over 200", "limit=201"],
    ["a page size of 0", "limit=0"],
    ["a negative offset", "offset=-1"],
    ["a user id that is not a number", "user_id=abc"],
    ["a date that is not a date", "from=yesterday"],
    ["a start that is after the end", "from=2026-12-09T00:00:00.000Z&to=2026-12-01T00:00:00.000Z"],
  ])("refuses %s with 400", async (_label, query) => {
    const { app, calls } = makeApp();

    const res = await get(app, `/audit?${query}`, "admin-token");

    expect(res.statusCode).toBe(400);
    expect(calls).toEqual([]);
  });
});
