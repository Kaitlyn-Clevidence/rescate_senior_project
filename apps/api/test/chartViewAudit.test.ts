// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: tests that opening a chart writes a chart.view audit row (FR11),
// through Fastify with fakes. Checks who, which chart, and where from, that a
// missing chart is not logged, that the row holds ids only, and that a chart
// is never sent if its audit row cannot be written.

import { afterEach, describe, expect, it } from "vitest";
import type { ChartDetail } from "../src/domain/Chart.js";
import { buildApp, type Repositories } from "../src/http/app.js";
import { SESSION_COOKIE } from "../src/http/routes/auth.js";
import type { AuditEvent } from "../src/repositories/AuditRepository.js";
import type { AuthService } from "../src/services/AuthService.js";
import type { ChartService } from "../src/services/ChartService.js";

const unused = async () => {
  throw new Error("unused");
};

const summary = { chart_id: 5, narrative: "Narrative that must never reach the audit log." };
const detail = { chart_id: 5, narrative: "Narrative that must never reach the audit log." } as unknown as ChartDetail;

const auth: AuthService = {
  login: async () => ({ ok: false, error: "invalid_credentials" }),
  authenticate: async (token) =>
    token === "u2"
      ? { user_id: 2, email: "u2@example.test", name: "Demo Provider", role: "provider", language_preferred: "en" }
      : undefined,
  logout: async () => {},
};
const asProvider = { [SESSION_COOKIE]: "u2" };
const browser = { "user-agent": "TestBrowser/1.0" };

function setup(options: { recordFails?: boolean } = {}) {
  const events: AuditEvent[] = [];
  const audit = {
    record: async (event: AuditEvent) => {
      if (options.recordFails) throw new Error("audit database down");
      events.push(event);
    },
  };
  const repositories: Repositories = {
    charts: {
      listCharts: async () => [],
      searchCharts: async () => ({ items: [], total: 0 }),
      getChartById: async (id) => (id === 5 ? (summary as never) : undefined),
      listChartsByPatientId: async () => [],
      insertSubmitted: unused,
      findById: async (id) => (id === 5 ? detail : undefined),
      findByUuid: async () => undefined,
      findNatureOfCallByDateRange: async () => [],
      findAmbulanceRunsByDateRange: async () => [],
      findClinicVisitsByDateRange: async () => [],
    },
    patients: { getPatientById: async () => undefined, create: unused, findCandidates: async () => [], searchByName: async () => [] },
    audit,
  };
  const app = buildApp(repositories, { auth }, {
    chartService: {} as ChartService,
    charts: repositories.charts,
    users: { listActive: async () => [] },
    traumaCauses: { listActive: async () => [] },
  });
  apps.push(app);
  return { app, events };
}

const apps: { close: () => Promise<unknown> }[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

describe.each([
  ["GET /charts/:id", "/charts/5", "/charts/999"],
  ["GET /charts/:id/detail", "/charts/5/detail", "/charts/999/detail"],
])("%s", (_name, url, missingUrl) => {
  it("writes a chart.view row with the user, the chart id and the request origin", async () => {
    const { app, events } = setup();

    const response = await app.inject({ method: "GET", url, cookies: asProvider, headers: browser, remoteAddress: "10.0.0.5" });

    expect(response.statusCode).toBe(200);
    expect(events).toEqual([
      { user_id: 2, action: "chart.view", entity: "chart", entity_id: 5, ip_address: "10.0.0.5", user_agent: "TestBrowser/1.0" },
    ]);
  });

  it("keeps the chart contents out of the audit row", async () => {
    const { app, events } = setup();

    await app.inject({ method: "GET", url, cookies: asProvider });

    expect(JSON.stringify(events)).not.toContain("Narrative that must never");
  });

  it("does not log a chart that does not exist", async () => {
    const { app, events } = setup();

    const response = await app.inject({ method: "GET", url: missingUrl, cookies: asProvider });

    expect(response.statusCode).toBe(404);
    expect(events).toEqual([]);
  });

  it("does not log, or send, anything to someone who is not logged in", async () => {
    const { app, events } = setup();

    const response = await app.inject({ method: "GET", url });

    expect(response.statusCode).toBe(401);
    expect(events).toEqual([]);
  });

  it("does not send the chart when the audit row cannot be written", async () => {
    const { app } = setup({ recordFails: true });

    const response = await app.inject({ method: "GET", url, cookies: asProvider });

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain("Narrative that must never");
  });
});
